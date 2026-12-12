const db = require("../config/db");
const { isInsideOfficeArea, OFFICE_LOCATION, OFFICE_RADIUS_METERS } = require("../utils/geofence");
const { getAttendanceRules, calculateAttendanceStatus } = require("../utils/attendanceRules");
const { generateIndianHolidays } = require("../services/indianHolidayService");

const TRACKING_MIN_INTERVAL_MS = 15000;
const TRANSITION_CONFIRMATIONS = 2;
const TRANSITION_CONFIRMATION_WINDOW_MS = 120000;
const STALE_LOCATION_SECONDS = 90;
const OFFLINE_LOCATION_SECONDS = 300;
const trackingState = new Map();
const transitionState = new Map();
const trackingAlertState = new Map();

const OUTSIDE_REASONS = [
  "Client Visit",
  "Client Meeting",
  "Official Work",
  "Field Work",
  "Branch Visit",
  "Office Meeting",
  "Lunch / Meal",
  "Tea / Short Break",
  "Bank / Documentation",
  "Delivery / Collection",
  "Business Travel",
  "Personal Work",
  "Other"
];

const getApprovalReasons = (rules) => String(
  rules.outside_approval_reasons || "Client Visit,Client Meeting,Official Work,Field Work,Branch Visit,Business Travel"
).split(",").map((reason) => reason.trim()).filter(Boolean);

// -------------------------------------------------------------
// Fire-and-forget helper: keep `attendance.outside_activity_active`
// in sync with `outside_office_activities`. Never throws — the
// periodic reconcile in db.js is the safety net.
// -------------------------------------------------------------
const syncOutsideFlag = (attendanceId) => {
  if (!attendanceId || typeof db.syncAttendanceOutsideFlag !== "function") return;
  db.syncAttendanceOutsideFlag(attendanceId).catch((err) => {
    console.warn("[outside-flag] sync failed for attendance", attendanceId, ":", err.message);
  });
};

const getActiveAttendance = async (userId) => {
  const [rows] = await db.promise().query(
    `SELECT a.*
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     WHERE a.user_id = ?
       AND u.status = 'active'
       AND a.attendance_date = ?
       AND a.check_in IS NOT NULL
       AND a.check_out IS NULL
     ORDER BY a.id DESC LIMIT 1`,
    [userId, getIndiaDate()]
  );
  return rows[0] || null;
};

exports.getTrackingHistory = async (req, res) => {
  try {
    const userId = Number(req.query.userId);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(500, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 100));
    const date = String(req.query.date || "");
    if (!Number.isInteger(userId) || userId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ success: false, message: "A valid userId and date (YYYY-MM-DD) are required" });
    }

    const offset = (page - 1) * pageSize;
    const [rows] = await db.promise().query(
      `SELECT latitude, longitude, accuracy, tracked_at
       FROM employee_tracking
       WHERE user_id = ? AND DATE(tracked_at) = ?
       ORDER BY tracked_at ASC, id ASC
       LIMIT ? OFFSET ?`,
      [userId, date, pageSize, offset]
    );
    const [countRows] = await db.promise().query(
      "SELECT COUNT(*) AS total FROM employee_tracking WHERE user_id = ? AND DATE(tracked_at) = ?",
      [userId, date]
    );
    const total = Number(countRows[0]?.total || 0);
    res.json({ success: true, points: rows, page, pageSize, total, hasMore: offset + rows.length < total });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch tracking history", error: error.message });
  }
};

const getOpenActivity = async (userId, attendanceId) => {
  const [rows] = await db.promise().query(
    "SELECT * FROM outside_office_activities WHERE user_id = ? AND attendance_id = ? AND returned_at IS NULL ORDER BY id DESC LIMIT 1",
    [userId, attendanceId]
  );
  return rows[0] || null;
};

const isValidCoordinate = (latitude, longitude) => (
  Number.isFinite(Number(latitude)) && Number(latitude) >= -90 && Number(latitude) <= 90
  && Number.isFinite(Number(longitude)) && Number(longitude) >= -180 && Number(longitude) <= 180
);

const isValidCapturedAt = (capturedAt) => {
  if (!capturedAt) return true;
  const timestamp = new Date(capturedAt).getTime();
  const now = Date.now();
  return Number.isFinite(timestamp) && timestamp <= now + 30000 && timestamp >= now - 300000;
};

const normalizeCapturedAt = (capturedAt) => {
  const parsed = capturedAt ? new Date(capturedAt) : new Date();
  return parsed.toISOString().slice(0, 19).replace("T", " ");
};

const getTransitionKey = (userId, attendanceId) => `${userId}:${attendanceId}`;

const confirmTransition = (userId, attendanceId, state) => {
  const key = getTransitionKey(userId, attendanceId);
  const now = Date.now();
  const previous = transitionState.get(key);
  if (!previous || previous.state !== state || now - previous.lastAt > TRANSITION_CONFIRMATION_WINDOW_MS) {
    transitionState.set(key, { state, count: 1, lastAt: now });
    return false;
  }
  previous.count += 1;
  previous.lastAt = now;
  transitionState.set(key, previous);
  return previous.count >= TRANSITION_CONFIRMATIONS;
};

const clearTransition = (userId, attendanceId) => transitionState.delete(getTransitionKey(userId, attendanceId));

const correctionFields = new Set(["check_in", "check_out"]);

// -------------------------------------------------------------
// FIXED: was `LEFT JOIN shifts s ON s.id = (SELECT shift_id FROM users WHERE id = a.user_id)`
//        (subquery in ON → rejected by TiDB)
// -------------------------------------------------------------
const getAttendanceWithRules = async (attendanceId) => {
  const [rows] = await db.promise().query(
    `SELECT a.*, s.start_time AS shift_start, s.end_time AS shift_end
     FROM attendance a
     LEFT JOIN users u ON u.id = a.user_id
     LEFT JOIN shifts s ON s.id = u.shift_id
     WHERE a.id = ? LIMIT 1`,
    [attendanceId]
  );
  return rows[0] || null;
};

const recalculateAttendance = async (attendanceId) => {
  const attendance = await getAttendanceWithRules(attendanceId);
  if (!attendance) return null;

  const rules = await getAttendanceRules(db);
  const workingHours = attendance.check_in && attendance.check_out
    ? Math.max(0, (new Date(attendance.check_out) - new Date(attendance.check_in)) / 3600000).toFixed(2)
    : 0;
  const [holidayRows] = await db.promise().query(
    "SELECT id FROM holidays WHERE holiday_date = ? AND COALESCE(is_active, 1) = 1",
    [attendance.attendance_date]
  );
  const status = holidayRows.length
    ? "Holiday"
    : attendance.check_in
      ? calculateAttendanceStatus(new Date(attendance.check_in), rules)
      : attendance.status;

  await db.promise().query(
    "UPDATE attendance SET working_hours = ?, status = ? WHERE id = ?",
    [workingHours, status, attendanceId]
  );
  return { ...attendance, working_hours: workingHours, status };
};

const insertAuditLog = async (req, action, entityType, entityId, details) => {
  await db.promise().query(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.user.id, action, entityType, entityId, JSON.stringify(details), req.ip || null]
  );
};

const notifyUser = async (req, userId, title, message, relatedId, notificationType) => {
  await db.promise().query(
    `INSERT INTO notifications (user_id, title, message, notification_type, related_id, is_read, role, created_at)
     SELECT ?, ?, ?, ?, ?, 0, role, NOW() FROM users WHERE id = ?`,
    [userId, title, message, notificationType, relatedId, userId]
  );
  const io = req?.app?.get("io");
  if (io) io.to(`user_${userId}`).emit("notification", { title, message, relatedId });
};

const getCheckoutDeadline = (attendance, rules) => {
  const startTime = attendance.shift_start || rules.office_start_time;
  const endTime = attendance.shift_end || rules.office_end_time;
  const attendanceDate = attendance.attendance_date instanceof Date
    ? attendance.attendance_date.toISOString().slice(0, 10)
    : String(attendance.attendance_date).slice(0, 10);
  const deadline = new Date(`${attendanceDate}T${endTime}`);
  if (endTime < startTime) deadline.setDate(deadline.getDate() + 1);
  deadline.setMinutes(deadline.getMinutes() + Number(rules.auto_checkout_grace_minutes || 0));
  return deadline;
};

const notifyAdmins = async (req, title, message, relatedId, notificationType = "outside_activity") => {
  const [admins] = await db.promise().query(
    "SELECT id FROM users WHERE role = 'admin' AND status = 'active'"
  );
  if (admins.length) {
    await Promise.all(admins.map((admin) => db.promise().query(
      `INSERT INTO notifications (user_id, title, message, notification_type, related_id, is_read, role, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 'admin', NOW())`,
      [admin.id, title, message, notificationType, relatedId]
    )));
  }

  const io = req?.app?.get("io");
  if (io) {
    io.to("role_admin").emit("admin-notification", { title, message, activityId: relatedId });
  }
};

const notifyAdminsOnce = async (req, title, message, relatedId, notificationType, dedupeMinutes = 30) => {
  const [admins] = await db.promise().query(
    "SELECT id FROM users WHERE role = 'admin' AND status = 'active'"
  );
  if (!admins.length) return;
  await Promise.all(admins.map((admin) => db.promise().query(
    `INSERT INTO notifications (user_id, title, message, notification_type, related_id, is_read, role, created_at)
     SELECT ?, ?, ?, ?, ?, 0, 'admin', NOW()
     WHERE NOT EXISTS (
       SELECT 1 FROM notifications
       WHERE user_id = ? AND notification_type = ? AND related_id = ?
         AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)
     )`,
    [admin.id, title, message, notificationType, relatedId, admin.id, notificationType, relatedId, dedupeMinutes]
  )));
  const io = req?.app?.get("io") || req;
  if (io) io.to("role_admin").emit("admin-notification", { title, message, activityId: relatedId, notificationType });
};

const closeActivity = async (req, activity, latitude = null, longitude = null, closedAt = new Date()) => {
  const [latest] = await db.promise().query(
    `SELECT latitude, longitude FROM employee_tracking
     WHERE user_id = ? AND attendance_id = ? ORDER BY tracked_at DESC LIMIT 1`,
    [activity.user_id, activity.attendance_id]
  );
  const finalLocation = latest[0] || {};
  const nextStatus = !activity.reason
    ? "Pending"
    : activity.approval_status === "Rejected"
      ? "Rejected"
      : "Completed";

  await db.promise().query(
    `UPDATE outside_office_activities
     SET returned_at = ?,
         duration_minutes = TIMESTAMPDIFF(MINUTE, started_at, ?),
         return_latitude = ?, return_longitude = ?, status = ?
     WHERE id = ? AND returned_at IS NULL`,
    [closedAt, closedAt, latitude ?? finalLocation.latitude ?? null, longitude ?? finalLocation.longitude ?? null, nextStatus, activity.id]
  );

  // Flag no longer active once returned_at is set
  syncOutsideFlag(activity.attendance_id);

  return { ...activity, status: nextStatus, returned_at: closedAt, return_latitude: latitude ?? finalLocation.latitude, return_longitude: longitude ?? finalLocation.longitude };
};

const notifyDurationThreshold = async (req, activity, rules, userName, departmentName) => {
  const [rows] = await db.promise().query(
    "SELECT TIMESTAMPDIFF(MINUTE, started_at, NOW()) AS duration, alert_level FROM outside_office_activities WHERE id = ?",
    [activity.id]
  );
  const current = rows[0];
  if (!current) return;

  const thresholds = [
    Number(rules.outside_warning_minutes || 10),
    Number(rules.outside_alert_minutes || 30),
    Number(rules.outside_escalation_minutes || 60)
  ];
  let level = 0;
  thresholds.forEach((threshold, index) => {
    if (current.duration >= threshold) level = index + 1;
  });
  if (level <= Number(current.alert_level || 0)) return;

  await db.promise().query("UPDATE outside_office_activities SET alert_level = ? WHERE id = ?", [level, activity.id]);
  const severity = level === 1 ? "Warning" : level === 2 ? "Alert" : "Escalation";
  await notifyAdmins(
    req,
    `Outside Office ${severity}`,
    `${userName} (${departmentName || "No department"}) is outside for ${current.duration} minutes${activity.reason ? ` for ${activity.reason}` : " without a reason"}`,
    activity.id,
    "outside_activity_threshold"
  );
};

const getIndiaDate = (date = new Date()) => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).format(date);

exports.trackLocation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { latitude, longitude, accuracy, capturedAt } = req.body;

    if (!isValidCoordinate(latitude, longitude)) {
      return res.status(400).json({ success: false, message: "Valid latitude and longitude are required" });
    }
    if (!isValidCapturedAt(capturedAt)) {
      return res.status(400).json({ success: false, message: "Location timestamp is invalid or stale" });
    }

    const rules = await getAttendanceRules(db);
    const attendance = await getActiveAttendance(userId);
    if (!attendance) {
      return res.status(409).json({ success: false, message: "No active attendance to track" });
    }

    const numericAccuracy = Number(accuracy);
    if (!Number.isFinite(numericAccuracy) || numericAccuracy < 0) {
      return res.status(400).json({ success: false, message: "Valid GPS accuracy is required" });
    }
    if (numericAccuracy > Number(rules.gps_accuracy_threshold_meters || 100)) {
      return res.json({ success: true, message: "Location accuracy is too poor", ignoredForActivity: true, lastKnownState: "retained" });
    }

    const trackingKey = getTransitionKey(userId, attendance.id);
    const receivedAt = Date.now();
    const previousTracking = trackingState.get(trackingKey);
    if (previousTracking && receivedAt - previousTracking.receivedAt < TRACKING_MIN_INTERVAL_MS) {
      return res.status(202).json({ success: true, message: "Location update throttled", throttled: true });
    }
    if (previousTracking && previousTracking.latitude === Number(latitude) && previousTracking.longitude === Number(longitude)) {
      trackingState.set(trackingKey, { ...previousTracking, receivedAt });
      return res.status(202).json({ success: true, message: "Duplicate location ignored", duplicate: true });
    }
    const trackedAt = normalizeCapturedAt(capturedAt);
    trackingState.set(trackingKey, { receivedAt, latitude: Number(latitude), longitude: Number(longitude) });

    await db.promise().query(
      "INSERT INTO employee_tracking (user_id, attendance_id, latitude, longitude, accuracy, tracked_at) VALUES (?, ?, ?, ?, ?, ?)",
      [userId, attendance.id, latitude, longitude, numericAccuracy, trackedAt]
    );

    const payload = { userId, latitude: Number(latitude), longitude: Number(longitude), accuracy: numericAccuracy, trackedAt };
    const io = req.app.get("io");

    const locationCheck = isInsideOfficeArea(latitude, longitude, rules.geofence_radius_meters);
    let activity = await getOpenActivity(userId, attendance.id);

    if (locationCheck.allowed && activity && confirmTransition(userId, attendance.id, "inside")) {
      activity = await closeActivity(req, activity, latitude, longitude);
      // closeActivity already syncs the flag
      clearTransition(userId, attendance.id);
      await notifyAdminsOnce(
        req,
        "Employee Returned to Office",
        `${req.user.name || "Employee"} returned inside the office geofence`,
        attendance.id,
        "gps_entry",
        1440
      );
    } else if (!locationCheck.allowed && !activity && confirmTransition(userId, attendance.id, "outside")) {
      const [result] = await db.promise().query(
        `INSERT INTO outside_office_activities
         (user_id, attendance_id, status, approval_status, requires_approval, started_at, start_latitude, start_longitude)
         VALUES (?, ?, 'Pending', 'Pending', 0, NOW(), ?, ?)`,
        [userId, attendance.id, latitude, longitude]
      );
      activity = { id: result.insertId, user_id: userId, attendance_id: attendance.id, status: "Pending", approval_status: "Pending", reason: null };
      // A new "open" activity exists → flag should be 1 (though status=Pending means no approval yet,
      // sync will set it to 0 since status !== 'Approved'; that's fine — the flag flips to 1 only after approval)
      syncOutsideFlag(attendance.id);
      await notifyAdminsOnce(
        req,
        "Employee Left Office",
        `${req.user.name || "Employee"} left the office geofence`,
        result.insertId,
        "gps_exit",
        1440
      );
    } else if (!locationCheck.allowed && activity) {
      const [employeeRows] = await db.promise().query(
        `SELECT u.name, d.department_name FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE u.id = ?`,
        [userId]
      );
      await notifyDurationThreshold(req, activity, rules, employeeRows[0]?.name || "Employee", employeeRows[0]?.department_name);
    }

    if (io) {
      const update = { ...payload, insideOffice: locationCheck.allowed, distance: locationCheck.distance, activityId: activity?.id || null, activityStatus: activity?.status || null, reason: activity?.reason || null, outsideActivity: activity || null };
      io.to("role_admin").emit("location-update", update);
      io.to(`user_${userId}`).emit("location-update", update);
    }

    res.json({
      success: true,
      message: "Location tracked",
      insideOffice: locationCheck.allowed,
      distance: locationCheck.distance,
      outsideActivity: activity ? { ...activity, needsReason: !activity.reason && !locationCheck.allowed } : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to track location", error: error.message });
  }
};

// -------------------------------------------------------------
// FIXED: was `LEFT JOIN employee_tracking et ON et.id = (SELECT latest.id …)`
//        (correlated subquery in ON → "ON condition doesn't support subqueries yet")
//        Now uses a GROUP BY derived table on attendance_id, joined by plain equality.
// -------------------------------------------------------------
exports.scanTrackingAlerts = async (io) => {
  try {
    const rules = await getAttendanceRules(db);
    const [rows] = await db.promise().query(
      `SELECT a.id AS attendance_id, a.user_id, u.name, et.tracked_at, et.accuracy
       FROM attendance a
       JOIN users u ON u.id = a.user_id AND u.status = 'active'
       LEFT JOIN (
         SELECT attendance_id, MAX(id) AS last_tracking_id
         FROM employee_tracking
         WHERE attendance_id IS NOT NULL
         GROUP BY attendance_id
       ) latest ON latest.attendance_id = a.id
       LEFT JOIN employee_tracking et ON et.id = latest.last_tracking_id
       WHERE a.check_in IS NOT NULL AND a.check_out IS NULL`
    );
    for (const row of rows) {
      const ageSeconds = row.tracked_at ? Math.max(0, (Date.now() - new Date(row.tracked_at).getTime()) / 1000) : Infinity;
      const state = ageSeconds > OFFLINE_LOCATION_SECONDS
        ? "offline"
        : ageSeconds > STALE_LOCATION_SECONDS
          ? "stale"
          : null;
      if (state && trackingAlertState.get(row.user_id) !== state) {
        trackingAlertState.set(row.user_id, state);
        await notifyAdminsOnce(
          io,
          `GPS ${state === "offline" ? "Offline" : "Stale"}`,
          `${row.name} GPS is ${state} (last update: ${row.tracked_at ? new Date(row.tracked_at).toLocaleString() : "none"})`,
          row.attendance_id,
          `gps_${state}`,
          60
        );
      } else if (!state && trackingAlertState.get(row.user_id)) {
        trackingAlertState.delete(row.user_id);
      }
      if (Number(row.accuracy) > Number(rules.gps_accuracy_threshold_meters || 100)) {
        await notifyAdminsOnce(
          io,
          "Poor GPS Accuracy",
          `${row.name} reported GPS accuracy of ${Math.round(Number(row.accuracy))}m`,
          row.attendance_id,
          "gps_poor_accuracy",
          60
        );
      }
    }
    const [outsideRows] = await db.promise().query(
      `SELECT oa.*, u.name, d.department_name
       FROM outside_office_activities oa
       JOIN users u ON u.id = oa.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE oa.returned_at IS NULL`
    );
    for (const activity of outsideRows) {
      await notifyDurationThreshold(io, activity, rules, activity.name, activity.department_name);
    }
  } catch (error) {
    // Log the full stack + SQL so a future regression is debuggable
    console.error("Tracking alert scan failed:", error.message);
    if (error.sql) console.error("SQL:", error.sql);
    console.error(error.stack);
  }
};

// -------------------------------------------------------------
// FIXED: two subqueries in ON (latest tracking + latest open activity)
//        Replaced with GROUP BY derived tables joined by plain equality.
//        All ${whereClause} filter references (oa.id, oa.reason, et.tracked_at)
//        still resolve because the aliases `oa` and `et` are preserved.
// -------------------------------------------------------------
exports.getLiveTracking = async (req, res) => {
  try {
    const { departmentId, userId, status } = req.query || {};
    const rules = await getAttendanceRules(db);
    const filters = [
      "a.check_in IS NOT NULL",
      "a.check_out IS NULL",
      "u.status = 'active'"
    ];
    const values = [];

    if (departmentId && departmentId !== "all" && departmentId !== "ALL") {
      if (!Number.isInteger(Number(departmentId)) || Number(departmentId) <= 0) {
        return res.status(400).json({ success: false, message: "Invalid department filter" });
      }
      filters.push("u.department_id = ?");
      values.push(Number(departmentId));
    }

    if (userId && userId !== "all" && userId !== "ALL") {
      if (!Number.isInteger(Number(userId)) || Number(userId) <= 0) {
        return res.status(400).json({ success: false, message: "Invalid employee filter" });
      }
      filters.push("a.user_id = ?");
      values.push(Number(userId));
    }

    if (status && status !== "all" && status !== "ALL") {
      const normalizedStatus = String(status).trim();
      const activityReasonList = "('Lunch / Meal', 'Tea / Short Break')";

      if (normalizedStatus === "Working") {
        filters.push("oa.id IS NULL");
      } else if (normalizedStatus === "On Break") {
        filters.push("oa.id IS NOT NULL AND oa.reason IN " + activityReasonList);
      } else if (normalizedStatus === "Outside Office") {
        filters.push("oa.id IS NOT NULL");
      } else if (["LIVE", "STALE", "OFFLINE", "Offline"].includes(normalizedStatus)) {
        const trackingStatus = normalizedStatus.toUpperCase();
        filters.push("CASE WHEN TIMESTAMPDIFF(SECOND, et.tracked_at, NOW()) <= ? THEN 'LIVE' WHEN TIMESTAMPDIFF(SECOND, et.tracked_at, NOW()) <= ? THEN 'STALE' ELSE 'OFFLINE' END = ?");
        values.push(STALE_LOCATION_SECONDS, OFFLINE_LOCATION_SECONDS, trackingStatus);
      }
    }

    const whereClause = `WHERE ${filters.join(" AND ")}`;

    const [rows] = await db.promise().query(
      `SELECT et.*, a.check_in, a.status AS attendance_status, u.name, u.employee_id, u.profile_photo,
              d.department_name,
              oa.reason AS outside_reason, oa.description AS outside_description,
              oa.status AS outside_status, oa.approval_status AS outside_approval_status,
              oa.started_at AS outside_started_at, oa.returned_at AS outside_returned_at,
              oa.duration_minutes AS outside_duration_minutes,
              CASE
                WHEN TIMESTAMPDIFF(SECOND, et.tracked_at, NOW()) <= ? THEN 'LIVE'
                WHEN TIMESTAMPDIFF(SECOND, et.tracked_at, NOW()) <= ? THEN 'STALE'
                ELSE 'OFFLINE'
              END AS tracking_status
       FROM attendance a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN (
         SELECT attendance_id, MAX(id) AS last_tracking_id
         FROM employee_tracking
         WHERE attendance_id IS NOT NULL
         GROUP BY attendance_id
       ) latest_et ON latest_et.attendance_id = a.id
       LEFT JOIN employee_tracking et ON et.id = latest_et.last_tracking_id
       LEFT JOIN (
         SELECT attendance_id, MAX(id) AS last_activity_id
         FROM outside_office_activities
         WHERE returned_at IS NULL
         GROUP BY attendance_id
       ) latest_oa ON latest_oa.attendance_id = a.id
       LEFT JOIN outside_office_activities oa ON oa.id = latest_oa.last_activity_id
       ${whereClause}
       ORDER BY et.tracked_at DESC, u.name ASC`,
      [STALE_LOCATION_SECONDS, OFFLINE_LOCATION_SECONDS, ...values]
    );

    res.json({
      locations: rows,
      officeLocation: OFFICE_LOCATION,
      geofenceRadiusMeters: Number(rules.geofence_radius_meters || OFFICE_RADIUS_METERS)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch live tracking", error: error.message });
  }
};

exports.checkIn = async (req, res) => {
  try {
    const userId = req.user.id;
    const { latitude, longitude } = req.body;

    if (!latitude || !longitude) {
      return res.status(400).json({ success: false, message: "Location is required" });
    }

    const rules = await getAttendanceRules(db);
    const locationCheck = isInsideOfficeArea(latitude, longitude, rules.geofence_radius_meters);
    if (!locationCheck.allowed) {
      return res.status(403).json({ success: false, message: "Outside office radius", distance: locationCheck.distance });
    }

    const today = getIndiaDate();
    const [existing] = await db.promise().query("SELECT id FROM attendance WHERE user_id = ? AND attendance_date = ?", [userId, today]);

    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: "Attendance already marked today" });
    }

    const checkInTime = new Date();
    await generateIndianHolidays(db, Number(today.slice(0, 4)));
    const [holidayRows] = await db.promise().query("SELECT id FROM holidays WHERE holiday_date = ? AND COALESCE(is_active, 1) = 1", [today]);
    const status = holidayRows.length ? "Holiday" : calculateAttendanceStatus(checkInTime, rules);

    const [result] = await db.promise().query(
      "INSERT INTO attendance (user_id, attendance_date, check_in, latitude, longitude, status) VALUES (?, ?, NOW(), ?, ?, ?)",
      [userId, today, latitude, longitude, status]
    );

    const io = req.app.get("io");
    if (io) {
      io.to("role_admin").emit("attendance-update", { userId, type: "CHECK_IN", time: new Date(), attendanceId: result.insertId });
      io.to("role_admin").emit("admin-notification", { title: "Attendance Update", message: status === "Holiday" ? "Holiday attendance recorded" : "A new attendance check-in was recorded" });
      io.to(`user_${userId}`).emit("attendance-update", { userId, type: "CHECK_IN", time: new Date(), attendanceId: result.insertId });
    }

    res.json({ success: true, message: status === "Holiday" ? "Holiday attendance recorded" : "Check-In Successful", attendanceId: result.insertId });
  } catch (error) {
    res.status(500).json({ success: false, message: "Check-in failed", error: error.message });
  }
};

exports.checkOut = async (req, res) => {
  try {
    const userId = req.user.id;
    const attendance = await getActiveAttendance(userId);
    if (!attendance) {
      return res.status(404).json({ success: false, message: "Attendance record not found" });
    }

    const checkOutTime = new Date();
    const workingHours = attendance.check_in ? ((checkOutTime - new Date(attendance.check_in)) / 3600000).toFixed(2) : 0;

    await db.promise().query(
      "UPDATE attendance SET check_out = ?, working_hours = ?, checkout_source = 'MANUAL' WHERE id = ? AND check_out IS NULL",
      [checkOutTime, workingHours, attendance.id]
    );

    const openActivity = await getOpenActivity(userId, attendance.id);
    if (openActivity) await closeActivity(req, openActivity);
    // Check-out closes the shift → flag must be 0 even if no activity was open
    syncOutsideFlag(attendance.id);
    trackingState.delete(getTransitionKey(userId, attendance.id));
    clearTransition(userId, attendance.id);

    const io = req.app.get("io");
    if (io) {
      io.to("role_admin").emit("attendance-update", { userId, type: "CHECK_OUT", time: checkOutTime, attendanceId: attendance.id });
      io.to(`user_${userId}`).emit("attendance-update", { userId, type: "CHECK_OUT", time: checkOutTime, attendanceId: attendance.id });
    }

    res.json({ success: true, message: "Check-Out Successful" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Check-out failed", error: error.message });
  }
};

exports.getOpenOutsideActivity = async (req, res) => {
  try {
    const attendance = await getActiveAttendance(req.user.id);
    const activity = attendance ? await getOpenActivity(req.user.id, attendance.id) : null;
    res.json({
      success: true,
      activeAttendance: attendance ? {
        id: attendance.id,
        check_in: attendance.check_in,
        status: attendance.status,
        working_hours: attendance.working_hours,
        checkout_source: attendance.checkout_source || null,
        currentActivity: activity?.reason || (activity ? "Outside Office" : "Working")
      } : null,
      activity
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to recover outside activity", error: error.message });
  }
};

exports.setOutsideActivityReason = async (req, res) => {
  try {
    const activityId = Number(req.params.id);
    const { reason, description } = req.body;
    if (!OUTSIDE_REASONS.includes(reason)) return res.status(400).json({ success: false, message: "Invalid outside-office reason" });
    if (reason === "Other" && !String(description || "").trim()) return res.status(400).json({ success: false, message: "Description is required for Other" });

    const [activities] = await db.promise().query(
      "SELECT * FROM outside_office_activities WHERE id = ? AND user_id = ? AND returned_at IS NULL LIMIT 1",
      [activityId, req.user.id]
    );
    const activity = activities[0];
    if (!activity) return res.status(404).json({ success: false, message: "Open outside activity not found" });

    const rules = await getAttendanceRules(db);
    const requiresApproval = getApprovalReasons(rules).includes(reason);
    const status = requiresApproval ? "Pending" : "Approved";
    const approvalStatus = requiresApproval ? "Pending" : "Approved";
    await db.promise().query(
      `UPDATE outside_office_activities
       SET reason = ?, description = ?, requires_approval = ?, status = ?, approval_status = ?
       WHERE id = ?`,
      [reason, reason === "Other" ? String(description).trim().slice(0, 255) : null, requiresApproval ? 1 : 0, status, approvalStatus, activityId]
    );

    // If auto-approved (status='Approved', returned_at still NULL) → flag becomes 1
    syncOutsideFlag(activity.attendance_id);

    if (requiresApproval) {
      const [employeeRows] = await db.promise().query(
        `SELECT u.name, d.department_name FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE u.id = ?`,
        [req.user.id]
      );
      await notifyAdmins(req, "Outside Office Approval Required", `${employeeRows[0]?.name || "Employee"} selected ${reason}`, activityId);
    }

    res.json({ success: true, status, approvalStatus, requiresApproval });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to save outside activity reason", error: error.message });
  }
};

exports.getOutsideActivities = async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      `SELECT oa.*, u.name, d.department_name,
        (SELECT et.latitude FROM employee_tracking et WHERE et.user_id = oa.user_id ORDER BY et.tracked_at DESC LIMIT 1) AS current_latitude,
        (SELECT et.longitude FROM employee_tracking et WHERE et.user_id = oa.user_id ORDER BY et.tracked_at DESC LIMIT 1) AS current_longitude
       FROM outside_office_activities oa
       JOIN users u ON u.id = oa.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       ORDER BY oa.started_at DESC`
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch outside activities", error: error.message });
  }
};

exports.updateOutsideActivityStatus = async (req, res) => {
  try {
    const activityId = Number(req.params.id);
    const { status } = req.body;
    if (!["Approved", "Rejected"].includes(status)) return res.status(400).json({ success: false, message: "Invalid approval status" });
    const [result] = await db.promise().query(
      `UPDATE outside_office_activities
       SET approval_status = ?, status = ?, approved_by = ?, approved_at = NOW()
       WHERE id = ? AND returned_at IS NULL AND requires_approval = 1`,
      [status, status, req.user.id, activityId]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: "Pending outside activity not found" });
    const [activityRows] = await db.promise().query(
      "SELECT user_id, attendance_id FROM outside_office_activities WHERE id = ?",
      [activityId]
    );
    const row = activityRows[0] || {};
    syncOutsideFlag(row.attendance_id);   // approve → 1, reject → 0
    const io = req.app.get("io");
    if (io && row.user_id) io.to(`user_${row.user_id}`).emit("notification", { title: `Outside Activity ${status}`, message: `Your outside activity was ${status.toLowerCase()}`, activityId });
    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to update outside activity status", error: error.message });
  }
};

const normalizeCorrectionValue = (value) => {
  const parsed = new Date(value);
  if (!value || Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19).replace("T", " ");
};

exports.createCorrectionRequest = async (req, res) => {
  try {
    const { attendance_id, field_name, requested_value, reason } = req.body;
    const attendanceId = Number(attendance_id);
    const trimmedReason = String(reason || "").trim();
    if (!Number.isInteger(attendanceId) || attendanceId <= 0 || !correctionFields.has(field_name) || !requested_value || !trimmedReason) {
      return res.status(400).json({ success: false, message: "Attendance, correction field, requested value and reason are required" });
    }

    const attendance = await getAttendanceWithRules(attendanceId);
    if (!attendance || String(attendance.user_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: "You can only correct your own attendance" });
    }

    const normalizedValue = normalizeCorrectionValue(requested_value);
    if (!normalizedValue) return res.status(400).json({ success: false, message: "Requested time is invalid" });
    const nextCheckIn = field_name === "check_in" ? normalizedValue : attendance.check_in;
    const nextCheckOut = field_name === "check_out" ? normalizedValue : attendance.check_out;
    if (nextCheckIn && nextCheckOut && new Date(nextCheckOut) < new Date(nextCheckIn)) {
      return res.status(422).json({ success: false, message: "Check-out cannot be before check-in" });
    }

    const originalValue = attendance[field_name] ? new Date(attendance[field_name]).toISOString().slice(0, 19).replace("T", " ") : null;
    const [duplicates] = await db.promise().query(
      "SELECT id FROM attendance_correction_requests WHERE attendance_id = ? AND field_name = ? AND status = 'Pending' LIMIT 1",
      [attendance.id, field_name]
    );
    if (duplicates.length) return res.status(409).json({ success: false, message: "A correction request is already pending" });

    const [result] = await db.promise().query(
      `INSERT INTO attendance_correction_requests
       (attendance_id, user_id, field_name, original_value, requested_value, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
      [attendance.id, req.user.id, field_name, originalValue, normalizedValue, trimmedReason]
    );
    const requestId = result.insertId;
    const [admins] = await db.promise().query("SELECT id FROM users WHERE role = 'admin' AND status = 'active'");
    await Promise.all(admins.map((admin) => db.promise().query(
      `INSERT INTO notifications (user_id, title, message, notification_type, related_id, is_read, role, created_at)
       VALUES (?, 'Attendance Correction Request', ?, 'attendance_correction_request', ?, 0, 'admin', NOW())`,
      [admin.id, `A correction request from ${req.user.name || "an employee"} requires review`, requestId]
    )));
    await notifyUser(req, req.user.id, "Correction Submitted", "Your attendance correction request was submitted for review", requestId, "attendance_correction_submitted");
    const io = req.app.get("io");
    if (io) io.to("role_admin").emit("admin-notification", { title: "Attendance Correction Request", requestId });
    res.status(201).json({ success: true, message: "Correction request submitted", requestId });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to submit correction request", error: error.message });
  }
};

exports.getCorrectionRequests = async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      `SELECT acr.*, a.attendance_date, a.check_in, a.check_out, a.status AS attendance_status,
              u.name, u.employee_id, d.department_name, reviewer.name AS reviewer_name
       FROM attendance_correction_requests acr
       JOIN attendance a ON a.id = acr.attendance_id
       JOIN users u ON u.id = acr.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN users reviewer ON reviewer.id = acr.reviewed_by
       WHERE ${req.user.role === "admin" ? "1 = 1" : "acr.user_id = ?"}
       ORDER BY acr.created_at DESC`,
      req.user.role === "admin" ? [] : [req.user.id]
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch correction requests", error: error.message });
  }
};

exports.reviewCorrectionRequest = async (req, res) => {
  try {
    const requestId = Number(req.params.id);
    const { status } = req.body;
    const rejectionReason = String(req.body.rejection_reason || req.body.reason || "").trim();
    if (!Number.isInteger(requestId) || requestId <= 0 || !["Approved", "Rejected"].includes(status)) return res.status(400).json({ success: false, message: "Invalid correction status" });
    if (status === "Rejected" && !rejectionReason) return res.status(400).json({ success: false, message: "Rejection reason is required" });

    const [requests] = await db.promise().query(
      `SELECT acr.*, a.user_id AS attendance_user_id, a.check_in, a.check_out
       FROM attendance_correction_requests acr JOIN attendance a ON a.id = acr.attendance_id
       WHERE acr.id = ? LIMIT 1`,
      [requestId]
    );
    const request = requests[0];
    if (!request) return res.status(404).json({ success: false, message: "Correction request not found" });
    if (request.status !== "Pending") return res.status(409).json({ success: false, message: `Correction request is already ${request.status.toLowerCase()}` });
    if (String(request.attendance_user_id) === String(req.user.id)) return res.status(403).json({ success: false, message: "Employees cannot approve their own request" });

    let normalizedValue = null;
    if (status === "Approved") {
      const column = request.field_name;
      normalizedValue = normalizeCorrectionValue(request.requested_value);
      if (!correctionFields.has(column) || !normalizedValue) return res.status(422).json({ success: false, message: "Stored correction value is invalid" });
      const nextCheckIn = column === "check_in" ? normalizedValue : request.check_in;
      const nextCheckOut = column === "check_out" ? normalizedValue : request.check_out;
      if (nextCheckIn && nextCheckOut && new Date(nextCheckOut) < new Date(nextCheckIn)) return res.status(422).json({ success: false, message: "Correction would make check-out precede check-in" });
    }

    const connection = await db.promise().getConnection();
    try {
      await connection.beginTransaction();
      if (status === "Approved") {
        const column = request.field_name;
        await connection.query(
          `UPDATE attendance SET ${column} = ?, ${column === "check_out" ? "checkout_source = 'MANUAL'," : ""} updated_at = NOW() WHERE id = ?`,
          [normalizedValue, request.attendance_id]
        );
      }
      const [result] = await connection.query(
        `UPDATE attendance_correction_requests
         SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ? AND status = 'Pending'`,
        [status, status === "Rejected" ? rejectionReason : null, req.user.id, requestId]
      );
      if (!result.affectedRows) {
        await connection.rollback();
        return res.status(409).json({ success: false, message: "Correction request was already reviewed" });
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (status === "Approved") {
      await recalculateAttendance(request.attendance_id);
      await insertAuditLog(req, "ATTENDANCE_CORRECTION_APPROVED", "attendance", request.attendance_id, {
        employee_id: request.user_id,
        correction_request_id: request.id,
        field: request.field_name,
        original_value: request.original_value,
        new_value: normalizedValue,
        reason: request.reason
      });
    }

    const message = status === "Approved"
      ? "Your attendance correction request was approved"
      : `Your attendance correction request was rejected: ${rejectionReason}`;
    await notifyUser(req, request.user_id, `Correction ${status}`, message, requestId, `attendance_correction_${status.toLowerCase()}`);
    const io = req.app.get("io");
    if (io) io.to("role_admin").emit("attendance-update", { type: "CORRECTION_REVIEWED", requestId, status, attendanceId: request.attendance_id });
    res.json({ success: true, message: `Correction ${status.toLowerCase()}` });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to review correction request", error: error.message });
  }
};

exports.autoCheckoutActiveAttendances = async (io) => {
  try {
    const rules = await getAttendanceRules(db);
    if (Number(rules.auto_checkout_enabled) === 0) return;
    const [rows] = await db.promise().query(
      `SELECT a.*, u.name, u.email, s.start_time AS shift_start, s.end_time AS shift_end
       FROM attendance a JOIN users u ON u.id = a.user_id
       LEFT JOIN shifts s ON s.id = u.shift_id
       WHERE a.check_in IS NOT NULL AND a.check_out IS NULL`
    );
    for (const attendance of rows) {
      const deadline = getCheckoutDeadline(attendance, rules);
      if (new Date() < deadline) continue;
      const checkoutTime = new Date();
      const workingHours = ((checkoutTime - new Date(attendance.check_in)) / 3600000).toFixed(2);
      const [result] = await db.promise().query(
        "UPDATE attendance SET check_out = ?, working_hours = ?, checkout_source = 'AUTO' WHERE id = ? AND check_out IS NULL",
        [checkoutTime, workingHours, attendance.id]
      );
      if (!result.affectedRows) continue;
      const activity = await getOpenActivity(attendance.user_id, attendance.id);
      if (activity) await closeActivity(null, activity, null, null, checkoutTime);
      // Shift is now closed → flag must be 0
      syncOutsideFlag(attendance.id);
      await notifyUser(null, attendance.user_id, "Automatic Check-Out", "Your attendance was automatically checked out using the configured shift end time", attendance.id, "attendance_auto_checkout");
      await notifyAdmins(null, "Automatic Check-Out", `${attendance.name} was automatically checked out`, attendance.id, "attendance_auto_checkout");
      if (io) {
        io.to("role_admin").emit("attendance-update", { userId: attendance.user_id, type: "AUTO_CHECK_OUT", time: checkoutTime, attendanceId: attendance.id });
        io.to(`user_${attendance.user_id}`).emit("attendance-update", { userId: attendance.user_id, type: "AUTO_CHECK_OUT", time: checkoutTime, attendanceId: attendance.id });
      }
    }
  } catch (error) {
    console.error("Auto checkout failed:", error.message);
  }
};

exports.getMyAttendance = async (req, res) => {
  try {
    const [rows] = await db.promise().query("SELECT * FROM attendance WHERE user_id = ? ORDER BY attendance_date DESC, created_at DESC", [req.user.id]);
    const [activities] = await db.promise().query(
      "SELECT * FROM outside_office_activities WHERE user_id = ? ORDER BY started_at DESC",
      [req.user.id]
    );
    const activitiesByAttendance = new Map();
    activities.forEach((activity) => {
      const list = activitiesByAttendance.get(activity.attendance_id) || [];
      list.push(activity);
      activitiesByAttendance.set(activity.attendance_id, list);
    });
    rows.forEach((row) => { row.outside_activities = activitiesByAttendance.get(row.id) || []; });
    res.json(rows);
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch attendance", error: error.message });
  }
};

exports.getAllAttendance = async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      "SELECT attendance.*, users.name, users.email, departments.department_name FROM attendance JOIN users ON attendance.user_id = users.id LEFT JOIN departments ON departments.id = users.department_id ORDER BY attendance.attendance_date DESC, attendance.created_at DESC"
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch attendance records", error: error.message });
  }
};
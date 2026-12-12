const mysql = require("mysql2");
const { OFFICE_RADIUS_METERS } = require("./environment");

const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {},
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: true,
});

// =============================================================
// OUTSIDE-ACTIVITY FLAG: definition used by ensureColumn / backfill
// =============================================================
// The flag is the whole point of this migration: it lets the
// tracking-alert scan do a plain scalar filter on `attendance`
// instead of a correlated subquery on `outside_office_activities`
// inside the JOIN ... ON clause — which TiDB rejects with:
//   "ON condition doesn't support subqueries yet"
//
// Semantics: 1 = there is at least one row in
//                outside_office_activities for this attendance_id
//                with status='Approved' and returned_at IS NULL.
//            0 = otherwise.
// Kept in sync by:
//   - db.syncAttendanceOutsideFlag(attendanceId)  (call from app code)
//   - db.reconcileOutsideActivityFlags()          (periodic, every ~2min)
//   - db.backfillAttendanceOutsideFlag()          (once at boot)
//
// We deliberately do NOT use SQL triggers: TiDB's trigger support is
// limited and version-dependent, and the flag is trivially repairable.
// =============================================================

const initializeSchema = async () => {
  const schema = `
    CREATE TABLE IF NOT EXISTS departments (
      id INT PRIMARY KEY AUTO_INCREMENT,
      department_name VARCHAR(100) NOT NULL UNIQUE,
      description TEXT DEFAULT NULL,
      department_head_id INT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_departments_name (department_name)
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INT PRIMARY KEY AUTO_INCREMENT,
      shift_name VARCHAR(100) NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      description TEXT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_shifts_name (shift_name)
    );

    CREATE TABLE IF NOT EXISTS users (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(100) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      role ENUM('admin','employee') NOT NULL DEFAULT 'employee',
      status ENUM('active','inactive') NOT NULL DEFAULT 'active',
      token_version INT UNSIGNED NOT NULL DEFAULT 0,
      department_id INT DEFAULT NULL,
      shift_id INT DEFAULT NULL,
      employee_id VARCHAR(50) DEFAULT NULL,
      designation VARCHAR(100) DEFAULT NULL,
      joining_date DATE DEFAULT NULL,
      phone VARCHAR(50) DEFAULT NULL,
      address TEXT DEFAULT NULL,
      emergency_contact VARCHAR(100) DEFAULT NULL,
      manager_id INT DEFAULT NULL,
      profile_photo VARCHAR(255) DEFAULT NULL,
      face_descriptor JSON DEFAULT NULL,
      face_registered BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
      FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL,
      FOREIGN KEY (manager_id) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_users_role (role),
      INDEX idx_users_department (department_id),
      INDEX idx_users_email (email),
      INDEX idx_users_employee_id (employee_id)
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id INT PRIMARY KEY AUTO_INCREMENT,
      title VARCHAR(150) NOT NULL,
      holiday_date DATE NOT NULL,
      holiday_type VARCHAR(50) NOT NULL DEFAULT 'Company',
      is_national TINYINT(1) NOT NULL DEFAULT 0,
      is_company TINYINT(1) NOT NULL DEFAULT 1,
      description TEXT DEFAULT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_holiday_date (holiday_date, title),
      INDEX idx_holidays_date (holiday_date)
    );

    CREATE TABLE IF NOT EXISTS attendance_rules (
      id INT PRIMARY KEY AUTO_INCREMENT,
      office_start_time TIME NOT NULL DEFAULT '09:00:00',
      office_end_time TIME NOT NULL DEFAULT '18:00:00',
      late_threshold_minutes INT NOT NULL DEFAULT 15,
      half_day_threshold_minutes INT NOT NULL DEFAULT 240,
      geofence_radius_meters INT NOT NULL DEFAULT ${OFFICE_RADIUS_METERS},
      gps_accuracy_threshold_meters INT NOT NULL DEFAULT 100,
      outside_warning_minutes INT NOT NULL DEFAULT 10,
      outside_alert_minutes INT NOT NULL DEFAULT 30,
      outside_escalation_minutes INT NOT NULL DEFAULT 60,
      outside_approval_reasons TEXT DEFAULT NULL,
      auto_checkout_enabled TINYINT(1) NOT NULL DEFAULT 1,
      auto_checkout_grace_minutes INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    );

    -- TiDB-safe seed for attendance_rules (no "SELECT ... WHERE NOT EXISTS" without FROM)
    INSERT INTO attendance_rules (
      office_start_time, office_end_time, late_threshold_minutes,
      half_day_threshold_minutes, geofence_radius_meters
    )
    SELECT '09:00:00', '18:00:00', 15, 240, ${OFFICE_RADIUS_METERS}
    FROM (SELECT 1 AS dummy) d
    LEFT JOIN attendance_rules r ON 1 = 1
    WHERE r.id IS NULL;

    CREATE TABLE IF NOT EXISTS attendance (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      attendance_date DATE NOT NULL,
      check_in DATETIME DEFAULT NULL,
      check_out DATETIME DEFAULT NULL,
      working_hours DECIMAL(5,2) DEFAULT 0.00,
      latitude DECIMAL(10,8) DEFAULT NULL,
      longitude DECIMAL(11,8) DEFAULT NULL,
      status ENUM('Present','Late','Half Day','Absent','Holiday') NOT NULL DEFAULT 'Present',
      checkout_source ENUM('MANUAL','AUTO') DEFAULT NULL,
      outside_activity_active TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY uq_daily_attendance (user_id, attendance_date),
      INDEX idx_attendance_date (attendance_date),
      INDEX idx_attendance_status (status),
      INDEX idx_attendance_user_date (user_id, attendance_date),
      INDEX idx_attendance_scan (outside_activity_active, check_out, check_in)
    );

    CREATE TABLE IF NOT EXISTS attendance_correction_requests (
      id INT PRIMARY KEY AUTO_INCREMENT,
      attendance_id INT NOT NULL,
      user_id INT NOT NULL,
      field_name ENUM('check_in','check_out','attendance_date','status') NOT NULL,
      original_value VARCHAR(100) DEFAULT NULL,
      requested_value VARCHAR(100) NOT NULL,
      reason TEXT NOT NULL,
      status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
      rejection_reason TEXT DEFAULT NULL,
      reviewed_by INT DEFAULT NULL,
      reviewed_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_correction_attendance (attendance_id),
      INDEX idx_correction_user (user_id),
      INDEX idx_correction_status (status),
      INDEX idx_correction_created (created_at)
    );

    CREATE TABLE IF NOT EXISTS leaves (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      leave_type VARCHAR(50) NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      days_count INT NOT NULL DEFAULT 1,
      reason TEXT NOT NULL,
      status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
      approved_by INT DEFAULT NULL,
      approved_at DATETIME DEFAULT NULL,
      rejection_reason TEXT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_leaves_status (status),
      INDEX idx_leaves_user (user_id),
      INDEX idx_leaves_date_range (start_date, end_date)
    );

    CREATE TABLE IF NOT EXISTS employee_tracking (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      attendance_id INT DEFAULT NULL,
      latitude DECIMAL(10,8) DEFAULT NULL,
      longitude DECIMAL(11,8) DEFAULT NULL,
      accuracy DECIMAL(10,2) DEFAULT NULL,
      tracked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE SET NULL,
      INDEX idx_tracking_user (user_id),
      INDEX idx_tracking_time (tracked_at),
      INDEX idx_tracking_attendance (attendance_id)
    );

    CREATE TABLE IF NOT EXISTS outside_office_activities (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      attendance_id INT NOT NULL,
      reason VARCHAR(80) DEFAULT NULL,
      description VARCHAR(255) DEFAULT NULL,
      status ENUM('Pending','Approved','Rejected','Completed') NOT NULL DEFAULT 'Pending',
      approval_status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
      requires_approval TINYINT(1) NOT NULL DEFAULT 0,
      started_at DATETIME NOT NULL,
      returned_at DATETIME DEFAULT NULL,
      duration_minutes INT DEFAULT NULL,
      start_latitude DECIMAL(10,8) DEFAULT NULL,
      start_longitude DECIMAL(11,8) DEFAULT NULL,
      return_latitude DECIMAL(10,8) DEFAULT NULL,
      return_longitude DECIMAL(11,8) DEFAULT NULL,
      approved_by INT DEFAULT NULL,
      approved_at DATETIME DEFAULT NULL,
      alert_level TINYINT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE,
      FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_outside_user (user_id),
      INDEX idx_outside_attendance (attendance_id),
      INDEX idx_outside_status (status),
      INDEX idx_outside_started (started_at),
      INDEX idx_outside_active_attendance (attendance_id, status, returned_at)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      title VARCHAR(150) NOT NULL,
      message TEXT NOT NULL,
      notification_type VARCHAR(50) NOT NULL,
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      related_id INT DEFAULT NULL,
      role VARCHAR(50) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_notifications_user (user_id),
      INDEX idx_notifications_read (is_read)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT DEFAULT NULL,
      action VARCHAR(100) NOT NULL,
      entity_type VARCHAR(100) NOT NULL,
      entity_id INT DEFAULT NULL,
      details JSON DEFAULT NULL,
      ip_address VARCHAR(45) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_audit_user (user_id),
      INDEX idx_audit_entity (entity_type, entity_id)
    );

    CREATE TABLE IF NOT EXISTS report_exports (
      id INT PRIMARY KEY AUTO_INCREMENT,
      generated_by INT DEFAULT NULL,
      report_type VARCHAR(50) NOT NULL,
      filters_json JSON DEFAULT NULL,
      file_name VARCHAR(255) DEFAULT NULL,
      file_path VARCHAR(500) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_report_exports_type (report_type),
      INDEX idx_report_exports_created (created_at)
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      token_hash VARCHAR(255) NOT NULL,
      expires_at DATETIME NOT NULL,
      revoked BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_refresh_tokens_user (user_id),
      INDEX idx_refresh_tokens_expires (expires_at)
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INT PRIMARY KEY,
      theme ENUM('dark','light','system') NOT NULL DEFAULT 'dark',
      timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
      email_notifications TINYINT(1) NOT NULL DEFAULT 1,
      push_notifications TINYINT(1) NOT NULL DEFAULT 1,
      attendance_reminders TINYINT(1) NOT NULL DEFAULT 1,
      leave_updates TINYINT(1) NOT NULL DEFAULT 1,
      security_alerts TINYINT(1) NOT NULL DEFAULT 1,
      reminder_time TIME NOT NULL DEFAULT '09:00:00',
      auto_checkout_enabled TINYINT(1) NOT NULL DEFAULT 1,
      location_tracking_enabled TINYINT(1) NOT NULL DEFAULT 1,
      face_verification_enabled TINYINT(1) NOT NULL DEFAULT 1,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS organization_settings (
      id TINYINT PRIMARY KEY,
      organization_name VARCHAR(150) NOT NULL DEFAULT 'AttendanceHub',
      address VARCHAR(255) DEFAULT NULL,
      timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
      working_days VARCHAR(50) NOT NULL DEFAULT 'Mon,Tue,Wed,Thu,Fri',
      face_recognition_enabled TINYINT(1) NOT NULL DEFAULT 1,
      face_match_threshold DECIMAL(4,3) NOT NULL DEFAULT 0.600,
      leave_policy JSON DEFAULT NULL,
      system_preferences JSON DEFAULT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    );

    -- TiDB-safe seed for organization_settings
    INSERT INTO organization_settings (id)
    SELECT 1
    FROM (SELECT 1 AS dummy) d
    LEFT JOIN organization_settings o ON o.id = 1
    WHERE o.id IS NULL;
  `;

  await db.promise().query(schema);

  // -----------------------------------------------------------
  // Idempotent column / index helpers (TiDB-safe: information_schema only)
  // -----------------------------------------------------------
  const ensureColumn = async (table, column, definition) => {
    const [columns] = await db.promise().query(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1",
      [table, column]
    );
    if (!columns.length) {
      await db.promise().query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  const ensureIndex = async (table, indexName, definition) => {
    const [indexes] = await db.promise().query(
      "SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1",
      [table, indexName]
    );
    if (!indexes.length) {
      await db.promise().query(`ALTER TABLE ${table} ADD INDEX ${indexName} ${definition}`);
    }
  };

  // Existing rules columns
  await ensureColumn("attendance_rules", "gps_accuracy_threshold_meters", "INT NOT NULL DEFAULT 100");
  await ensureColumn("attendance_rules", "outside_warning_minutes", "INT NOT NULL DEFAULT 10");
  await ensureColumn("attendance_rules", "outside_alert_minutes", "INT NOT NULL DEFAULT 30");
  await ensureColumn("attendance_rules", "outside_escalation_minutes", "INT NOT NULL DEFAULT 60");
  await ensureColumn("attendance_rules", "outside_approval_reasons", "TEXT DEFAULT NULL");
  await ensureColumn("attendance_rules", "auto_checkout_enabled", "TINYINT(1) NOT NULL DEFAULT 1");
  await ensureColumn("attendance_rules", "auto_checkout_grace_minutes", "INT NOT NULL DEFAULT 0");
  await ensureColumn("users", "phone", "VARCHAR(50) DEFAULT NULL");
  await ensureColumn("users", "address", "TEXT DEFAULT NULL");
  await ensureColumn("users", "token_version", "INT UNSIGNED NOT NULL DEFAULT 0");
  await ensureColumn("holidays", "is_active", "TINYINT(1) NOT NULL DEFAULT 1");
  await ensureColumn("attendance", "checkout_source", "ENUM('MANUAL','AUTO') DEFAULT NULL");
  await ensureColumn("employee_tracking", "attendance_id", "INT DEFAULT NULL");
  await ensureColumn("employee_tracking", "accuracy", "DECIMAL(10,2) DEFAULT NULL");
  await ensureColumn("outside_office_activities", "approval_status", "ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending'");
  await ensureColumn("outside_office_activities", "alert_level", "TINYINT NOT NULL DEFAULT 0");
  await ensureColumn("notifications", "role", "VARCHAR(50) DEFAULT NULL");
  await ensureColumn("leaves", "rejection_reason", "TEXT DEFAULT NULL");

  // ---- NEW: the flag column that fixes the TiDB scan error ----
  await ensureColumn(
    "attendance",
    "outside_activity_active",
    "TINYINT(1) NOT NULL DEFAULT 0"
  );

  // ---- NEW: indexes supporting the flag's maintenance and the scan ----
  await ensureIndex(
    "attendance",
    "idx_attendance_scan",
    "(outside_activity_active, check_out, check_in)"
  );
  await ensureIndex(
    "outside_office_activities",
    "idx_outside_active_attendance",
    "(attendance_id, status, returned_at)"
  );

  // Existing indexes
  await ensureIndex("employee_tracking", "idx_tracking_user_attendance_time", "(user_id, attendance_id, tracked_at, id)");
  await ensureIndex("outside_office_activities", "idx_outside_active_lookup", "(user_id, attendance_id, returned_at, started_at, id)");
  await ensureIndex("notifications", "idx_notifications_alert_dedupe", "(user_id, notification_type, related_id, created_at)");
  await ensureIndex("audit_logs", "idx_audit_created", "(created_at, id)");

  // Deferred FK on departments.department_head_id -> users(id)
  const [constraintRows] = await db.promise().query(`
    SELECT 1
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'departments'
      AND CONSTRAINT_NAME = 'fk_departments_head'
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    LIMIT 1;
  `);

  if (constraintRows.length === 0) {
    await db.promise().query(`
      ALTER TABLE departments
      ADD CONSTRAINT fk_departments_head
      FOREIGN KEY (department_head_id)
      REFERENCES users(id)
      ON DELETE SET NULL;
    `);
  }
};

// =============================================================
// OUTSIDE-ACTIVITY FLAG: synchronisation helpers
// =============================================================

/**
 * Recompute `attendance.outside_activity_active` for a single row.
 * Call this right after inserting, updating, or deleting a row in
 * `outside_office_activities` (approve, reject, mark returned, delete).
 *
 * TiDB-safe: uses EXISTS only in WHERE, never in a JOIN ... ON.
 */
const syncAttendanceOutsideFlag = async (attendanceId) => {
  if (!attendanceId) return;
  const [rows] = await db.promise().query(
    `SELECT 1
       FROM outside_office_activities
      WHERE attendance_id = ?
        AND status      = 'Approved'
        AND returned_at IS NULL
      LIMIT 1`,
    [attendanceId]
  );
  const active = rows.length ? 1 : 0;
  await db.promise().query(
    `UPDATE attendance
        SET outside_activity_active = ?
      WHERE id = ?
        AND outside_activity_active <> ?`,
    [active, attendanceId, active]
  );
};

/**
 * One-time full rebuild. Safe to run at every boot; it only touches
 * rows whose flag disagrees with reality.
 */
const backfillAttendanceOutsideFlag = async () => {
  // 1) Everything that should be active → set to 1
  const [setOne] = await db.promise().query(`
    UPDATE attendance a
       SET a.outside_activity_active = 1
     WHERE a.outside_activity_active = 0
       AND EXISTS (
         SELECT 1
           FROM outside_office_activities o
          WHERE o.attendance_id = a.id
            AND o.status        = 'Approved'
            AND o.returned_at   IS NULL
       )
  `);

  // 2) Everything that should not be active → set to 0
  const [setZero] = await db.promise().query(`
    UPDATE attendance a
       SET a.outside_activity_active = 0
     WHERE a.outside_activity_active = 1
       AND NOT EXISTS (
         SELECT 1
           FROM outside_office_activities o
          WHERE o.attendance_id = a.id
            AND o.status        = 'Approved'
            AND o.returned_at   IS NULL
       )
  `);

  return {
    activated: setOne.affectedRows || 0,
    deactivated: setZero.affectedRows || 0,
  };
};

/**
 * Incremental reconcile pass. Designed to be safe to call on a
 * short interval: it only scans *open* attendance rows for the
 * activation direction, and only currently-flagged rows for the
 * deactivation direction.
 */
const reconcileOutsideActivityFlags = async () => {
  // Forward direction: open shifts that should be marked active
  await db.promise().query(`
    UPDATE attendance a
       SET a.outside_activity_active = 1
     WHERE a.check_in  IS NOT NULL
       AND a.check_out IS NULL
       AND a.outside_activity_active = 0
       AND EXISTS (
         SELECT 1
           FROM outside_office_activities o
          WHERE o.attendance_id = a.id
            AND o.status        = 'Approved'
            AND o.returned_at   IS NULL
       )
  `);

  // Reverse direction: flagged rows whose activity ended / was rejected /
  // was deleted, OR whose attendance is already closed.
  await db.promise().query(`
    UPDATE attendance a
       SET a.outside_activity_active = 0
     WHERE a.outside_activity_active = 1
       AND (
         a.check_out IS NOT NULL
         OR NOT EXISTS (
           SELECT 1
             FROM outside_office_activities o
            WHERE o.attendance_id = a.id
              AND o.status        = 'Approved'
              AND o.returned_at   IS NULL
         )
       )
  `);
};

// ---- Periodic reconcile scheduler (safe to disable via env) ----
let reconcileTimer = null;

const startReconcileScheduler = () => {
  const intervalMs = Number(process.env.OUTSIDE_FLAG_RECONCILE_MS || 120000);
  if (reconcileTimer || !Number.isFinite(intervalMs) || intervalMs <= 0) return;
  reconcileTimer = setInterval(() => {
    reconcileOutsideActivityFlags().catch((err) => {
      console.warn("[outside-flag] reconcile failed:", err.message);
    });
  }, intervalMs);
  // Don't keep the process alive just because of this timer.
  if (typeof reconcileTimer.unref === "function") reconcileTimer.unref();
};

const stopReconcileScheduler = () => {
  if (reconcileTimer) {
    clearInterval(reconcileTimer);
    reconcileTimer = null;
  }
};

// =============================================================
// Bootstrap
// =============================================================

const databaseConfig = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
};

const isDatabaseError = (error) =>
  Boolean(
    error &&
      ([
        "ECONNREFUSED",
        "ETIMEDOUT",
        "PROTOCOL_CONNECTION_LOST",
        "PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR",
        "PROTOCOL_ENQUEUE_AFTER_QUIT",
        "PROTOCOL_ENQUEUE_HANDSHAKE_TWICE",
      ].includes(error.code) ||
        /connection is in closed state/i.test(error.message || ""))
  );

const initializeDatabase = async () => {
  console.log(
    `Connecting to MySQL/TiDB at ${databaseConfig.host}:${databaseConfig.port}/${databaseConfig.database}`
  );

  try {
    await db.promise().query("SELECT 1");
    console.log("✅ MySQL Connected successfully");

    await initializeSchema();
    console.log("✅ Database schema ready");

    // Bring the new flag column in sync with existing data.
    // (Idempotent: only touches rows whose flag is wrong.)
    const stats = await backfillAttendanceOutsideFlag();
    console.log(
      `✅ outside_activity_active backfill: ${stats.activated} activated, ${stats.deactivated} cleared`
    );

    startReconcileScheduler();
  } catch (error) {
    console.error(
      `❌ Database Connection Error at ${databaseConfig.host}:${databaseConfig.port}/${databaseConfig.database}:`,
      error.message
    );
    throw error;
  }
};

db.initializeDatabase = initializeDatabase;
db.isDatabaseError = isDatabaseError;
db.closeDatabase = async () => {
  stopReconcileScheduler();
  await db.end();
};

// Exports consumed by the tracking-alert / outside-activity services.
db.syncAttendanceOutsideFlag = syncAttendanceOutsideFlag;
db.reconcileOutsideActivityFlags = reconcileOutsideActivityFlags;
db.backfillAttendanceOutsideFlag = backfillAttendanceOutsideFlag;

module.exports = db;


































































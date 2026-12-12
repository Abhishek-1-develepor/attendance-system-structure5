const db = require("../config/db");
const bcrypt = require("bcryptjs");

const booleanValue = (value) => [true, 1, "1", "true"].includes(value) ? 1 : 0;
const isBoolean = (value) => [true, false, 0, 1, "0", "1", "true", "false"].includes(value);
const allowedThemes = ["dark", "light", "system"];
const allowedTimezones = ["Asia/Kolkata", "UTC", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York"];

const getSettings = async (req, res) => {
    try {
        const [userRows] = await db.promise().query(
            "SELECT * FROM user_settings WHERE user_id = ? LIMIT 1", [req.user.id]
        );
        const [orgRows] = req.user.role === "admin"
            ? await db.promise().query("SELECT * FROM organization_settings WHERE id = 1 LIMIT 1")
            : [[]];
        const [ruleRows] = req.user.role === "admin"
            ? await db.promise().query("SELECT * FROM attendance_rules ORDER BY id DESC LIMIT 1")
            : [[]];
        const [userRowsWithStatus] = await db.promise().query(
            "SELECT face_registered FROM users WHERE id = ? LIMIT 1", [req.user.id]
        );
        return res.json({
            success: true,
            settings: userRows[0] || {},
            organization: orgRows[0] || null,
            attendanceRules: ruleRows[0] || null,
            security: {
                faceRegistered: Boolean(userRowsWithStatus[0]?.face_registered),
                geolocationPermission: "browser"
            }
        });
    } catch (error) {
        console.error("Failed to fetch settings", error);
        return res.status(500).json({ success: false, message: "Failed to fetch settings" });
    }
};

const validateTimezone = (timezone) => typeof timezone === "string" && allowedTimezones.includes(timezone);
const validateUserSettings = (body) => {
    if (!body || typeof body !== "object") return "Settings payload is required";
    if (!allowedThemes.includes(body.theme)) return "Theme must be dark, light, or system";
    if (!validateTimezone(body.timezone)) return "Timezone is invalid";
    const booleans = ["email_notifications", "push_notifications", "attendance_reminders", "leave_updates", "security_alerts", "auto_checkout_enabled", "location_tracking_enabled", "face_verification_enabled"];
    if (booleans.some((field) => !isBoolean(body[field]))) return "Notification and attendance preferences must be boolean";
    if (typeof body.reminder_time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminder_time)) return "Reminder time is invalid";
    return null;
};

const updateUserSettings = async (req, res) => {
    const errorMessage = validateUserSettings(req.body);
    if (errorMessage) return res.status(400).json({ success: false, message: errorMessage });
    const fields = ["theme", "timezone", "email_notifications", "push_notifications", "attendance_reminders", "leave_updates", "security_alerts", "reminder_time", "auto_checkout_enabled", "location_tracking_enabled", "face_verification_enabled"];
    const values = fields.map((field) => field === "timezone" || field === "theme" || field === "reminder_time" ? req.body[field] : booleanValue(req.body[field]));
    try {
        await db.promise().query(
            `INSERT INTO user_settings (user_id, ${fields.join(", ")}) VALUES (?, ${fields.map(() => "?").join(", ")})
             ON DUPLICATE KEY UPDATE ${fields.map((field) => `${field} = VALUES(${field})`).join(", ")}`,
            [req.user.id, ...values]
        );
        return res.json({ success: true, message: "Personal settings saved" });
    } catch (error) {
        console.error("Failed to update user settings", error);
        return res.status(500).json({ success: false, message: "Failed to save personal settings" });
    }
};

const updateOrganizationSettings = async (req, res) => {
    const { organization_name, address, timezone, working_days, face_recognition_enabled, face_match_threshold, leave_policy, system_preferences } = req.body || {};
    if (typeof organization_name !== "string" || !organization_name.trim() || organization_name.trim().length > 150) return res.status(400).json({ success: false, message: "Organization name is invalid" });
    if (!validateTimezone(timezone)) return res.status(400).json({ success: false, message: "Organization timezone is invalid" });
    if (typeof address !== "string" || address.length > 255) return res.status(400).json({ success: false, message: "Address is invalid" });
    if (!Array.isArray(working_days) || !working_days.length || working_days.some((day) => !["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(day))) return res.status(400).json({ success: false, message: "Working days are invalid" });
    if (!isBoolean(face_recognition_enabled) || !Number.isFinite(Number(face_match_threshold)) || Number(face_match_threshold) < 0.4 || Number(face_match_threshold) > 0.95) return res.status(400).json({ success: false, message: "Face recognition settings are invalid" });
    const policyFields = ["annualLeave", "sickLeave", "carryForward"];
    if (!leave_policy || typeof leave_policy !== "object"
        || policyFields.some((field) => !Number.isSafeInteger(Number(leave_policy[field])) || Number(leave_policy[field]) < 0 || Number(leave_policy[field]) > 365)
        || !system_preferences || typeof system_preferences !== "object"
        || ["enforceFace", "requireLocation", "emailReports"].some((field) => typeof system_preferences[field] !== "boolean")) {
        return res.status(400).json({ success: false, message: "Leave and system preferences are invalid" });
    }
    try {
        await db.promise().query(
            `UPDATE organization_settings SET organization_name = ?, address = ?, timezone = ?, working_days = ?,
             face_recognition_enabled = ?, face_match_threshold = ?, leave_policy = ?, system_preferences = ? WHERE id = 1`,
            [organization_name.trim(), address.trim() || null, timezone, working_days.join(","), booleanValue(face_recognition_enabled), Number(face_match_threshold), JSON.stringify(leave_policy), JSON.stringify(system_preferences)]
        );
        return res.json({ success: true, message: "Organization settings saved" });
    } catch (error) {
        console.error("Failed to update organization settings", error);
        return res.status(500).json({ success: false, message: "Failed to save organization settings" });
    }
};

const changePassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length > 128 || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(newPassword)) {
        return res.status(400).json({ success: false, message: "New password must be 8-128 characters with upper, lower, number, and symbol" });
    }
    try {
        const [rows] = await db.promise().query("SELECT password FROM users WHERE id = ? AND status = 'active' LIMIT 1", [req.user.id]);
        if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password))) return res.status(400).json({ success: false, message: "Current password is incorrect" });
        const password = await bcrypt.hash(newPassword, 10);
        await db.promise().query("UPDATE users SET password = ?, token_version = token_version + 1 WHERE id = ?", [password, req.user.id]);
        await db.promise().query("UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = ?", [req.user.id]);
        return res.json({ success: true, message: "Password changed. Please sign in again." });
    } catch (error) {
        console.error("Failed to change password", error);
        return res.status(500).json({ success: false, message: "Failed to change password" });
    }
};

const getSessions = async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            "SELECT id, created_at, expires_at FROM refresh_tokens WHERE user_id = ? AND revoked = FALSE AND expires_at > NOW() ORDER BY created_at DESC",
            [req.user.id]
        );
        return res.json({ success: true, sessions: rows });
    } catch (error) {
        console.error("Failed to fetch sessions", error);
        return res.status(500).json({ success: false, message: "Failed to fetch active sessions" });
    }
};

const revokeSessions = async (req, res) => {
    try {
        await db.promise().query("UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = ?", [req.user.id]);
        return res.json({ success: true, message: "All other sessions have been signed out" });
    } catch (error) {
        console.error("Failed to revoke sessions", error);
        return res.status(500).json({ success: false, message: "Failed to sign out sessions" });
    }
};

exports.getAttendanceRules = async (req, res) => {
    try {
        const [rows] = await db.promise().query("SELECT * FROM attendance_rules ORDER BY id DESC LIMIT 1");
        res.json(rows[0] || {});
    } catch (error) {
        console.error("Failed to fetch attendance rules", error);
        res.status(500).json({ success: false, message: "Failed to fetch attendance rules" });
    }
};

exports.updateAttendanceRules = async (req, res) => {
    try {
        const {
            office_start_time,
            office_end_time,
            late_threshold_minutes,
            half_day_threshold_minutes,
            geofence_radius_meters,
            gps_accuracy_threshold_meters,
            outside_warning_minutes,
            outside_alert_minutes,
            outside_escalation_minutes,
            outside_approval_reasons,
            auto_checkout_enabled,
            auto_checkout_grace_minutes
        } = req.body;

        const timeIsValid = (value) => {
            if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return false;
            return true;
        };

        const integerIsValid = (value, minimum, maximum) => (
            value !== undefined && value !== null && value !== ""
            && Number.isSafeInteger(Number(value))
            && Number(value) >= minimum
            && Number(value) <= maximum
        );
        const fields = [
            ["Office start time", office_start_time, () => timeIsValid(office_start_time)],
            ["Office end time", office_end_time, () => timeIsValid(office_end_time)],
            ["Late threshold", late_threshold_minutes, () => integerIsValid(late_threshold_minutes, 0, 720)],
            ["Half-day threshold", half_day_threshold_minutes, () => integerIsValid(half_day_threshold_minutes, 1, 1440)],
            ["Geofence radius", geofence_radius_meters, () => integerIsValid(geofence_radius_meters, 1, 100000)],
            ["GPS accuracy threshold", gps_accuracy_threshold_meters, () => integerIsValid(gps_accuracy_threshold_meters, 1, 10000)],
            ["Outside warning threshold", outside_warning_minutes, () => integerIsValid(outside_warning_minutes, 0, 1440)],
            ["Outside alert threshold", outside_alert_minutes, () => integerIsValid(outside_alert_minutes, 0, 1440)],
            ["Outside escalation threshold", outside_escalation_minutes, () => integerIsValid(outside_escalation_minutes, 0, 1440)],
            ["Auto-checkout grace period", auto_checkout_grace_minutes, () => integerIsValid(auto_checkout_grace_minutes, 0, 1440)],
        ];
        const invalidField = fields.find(([, , isValid]) => !isValid());
        if (invalidField) {
            return res.status(400).json({ success: false, message: `${invalidField[0]} is invalid` });
        }
        if (typeof outside_approval_reasons !== "string" || outside_approval_reasons.length > 2000) {
            return res.status(400).json({ success: false, message: "Outside approval reasons must be text up to 2000 characters" });
        }
        if (![true, false, 0, 1, "0", "1"].includes(auto_checkout_enabled)) {
            return res.status(400).json({ success: false, message: "Auto-checkout setting is invalid" });
        }

        const values = [
            office_start_time,
            office_end_time,
            Number(late_threshold_minutes),
            Number(half_day_threshold_minutes),
            Number(geofence_radius_meters),
            Number(gps_accuracy_threshold_meters),
            Number(outside_warning_minutes),
            Number(outside_alert_minutes),
            Number(outside_escalation_minutes),
            outside_approval_reasons,
            Number(auto_checkout_enabled) ? 1 : 0,
            Number(auto_checkout_grace_minutes)
        ];
        const [updated] = await db.promise().query(
            `UPDATE attendance_rules SET
         office_start_time = ?, office_end_time = ?, late_threshold_minutes = ?, half_day_threshold_minutes = ?,
         geofence_radius_meters = ?, gps_accuracy_threshold_meters = ?, outside_warning_minutes = ?,
         outside_alert_minutes = ?, outside_escalation_minutes = ?, outside_approval_reasons = ?,
         auto_checkout_enabled = ?, auto_checkout_grace_minutes = ?
       ORDER BY id DESC LIMIT 1`,
            values
        );
        if (!updated.affectedRows) {
            await db.promise().query(
            `INSERT INTO attendance_rules (
         office_start_time, office_end_time, late_threshold_minutes, half_day_threshold_minutes,
         geofence_radius_meters, gps_accuracy_threshold_meters, outside_warning_minutes,
                 outside_alert_minutes, outside_escalation_minutes, outside_approval_reasons,
                 auto_checkout_enabled, auto_checkout_grace_minutes
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, values);
        }

        res.json({ success: true, message: "Attendance rules updated" });
    } catch (error) {
        console.error("Failed to update attendance rules", error);
        res.status(500).json({ success: false, message: "Failed to update attendance rules" });
    }
};

exports.getSettings = getSettings;
exports.updateUserSettings = updateUserSettings;
exports.updateOrganizationSettings = updateOrganizationSettings;
exports.changePassword = changePassword;
exports.getSessions = getSessions;
exports.revokeSessions = revokeSessions;

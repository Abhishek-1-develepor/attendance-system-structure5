const { OFFICE_RADIUS_METERS } = require("../config/environment");

const getAttendanceRules = async (db) => {
    try {
        const [rows] = await db.promise().query(
            "SELECT * FROM attendance_rules ORDER BY id DESC LIMIT 1"
        );

        return rows[0] || {
            office_start_time: "09:00:00",
            office_end_time: "18:00:00",
            late_threshold_minutes: 15,
            half_day_threshold_minutes: 240,
            geofence_radius_meters: OFFICE_RADIUS_METERS,
            gps_accuracy_threshold_meters: 100,
            outside_warning_minutes: 10,
            outside_alert_minutes: 30,
            outside_escalation_minutes: 60,
            outside_approval_reasons: "Client Visit,Client Meeting,Official Work,Field Work,Branch Visit,Business Travel",
            auto_checkout_enabled: 1,
            auto_checkout_grace_minutes: 0
        };
    } catch (error) {
        return {
            office_start_time: "09:00:00",
            office_end_time: "18:00:00",
            late_threshold_minutes: 15,
            half_day_threshold_minutes: 240,
            geofence_radius_meters: OFFICE_RADIUS_METERS,
            gps_accuracy_threshold_meters: 100,
            outside_warning_minutes: 10,
            outside_alert_minutes: 30,
            outside_escalation_minutes: 60,
            outside_approval_reasons: "Client Visit,Client Meeting,Official Work,Field Work,Branch Visit,Business Travel",
            auto_checkout_enabled: 1,
            auto_checkout_grace_minutes: 0
        };
    }
};

const calculateAttendanceStatus = (checkInTime, rules) => {
    const officeStart = new Date(`${checkInTime.toISOString().split("T")[0]}T${rules.office_start_time}`);
    const minutesLate = (checkInTime - officeStart) / 60000;

    if (minutesLate > rules.half_day_threshold_minutes) {
        return "Half Day";
    }

    if (minutesLate > 180) {
        return "Absent";
    }

    if (minutesLate > rules.late_threshold_minutes) {
        return "Late";
    }

    return "Present";
};

module.exports = {
    getAttendanceRules,
    calculateAttendanceStatus
};

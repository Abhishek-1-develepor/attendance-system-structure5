const db = require("../config/db");

exports.getAnalytics = async (req, res) => {
    try {
        const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.endDate || ""))
            ? String(req.query.endDate)
            : new Date().toISOString().slice(0, 10);
        const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.startDate || ""))
            ? String(req.query.startDate)
            : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        const [attendanceRows] = await db.promise().query(
            "SELECT status, COUNT(*) AS count FROM attendance WHERE attendance_date BETWEEN ? AND ? GROUP BY status",
            [startDate, endDate]
        );

        const [departmentRows] = await db.promise().query(
            `SELECT COALESCE(d.department_name, 'Unassigned') AS department_name,
              COUNT(a.id) AS attendance_count,
              SUM(a.status = 'Late') AS late_count,
              SUM(a.status = 'Absent') AS absent_count,
              ROUND(COALESCE(SUM(a.working_hours), 0), 2) AS total_working_hours,
              ROUND(COALESCE(SUM(GREATEST(a.working_hours - 8, 0)), 0), 2) AS overtime_hours
       FROM departments d
       LEFT JOIN users u ON u.department_id = d.id
       LEFT JOIN attendance a ON a.user_id = u.id AND a.attendance_date BETWEEN ? AND ?
       GROUP BY d.id, d.department_name
       UNION ALL
       SELECT 'Unassigned', COUNT(a.id), SUM(a.status = 'Late'), SUM(a.status = 'Absent'),
         ROUND(COALESCE(SUM(a.working_hours), 0), 2),
         ROUND(COALESCE(SUM(GREATEST(a.working_hours - 8, 0)), 0), 2)
       FROM users u LEFT JOIN attendance a ON a.user_id = u.id AND a.attendance_date BETWEEN ? AND ?
       WHERE u.department_id IS NULL`,
            [startDate, endDate, startDate, endDate]
        );

        const [monthlyRows] = await db.promise().query(
            `SELECT DATE_FORMAT(attendance_date, '%Y-%m') AS month, COUNT(*) AS count,
              SUM(status = 'Late') AS late_count, SUM(status = 'Absent') AS absent_count,
              ROUND(COALESCE(SUM(working_hours), 0), 2) AS working_hours,
              ROUND(COALESCE(SUM(GREATEST(working_hours - 8, 0)), 0), 2) AS overtime_hours
       FROM attendance
       WHERE attendance_date BETWEEN ? AND ?
       GROUP BY DATE_FORMAT(attendance_date, '%Y-%m')
       ORDER BY month ASC`,
            [startDate, endDate]
        );

        const [dailyRows] = await db.promise().query(
            `SELECT attendance_date AS date, COUNT(*) AS total,
              SUM(status = 'Present') AS present_count, SUM(status = 'Late') AS late_count,
              SUM(status = 'Absent') AS absent_count,
              ROUND(COALESCE(SUM(working_hours), 0), 2) AS working_hours,
              ROUND(COALESCE(SUM(GREATEST(working_hours - 8, 0)), 0), 2) AS overtime_hours
             FROM attendance WHERE attendance_date BETWEEN ? AND ?
             GROUP BY attendance_date ORDER BY attendance_date ASC`,
            [startDate, endDate]
        );

        const [weeklyRows] = await db.promise().query(
            `SELECT YEARWEEK(attendance_date, 1) AS week, MIN(attendance_date) AS week_start,
              COUNT(*) AS total, SUM(status = 'Late') AS late_count, SUM(status = 'Absent') AS absent_count,
              ROUND(COALESCE(SUM(working_hours), 0), 2) AS working_hours,
              ROUND(COALESCE(SUM(GREATEST(working_hours - 8, 0)), 0), 2) AS overtime_hours
             FROM attendance WHERE attendance_date BETWEEN ? AND ?
             GROUP BY YEARWEEK(attendance_date, 1) ORDER BY week ASC`,
            [startDate, endDate]
        );

        res.json({
            range: { startDate, endDate },
            statusBreakdown: attendanceRows,
            departmentPerformance: departmentRows,
            monthlyTrends: monthlyRows,
            dailyTrends: dailyRows,
            weeklyTrends: weeklyRows
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to load analytics", error: error.message });
    }
};

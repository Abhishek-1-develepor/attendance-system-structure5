const db = require("../config/db");
const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");
const { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = require("docx");
const { generateIndianHolidays } = require("../services/indianHolidayService");

const formatDate = (date) => typeof date === "string" ? date.slice(0, 10) : date.toISOString().slice(0, 10);

const getDateRange = (startDate, endDate, fallbackDate = formatDate(new Date())) => {
    const start = startDate || endDate || fallbackDate;
    const end = endDate || start;
    const dates = [];
    const cursor = new Date(`${start}T00:00:00Z`);
    const last = new Date(`${end}T00:00:00Z`);

    while (cursor <= last) {
        dates.push(formatDate(cursor));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return { start, end, dates };
};

const minutesBetween = (time, date, target) => {
    if (!time || !target) return 0;
    const actual = new Date(time);
    const expected = new Date(`${date}T${target}`);
    return Math.max(0, Math.round((actual - expected) / 60000));
};

const ensureHolidayActiveColumn = async () => {
    const [columns] = await db.promise().query("SHOW COLUMNS FROM holidays LIKE 'is_active'");
    if (!columns.length) {
        await db.promise().query("ALTER TABLE holidays ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1");
    }
};

const buildReportData = async (query = {}, options = {}) => {
    const { startDate, endDate, userId, departmentId, status, shiftId } = query;
    const range = getDateRange(startDate, endDate);
    const filters = [];
    const values = [];

    if (userId) {
        filters.push("u.id = ?");
        values.push(userId);
    }
    if (departmentId) {
        filters.push("u.department_id = ?");
        values.push(departmentId);
    }
    if (shiftId) {
        filters.push("u.shift_id = ?");
        values.push(shiftId);
    }

    const employeeWhere = filters.length ? `AND ${filters.join(" AND ")}` : "";
    const [employees] = await db.promise().query(
        `SELECT u.id, u.name, u.email, u.employee_id, u.department_id, u.shift_id,
                d.department_name, s.shift_name, s.start_time AS shift_start, s.end_time AS shift_end
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN shifts s ON s.id = u.shift_id
         WHERE u.role = 'employee' AND u.status = 'active' ${employeeWhere}
         ORDER BY u.name`,
        values
    );

    const [attendance] = await db.promise().query(
        `SELECT a.*, DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date, u.name, u.email, u.employee_id, u.department_id, u.shift_id,
                d.department_name, s.shift_name, s.start_time AS shift_start, s.end_time AS shift_end
         FROM attendance a
         JOIN users u ON u.id = a.user_id
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN shifts s ON s.id = u.shift_id
         WHERE a.attendance_date BETWEEN ? AND ?${options.authenticatedUserId ? " AND a.user_id = ?" : ""}`,
        options.authenticatedUserId ? [range.start, range.end, options.authenticatedUserId] : [range.start, range.end]
    );
    const [outsideActivities] = await db.promise().query(
        `SELECT oa.*, u.name, d.department_name
         FROM outside_office_activities oa
         JOIN users u ON u.id = oa.user_id
         LEFT JOIN departments d ON d.id = u.department_id
         WHERE DATE(oa.started_at) BETWEEN ? AND ? ${employeeWhere}
         ORDER BY oa.started_at`,
        [range.start, range.end, ...values]
    );
    const [leaves] = await db.promise().query(
        `SELECT user_id, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date FROM leaves
         WHERE status = 'Approved' AND start_date <= ? AND end_date >= ?${options.authenticatedUserId ? " AND user_id = ?" : ""}`,
        options.authenticatedUserId ? [range.end, range.start, options.authenticatedUserId] : [range.end, range.start]
    );
    await ensureHolidayActiveColumn();
    const years = new Set(range.dates.map((date) => Number(date.slice(0, 4))));
    await Promise.all([...years].map((year) => generateIndianHolidays(db, year)));
    const [holidays] = await db.promise().query(
        "SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date, holiday_type FROM holidays WHERE COALESCE(is_active, 1) = 1 AND holiday_date BETWEEN ? AND ?",
        [range.start, range.end]
    );
    const [rulesRows] = await db.promise().query("SELECT * FROM attendance_rules ORDER BY id DESC LIMIT 1");
    const rules = rulesRows[0] || { office_start_time: "09:00:00", office_end_time: "18:00:00" };
    const attendanceMap = new Map(attendance.map((row) => [`${row.user_id}:${formatDate(new Date(row.attendance_date))}`, row]));
    const outsideMap = new Map();
    outsideActivities.forEach((activity) => {
        const key = `${activity.user_id}:${formatDate(new Date(activity.started_at))}`;
        const list = outsideMap.get(key) || [];
        list.push(activity);
        outsideMap.set(key, list);
    });
    const holidayMap = new Map(holidays.map((holiday) => [formatDate(new Date(holiday.holiday_date)), holiday]));

    const rows = [];
    employees.forEach((employee) => {
        range.dates.forEach((date) => {
            const existing = attendanceMap.get(`${employee.id}:${date}`);
            const holiday = holidayMap.get(date);
            const leave = leaves.find((item) => item.user_id === employee.id && formatDate(new Date(item.start_date)) <= date && formatDate(new Date(item.end_date)) >= date);
            const isWeeklyOff = holiday?.holiday_type?.toLowerCase() === "weekly off";
            const row = existing ? { ...existing } : {
                id: `absent-${employee.id}-${date}`,
                user_id: employee.id,
                name: employee.name,
                email: employee.email,
                employee_id: employee.employee_id,
                department_id: employee.department_id,
                department_name: employee.department_name,
                shift_id: employee.shift_id,
                shift_name: employee.shift_name,
                shift_start: employee.shift_start,
                shift_end: employee.shift_end,
                attendance_date: date,
                check_in: null,
                check_out: null,
                working_hours: 0,
                status: leave ? "Leave" : holiday ? (isWeeklyOff ? "Weekly Off" : "Holiday") : "Absent"
            };
            if (leave) row.status = "Leave";
            else if (holiday) row.status = isWeeklyOff ? "Weekly Off" : "Holiday";
            const startTime = row.shift_start || rules.office_start_time;
            const endTime = row.shift_end || rules.office_end_time;
            row.attendance_date = date;
            row.outside_activities = outsideMap.get(`${row.user_id}:${date}`) || [];
            row.late_minutes = row.check_in ? minutesBetween(row.check_in, date, startTime) : 0;
            row.early_checkout_minutes = row.check_out ? Math.max(0, Math.round((new Date(`${date}T${endTime}`) - new Date(row.check_out)) / 60000)) : 0;
            row.overtime_minutes = row.check_out ? Math.max(0, Math.round((new Date(row.check_out) - new Date(`${date}T${endTime}`)) / 60000)) : 0;
            if (row.status === "Present" && row.late_minutes > (rules.late_threshold_minutes || 15)) row.status = "Late";
            rows.push(row);
        });
    });

    const filteredRows = rows.filter((row) => !status || row.status.toLowerCase() === status.toLowerCase());
    const employeeTotals = new Map();
    rows.forEach((row) => {
        if (["Holiday", "Weekly Off"].includes(row.status)) return;
        const totals = employeeTotals.get(row.user_id) || { working: 0, present: 0 };
        totals.working += 1;
        if (["Present", "Late", "Half Day"].includes(row.status)) totals.present += 1;
        employeeTotals.set(row.user_id, totals);
    });
    return filteredRows.map((row) => ({
        ...row,
        attendance_percentage: employeeTotals.get(row.user_id)?.working
            ? Number(((employeeTotals.get(row.user_id).present / employeeTotals.get(row.user_id).working) * 100).toFixed(2))
            : 0
    }));
};

const getSummary = (rows) => {
    const today = formatDate(new Date());
    const workingRows = rows.filter((row) => !["Holiday", "Weekly Off"].includes(row.status));
    const presentRows = workingRows.filter((row) => ["Present", "Late", "Half Day"].includes(row.status));
    const employeeIds = new Set(rows.map((row) => row.user_id));
    const presentToday = rows.filter((row) => row.attendance_date === today && ["Present", "Late", "Half Day"].includes(row.status)).length;
    const absentToday = rows.filter((row) => row.attendance_date === today && row.status === "Absent").length;
    const leaveToday = rows.filter((row) => row.attendance_date === today && row.status === "Leave").length;
    const lateToday = rows.filter((row) => row.attendance_date === today && row.status === "Late").length;
    const departmentSummary = [...new Map(
        rows.reduce((map, row) => {
            const departmentName = row.department_name || "Unassigned";
            const entry = map.get(departmentName) || {
                departmentName,
                totalEmployees: new Set(),
                present: 0,
                late: 0,
                absent: 0,
                leave: 0,
                holiday: 0,
                halfDay: 0,
                totalRecords: 0,
            };
            entry.totalEmployees.add(row.user_id);
            entry.totalRecords += 1;
            if (["Present", "Late", "Half Day"].includes(row.status)) entry.present += 1;
            if (row.status === "Late") entry.late += 1;
            if (row.status === "Absent") entry.absent += 1;
            if (row.status === "Leave") entry.leave += 1;
            if (row.status === "Holiday") entry.holiday += 1;
            if (row.status === "Half Day") entry.halfDay += 1;
            map.set(departmentName, entry);
            return map;
        }, new Map())
    ).values()].map((entry) => ({
        departmentName: entry.departmentName,
        totalEmployees: entry.totalEmployees.size,
        present: entry.present,
        late: entry.late,
        absent: entry.absent,
        leave: entry.leave,
        holiday: entry.holiday,
        halfDay: entry.halfDay,
        totalRecords: entry.totalRecords,
    })).sort((a, b) => a.departmentName.localeCompare(b.departmentName));

    const overallSummary = {
        totalEmployees: employeeIds.size,
        presentToday,
        absentToday,
        onLeaveToday: leaveToday,
        lateToday,
        averageAttendancePercentage: workingRows.length ? Number(((presentRows.length / workingRows.length) * 100).toFixed(2)) : 0,
        totalWorkingDays: new Set(workingRows.map((row) => `${row.user_id}:${row.attendance_date}`)).size,
        presentDays: presentRows.length,
        absentDays: workingRows.filter((row) => row.status === "Absent").length,
        leaveDays: rows.filter((row) => row.status === "Leave").length,
    };

    return {
        ...overallSummary,
        overallSummary,
        departmentSummary,
    };
};

const reportRows = async (req) => buildReportData(req.query);

exports.getAttendanceReport = async (req, res) => {
    try {
        res.json(await reportRows(req));
    } catch (error) {
        console.error("Failed to generate attendance report", error);
        res.status(500).json({ success: false, message: "Failed to generate attendance report" });
    }
};

exports.getAttendanceSummary = async (req, res) => {
    try {
        res.json(getSummary(await reportRows(req)));
    } catch (error) {
        console.error("Failed to generate attendance summary", error);
        res.status(500).json({ success: false, message: "Failed to generate attendance summary" });
    }
};

exports.getMyAttendanceReport = async (req, res) => {
    if (req.user?.role !== "employee") {
        return res.status(403).json({ success: false, message: "Employee access required" });
    }

    const { startDate, endDate } = req.query;
    const validDate = (value) => {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const parsed = new Date(`${value}T00:00:00Z`);
        return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if ((startDate && !validDate(startDate)) || (endDate && !validDate(endDate))) {
        return res.status(400).json({ success: false, message: "Dates must use YYYY-MM-DD format" });
    }
    if (startDate && endDate && startDate > endDate) {
        return res.status(400).json({ success: false, message: "Start date must be on or before end date" });
    }

    try {
        const records = await buildReportData(
            { startDate, endDate, userId: req.user.id },
            { authenticatedUserId: req.user.id }
        );
        const workingRecords = records.filter((row) => !["Holiday", "Weekly Off"].includes(row.status));
        const presentDays = records.filter((row) => ["Present", "Late", "Half Day"].includes(row.status)).length;
        const absentDays = records.filter((row) => row.status === "Absent").length;
        const leaveDays = records.filter((row) => row.status === "Leave").length;
        const lateDays = records.filter((row) => row.status === "Late").length;
        const halfDays = records.filter((row) => row.status === "Half Day").length;
        const holidayDays = records.filter((row) => row.status === "Holiday").length;
        const totalWorkingHours = records.reduce((total, row) => total + (Number(row.working_hours) || 0), 0);
        const recordedWorkDays = records.filter((row) => Number(row.working_hours) > 0).length;

        return res.json({
            records,
            summary: {
                totalWorkingDays: workingRecords.length,
                presentDays,
                absentDays,
                leaveDays,
                lateDays,
                halfDays,
                holidayDays,
                attendancePercentage: workingRecords.length
                    ? Number(((presentDays / workingRecords.length) * 100).toFixed(2))
                    : 0,
                totalWorkingHours: Number(totalWorkingHours.toFixed(2)),
                averageWorkingHours: recordedWorkDays
                    ? Number((totalWorkingHours / recordedWorkDays).toFixed(2))
                    : 0
            }
        });
    } catch (error) {
        console.error("Failed to generate employee attendance report", error);
        return res.status(500).json({ success: false, message: "Failed to generate attendance report" });
    }
};

const applySheetFormatting = (sheet) => {
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
    sheet.autoFilter = { from: "A1", to: `L1` };
};

exports.exportAttendanceExcel = async (req, res) => {
    try {
        const rows = await reportRows(req);
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Attendance");
        sheet.addRow(["Attendance Report"]);
        sheet.addRow([`Date range: ${req.query.startDate || "Today"} to ${req.query.endDate || req.query.startDate || "Today"}`]);
        sheet.addRow([]);
        sheet.addRow(["Employee Name", "Employee ID", "Department", "Date", "Check-In", "Check-Out", "Status", "Working Hours", "Late Minutes", "Early Checkout", "Overtime", "Attendance Percentage"]);
        rows.forEach((row) => sheet.addRow([row.name, row.employee_id || "", row.department_name || "", row.attendance_date, row.check_in || "", row.check_out || "", row.status, row.working_hours || 0, row.late_minutes, row.early_checkout_minutes, row.overtime_minutes, `${row.attendance_percentage}%`, row.outside_activities.map((activity) => activity.reason || "Reason pending").join("; "), row.outside_activities.map((activity) => activity.started_at).join("; "), row.outside_activities.map((activity) => activity.returned_at || "Ongoing").join("; "), row.outside_activities.map((activity) => activity.duration_minutes ?? "").join("; "), row.outside_activities.map((activity) => activity.approval_status).join("; ")]));
        sheet.mergeCells("A1:Q1");
        sheet.mergeCells("A2:Q2");
        sheet.getRow(4).font = { bold: true, color: { argb: "FFFFFFFF" } };
        sheet.getRow(4).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
        sheet.autoFilter = { from: "A4", to: `Q${Math.max(4, rows.length + 4)}` };
        [22, 16, 20, 14, 22, 22, 16, 16, 14, 16, 14, 22, 24, 22, 22, 14, 18].forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", "attachment; filename=attendance-report.xlsx");
        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error("Failed to export attendance Excel report", error);
        res.status(500).json({ success: false, message: "Failed to export Excel report" });
    }
};

exports.exportAttendancePdf = async (req, res) => {
    try {
        const rows = await reportRows(req);
        const doc = new PDFDocument({ layout: "landscape", margin: 30 });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "attachment; filename=attendance-report.pdf");
        doc.pipe(res);
        doc.fontSize(16).text("Attendance Report", { align: "center" });
        doc.fontSize(9).text(`Date range: ${req.query.startDate || "Today"} to ${req.query.endDate || req.query.startDate || "Today"}`, { align: "center" });
        doc.moveDown();
        rows.forEach((row) => doc.fontSize(8).text(`${row.name} | ${row.employee_id || "-"} | ${row.department_name || "-"} | ${row.attendance_date} | ${row.check_in || "-"} | ${row.check_out || "-"} | ${row.status} | ${row.working_hours || 0}h | Outside: ${row.outside_activities.map((activity) => `${activity.reason || "Pending"} ${activity.started_at}-${activity.returned_at || "Ongoing"} ${activity.duration_minutes ?? ""}m ${activity.approval_status}`).join("; ") || "-"}`));
        doc.end();
    } catch (error) {
        console.error("Failed to export attendance PDF report", error);
        res.status(500).json({ success: false, message: "Failed to export PDF report" });
    }
};

exports.exportAttendanceWord = async (req, res) => {
    try {
        const rows = await reportRows(req);
        const headers = ["Employee", "Employee ID", "Department", "Date", "Check-In", "Check-Out", "Status", "Working Hours", "Attendance Percentage", "Outside Reason", "Outside Start", "Return Time", "Outside Duration", "Approval Status"];
        const tableRows = [new TableRow({ children: headers.map((header) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: header, bold: true })] })] })) })];
        rows.forEach((row) => tableRows.push(new TableRow({ children: [row.name, row.employee_id || "", row.department_name || "", row.attendance_date, row.check_in || "", row.check_out || "", row.status, String(row.working_hours || 0), `${row.attendance_percentage}%`, row.outside_activities.map((activity) => activity.reason || "Reason pending").join("; "), row.outside_activities.map((activity) => activity.started_at).join("; "), row.outside_activities.map((activity) => activity.returned_at || "Ongoing").join("; "), row.outside_activities.map((activity) => activity.duration_minutes ?? "").join("; "), row.outside_activities.map((activity) => activity.approval_status).join("; ")].map((value) => new TableCell({ children: [new Paragraph(String(value))] })) })));
        const document = new Document({ sections: [{ children: [new Paragraph({ text: "Attendance Report", heading: "Title" }), new Paragraph(`Date range: ${req.query.startDate || "Today"} to ${req.query.endDate || req.query.startDate || "Today"}`), new Table({ rows: tableRows, width: { size: 100, type: WidthType.PERCENTAGE } })] }] });
        const buffer = await Packer.toBuffer(document);
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        res.setHeader("Content-Disposition", "attachment; filename=attendance-report.docx");
        res.send(buffer);
    } catch (error) {
        console.error("Failed to export attendance Word report", error);
        res.status(500).json({ success: false, message: "Failed to export Word report" });
    }
};
/* Legacy duplicate export implementation retained only as historical context.
exports.exportAttendanceExcel = async (req, res) => {
    try {
        const { startDate, endDate, userId, departmentId } = req.query;
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Attendance");
        sheet.columns = [
            { header: "Employee", key: "name", width: 20 },
            { header: "Email", key: "email", width: 25 },
            { header: "Department", key: "department_name", width: 20 },
            { header: "Date", key: "attendance_date", width: 15 },
            { header: "Check In", key: "check_in", width: 20 },
            { header: "Check Out", key: "check_out", width: 20 },
            { header: "Working Hours", key: "working_hours", width: 15 },
            { header: "Status", key: "status", width: 15 },
            { header: "Holiday Count", key: "holiday_count", width: 15 },
            { header: "Holiday Attendance", key: "holiday_attendance", width: 18 },
            { header: "Weekly Off Count", key: "weekly_off_count", width: 18 }
        ];

        let sql = `SELECT a.*, u.name, u.email, d.department_name,
               (SELECT COUNT(*) FROM holidays h WHERE h.holiday_date = a.attendance_date AND COALESCE(h.is_active, 1) = 1) AS holiday_count,
               CASE WHEN a.status = 'Holiday' THEN 1 ELSE 0 END AS holiday_attendance,
               (SELECT COUNT(*) FROM holidays h WHERE h.holiday_date = a.attendance_date AND h.holiday_type = 'Weekly Off' AND COALESCE(h.is_active, 1) = 1) AS weekly_off_count
               FROM attendance a
               JOIN users u ON u.id = a.user_id
               LEFT JOIN departments d ON d.id = u.department_id
               WHERE 1=1`;
        const values = [];

        if (startDate) {
            sql += " AND a.attendance_date >= ?";
            values.push(startDate);
        }

        if (endDate) {
            sql += " AND a.attendance_date <= ?";
            values.push(endDate);
        }

        if (userId) {
            sql += " AND a.user_id = ?";
            values.push(userId);
        }

        if (departmentId) {
            sql += " AND u.department_id = ?";
            values.push(departmentId);
        }

        const [rows] = await db.promise().query(sql, values);
        sheet.addRows(rows);

        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", "attachment; filename=attendance-report.xlsx");
        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error("Failed to export attendance Excel report", error);
        res.status(500).json({ success: false, message: "Failed to export Excel report" });
    }
};

exports.exportAttendancePdf = async (req, res) => {
    try {
        const { startDate, endDate, userId, departmentId } = req.query;
        const doc = new PDFDocument();
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "attachment; filename=attendance-report.pdf");
        doc.pipe(res);

        doc.fontSize(16).text("Attendance Report", { align: "center" });
        doc.moveDown();

        let sql = `SELECT a.*, u.name, u.email, d.department_name,
               (SELECT COUNT(*) FROM holidays h WHERE h.holiday_date = a.attendance_date AND COALESCE(h.is_active, 1) = 1) AS holiday_count,
               CASE WHEN a.status = 'Holiday' THEN 1 ELSE 0 END AS holiday_attendance,
               (SELECT COUNT(*) FROM holidays h WHERE h.holiday_date = a.attendance_date AND h.holiday_type = 'Weekly Off' AND COALESCE(h.is_active, 1) = 1) AS weekly_off_count
               FROM attendance a
               JOIN users u ON u.id = a.user_id
               LEFT JOIN departments d ON d.id = u.department_id
               WHERE 1=1`;
        const values = [];

        if (startDate) {
            sql += " AND a.attendance_date >= ?";
            values.push(startDate);
        }

        if (endDate) {
            sql += " AND a.attendance_date <= ?";
            values.push(endDate);
        }

        if (userId) {
            sql += " AND a.user_id = ?";
            values.push(userId);
        }

        if (departmentId) {
            sql += " AND u.department_id = ?";
            values.push(departmentId);
        }

        const [rows] = await db.promise().query(sql, values);

        rows.forEach((row) => {
            doc.fontSize(10).text(`${row.name} | ${row.attendance_date} | ${row.status} | ${row.working_hours || 0}`);
        });

        doc.end();
    } catch (error) {
        console.error("Failed to export attendance PDF report", error);
        res.status(500).json({ success: false, message: "Failed to export PDF report" });
    }
}; */

const db = require("../config/db");
const { generateIndianHolidays } = require("../services/indianHolidayService");

const ensureHolidayActiveColumn = async () => {
    const [columns] = await db.promise().query("SHOW COLUMNS FROM holidays LIKE 'is_active'");

    if (!columns.length) {
        await db.promise().query("ALTER TABLE holidays ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1");
    }
};

const isValidDate = (date) => {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const [year, month, day] = date.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};

const normalizeHolidayPayload = (payload = {}) => {
    const isActive = payload.is_active === undefined ? 1 : Number(payload.is_active) ? 1 : 0;

    return {
        title: payload.title,
        holiday_date: payload.holiday_date,
        holiday_type: payload.holiday_type || "Company",
        is_national: payload.is_national ? 1 : 0,
        is_company: payload.is_company ? 1 : 0,
        description: payload.description || "",
        is_active: isActive
    };
};

exports.listHolidays = async (req, res) => {
    try {
        await ensureHolidayActiveColumn();
        const requestedYear = req.query.year ? Number(req.query.year) : null;

        if (req.query.year && (!Number.isInteger(requestedYear) || requestedYear < 1900 || requestedYear > 2200)) {
            return res.status(400).json({ success: false, message: "Year must be an integer between 1900 and 2200" });
        }

        if (requestedYear) {
            await generateIndianHolidays(db, requestedYear);
        }

        const values = requestedYear ? [requestedYear] : [];
        const yearClause = requestedYear ? "WHERE YEAR(holiday_date) = ?" : "";
        const [rows] = await db.promise().query(
            `SELECT id, title, DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date, holiday_type, is_national, is_company, description, COALESCE(is_active, 1) AS is_active, created_at
             FROM holidays ${yearClause} ORDER BY holiday_date ASC, title ASC`,
            values
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch holidays", error: error.message });
    }
};

exports.createHoliday = async (req, res) => {
    try {
        await ensureHolidayActiveColumn();

        const payload = normalizeHolidayPayload(req.body);
        const { title, holiday_date, holiday_type, is_national, is_company, description, is_active } = payload;

        if (typeof title !== "string" || !title.trim() || !isValidDate(holiday_date)) {
            return res.status(400).json({ success: false, message: "Title and holiday date are required" });
        }

        const [result] = await db.promise().query(
            "INSERT INTO holidays (title, holiday_date, holiday_type, is_national, is_company, description, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [title.trim(), holiday_date, holiday_type || "Company", is_national ? 1 : 0, is_company ? 1 : 0, description || "", is_active]
        );

        res.status(201).json({ success: true, message: "Holiday created", holidayId: result.insertId });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "This holiday already exists on that date" });
        }
        res.status(500).json({ success: false, message: "Failed to create holiday", error: error.message });
    }
};

exports.updateHoliday = async (req, res) => {
    try {
        await ensureHolidayActiveColumn();

        const { id } = req.params;
        const payload = normalizeHolidayPayload(req.body);
        const { title, holiday_date, holiday_type, is_national, is_company, description, is_active } = payload;

        if (typeof title !== "string" || !title.trim() || !isValidDate(holiday_date)) {
            return res.status(400).json({ success: false, message: "A title and valid holiday date are required" });
        }

        const [existing] = await db.promise().query("SELECT id FROM holidays WHERE id = ?", [id]);
        if (!existing.length) return res.status(404).json({ success: false, message: "Holiday not found" });

        await db.promise().query(
            "UPDATE holidays SET title = ?, holiday_date = ?, holiday_type = ?, is_national = ?, is_company = ?, description = ?, is_active = ? WHERE id = ?",
            [title.trim(), holiday_date, holiday_type, is_national ? 1 : 0, is_company ? 1 : 0, description || "", is_active, id]
        );

        res.json({ success: true, message: "Holiday updated" });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "This holiday already exists on that date" });
        }
        res.status(500).json({ success: false, message: "Failed to update holiday", error: error.message });
    }
};

exports.deleteHoliday = async (req, res) => {
    try {
        const { id } = req.params;
        const [result] = await db.promise().query("DELETE FROM holidays WHERE id = ?", [id]);
        if (!result.affectedRows) return res.status(404).json({ success: false, message: "Holiday not found" });
        res.json({ success: true, message: "Holiday deleted" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to delete holiday", error: error.message });
    }
};

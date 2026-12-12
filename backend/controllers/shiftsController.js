const db = require("../config/db");

const isValidTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);

exports.listShifts = async (req, res) => {
    try {
        const [rows] = await db.promise().query("SELECT * FROM shifts ORDER BY shift_name ASC");
        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch shifts", error: error.message });
    }
};

exports.createShift = async (req, res) => {
    try {
        const { shift_name, start_time, end_time, description } = req.body;

        if (typeof shift_name !== "string" || !shift_name.trim() || !isValidTime(start_time) || !isValidTime(end_time)) {
            return res.status(400).json({ success: false, message: "Shift name, start time and end time are required" });
        }

        const [result] = await db.promise().query(
            "INSERT INTO shifts (shift_name, start_time, end_time, description) VALUES (?, ?, ?, ?)",
            [shift_name.trim(), start_time, end_time, description || ""]
        );

        res.status(201).json({ success: true, message: "Shift created", shiftId: result.insertId });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to create shift", error: error.message });
    }
};

exports.updateShift = async (req, res) => {
    try {
        const { id } = req.params;
        const { shift_name, start_time, end_time, description } = req.body;

        if (typeof shift_name !== "string" || !shift_name.trim() || !isValidTime(start_time) || !isValidTime(end_time)) {
            return res.status(400).json({ success: false, message: "Shift name and valid start and end times are required" });
        }

        const [result] = await db.promise().query(
            "UPDATE shifts SET shift_name = ?, start_time = ?, end_time = ?, description = ? WHERE id = ?",
            [shift_name.trim(), start_time, end_time, description || "", id]
        );

        if (!result.affectedRows) {
            const [rows] = await db.promise().query("SELECT id FROM shifts WHERE id = ?", [id]);
            if (!rows.length) return res.status(404).json({ success: false, message: "Shift not found" });
        }
        res.json({ success: true, message: "Shift updated" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to update shift", error: error.message });
    }
};

exports.deleteShift = async (req, res) => {
    try {
        const { id } = req.params;
        const [result] = await db.promise().query("DELETE FROM shifts WHERE id = ?", [id]);
        if (!result.affectedRows) return res.status(404).json({ success: false, message: "Shift not found" });
        res.json({ success: true, message: "Shift deleted" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to delete shift", error: error.message });
    }
};

exports.assignShift = async (req, res) => {
    try {
        const { userId } = req.body;
        const { id } = req.params;

        if (!Number.isInteger(Number(userId)) || Number(userId) <= 0 || !Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({ success: false, message: "Valid shift and user IDs are required" });
        }

        const [shiftRows] = await db.promise().query("SELECT id FROM shifts WHERE id = ?", [id]);
        if (!shiftRows.length) return res.status(404).json({ success: false, message: "Shift not found" });
        const [userRows] = await db.promise().query("SELECT id FROM users WHERE id = ?", [userId]);
        if (!userRows.length) return res.status(404).json({ success: false, message: "User not found" });

        await db.promise().query("UPDATE users SET shift_id = ? WHERE id = ?", [id, userId]);
        res.json({ success: true, message: "Shift assigned" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to assign shift", error: error.message });
    }
};

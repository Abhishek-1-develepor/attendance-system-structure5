const db = require("../config/db");

exports.createDepartment = async (req, res) => {
    try {
        const { department_name, description, department_head_id } = req.body;

        if (typeof department_name !== "string" || !department_name.trim()) {
            return res.status(400).json({ success: false, message: "Department name is required" });
        }
        if (department_head_id && (!Number.isInteger(Number(department_head_id)) || Number(department_head_id) <= 0)) {
            return res.status(400).json({ success: false, message: "A valid department head ID is required" });
        }
        if (department_head_id) {
            const [heads] = await db.promise().query("SELECT id FROM users WHERE id = ?", [department_head_id]);
            if (!heads.length) return res.status(400).json({ success: false, message: "Department head was not found" });
        }

        const [result] = await db.promise().query(
            "INSERT INTO departments (department_name, description, department_head_id) VALUES (?, ?, ?)",
            [department_name.trim(), description || "", department_head_id || null]
        );

        res.status(201).json({ success: true, message: "Department created", departmentId: result.insertId });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "A department with that name already exists" });
        }
        res.status(500).json({ success: false, message: "Failed to create department", error: error.message });
    }
};

exports.getDepartments = async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            `SELECT d.*, COUNT(u.id) AS employee_count, h.name AS department_head_name
             FROM departments d
             LEFT JOIN users u ON u.department_id = d.id
             LEFT JOIN users h ON h.id = d.department_head_id
             GROUP BY d.id
             ORDER BY d.department_name`
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch departments", error: error.message });
    }
};

exports.updateDepartment = async (req, res) => {
    try {
        const { id } = req.params;
        const { department_name, description, department_head_id } = req.body;

        if (typeof department_name !== "string" || !department_name.trim()) {
            return res.status(400).json({ success: false, message: "Department name is required" });
        }
        if (department_head_id && (!Number.isInteger(Number(department_head_id)) || Number(department_head_id) <= 0)) {
            return res.status(400).json({ success: false, message: "A valid department head ID is required" });
        }
        if (department_head_id) {
            const [heads] = await db.promise().query("SELECT id FROM users WHERE id = ?", [department_head_id]);
            if (!heads.length) return res.status(400).json({ success: false, message: "Department head was not found" });
        }

        const [departments] = await db.promise().query("SELECT id FROM departments WHERE id = ?", [id]);
        if (!departments.length) {
            return res.status(404).json({ success: false, message: "Department not found" });
        }

        await db.promise().query(
            "UPDATE departments SET department_name = ?, description = ?, department_head_id = ? WHERE id = ?",
            [department_name.trim(), description || "", department_head_id || null, id]
        );

        res.json({ success: true, message: "Department updated" });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "A department with that name already exists" });
        }
        res.status(500).json({ success: false, message: "Failed to update department", error: error.message });
    }
};

exports.deleteDepartment = async (req, res) => {
    try {
        const { id } = req.params;

        const [departments] = await db.promise().query("SELECT id FROM departments WHERE id = ?", [id]);
        if (!departments.length) {
            return res.status(404).json({ success: false, message: "Department not found" });
        }

        await db.promise().query("UPDATE users SET department_id = NULL WHERE department_id = ?", [id]);
        await db.promise().query("DELETE FROM departments WHERE id = ?", [id]);

        res.json({ success: true, message: "Department deleted" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to delete department", error: error.message });
    }
};

exports.assignEmployees = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { userIds } = req.body;

        if (!Array.isArray(userIds) || userIds.some((userId) => !Number.isInteger(Number(userId)) || Number(userId) <= 0)) {
            return res.status(400).json({ success: false, message: "userIds must be an array of valid user IDs" });
        }

        const departmentId = Number(id);
        if (!Number.isInteger(departmentId) || departmentId <= 0) {
            return res.status(400).json({ success: false, message: "A valid department ID is required" });
        }

        const uniqueUserIds = [...new Set(userIds.map(Number))];
        connection = await db.promise().getConnection();
        await connection.beginTransaction();

        const [departmentRows] = await connection.query("SELECT id FROM departments WHERE id = ?", [departmentId]);
        if (!departmentRows.length) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Department not found" });
        }

        if (uniqueUserIds.length) {
            const [users] = await connection.query("SELECT id FROM users WHERE id IN (?)", [uniqueUserIds]);
            if (users.length !== uniqueUserIds.length) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "One or more users were not found" });
            }
        }

        await connection.query("UPDATE users SET department_id = NULL WHERE department_id = ?", [departmentId]);
        if (uniqueUserIds.length) {
            await connection.query("UPDATE users SET department_id = ? WHERE id IN (?)", [departmentId, uniqueUserIds]);
        }
        await connection.commit();
        res.json({ success: true, message: "Employees assigned to department" });
    } catch (error) {
        if (connection) await connection.rollback();
        res.status(500).json({ success: false, message: "Failed to assign employees", error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

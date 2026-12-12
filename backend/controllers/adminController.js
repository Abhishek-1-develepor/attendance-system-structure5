const db = require("../config/db");
const bcrypt = require("bcryptjs");

const DEFAULT_ADMIN_EMAIL = process.env.DEFAULT_ADMIN_EMAIL?.trim().toLowerCase();
const isProtectedSuperAdmin = (user) => Boolean(user && user.email === DEFAULT_ADMIN_EMAIL && user.role === "admin");
const normalizeRole = (role) => (role === "admin" || role === "employee" ? role : null);
const isStrongPassword = (password) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(password);
const writeAuditLog = (req, action, entityType, entityId, details = {}) => db.promise().query(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.user.id, action, entityType, entityId, JSON.stringify(details), req.ip || null]
);
const isValidOptionalId = (value) => value === undefined || value === null || value === "" || (/^\d+$/.test(String(value)) && Number(value) > 0);
const isValidDate = (value) => {
    if (value === undefined || value === null || value === "") return true;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};

const referenceExists = async (table, id) => {
    if (id === undefined || id === null || id === "") return true;
    const [rows] = await db.promise().query(`SELECT id FROM ${table} WHERE id = ?`, [id]);
    return rows.length > 0;
};

const updateUserAndRevokeTokens = async (userId, updateQuery, updateValues, req, action) => {
    const connection = await db.promise().getConnection();
    try {
        await connection.beginTransaction();
        await connection.query(updateQuery, updateValues);
        await connection.query("UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = ?", [userId]);
        await connection.query(
            `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
             VALUES (?, ?, 'user', ?, ?, ?)`,
            [
                req.user.id,
                action,
                userId,
                JSON.stringify({ actorRole: req.user.role }),
                req.ip || null
            ]
        );
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const baseUserQuery = `
  SELECT u.id, u.name, u.email, u.role, u.status, u.department_id, u.shift_id,
    u.employee_id, u.designation, u.joining_date, u.emergency_contact,
    u.manager_id, u.profile_photo, u.created_at,
    d.department_name, s.shift_name, m.name AS manager_name
  FROM users u
  LEFT JOIN departments d ON d.id = u.department_id
  LEFT JOIN shifts s ON s.id = u.shift_id
  LEFT JOIN users m ON m.id = u.manager_id
`;

exports.getEmployees = async (req, res) => {
    try {
        const search = req.query.search || "";
        const [rows] = await db.promise().query(
            `${baseUserQuery}
       WHERE u.name LIKE ? OR u.email LIKE ? OR u.employee_id LIKE ?
       ORDER BY u.created_at DESC`,
            [`%${search}%`, `%${search}%`, `%${search}%`]
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch employees", error: error.message });
    }
};

exports.getUsers = async (req, res) => {
    try {
        const search = req.query.search || "";
        const [rows] = await db.promise().query(
            `${baseUserQuery}
       WHERE u.name LIKE ? OR u.email LIKE ? OR u.employee_id LIKE ?
       ORDER BY u.created_at DESC`,
            [`%${search}%`, `%${search}%`, `%${search}%`]
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch users", error: error.message });
    }
};

exports.getAuditLogs = async (req, res) => {
    try {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const pageSize = Math.min(200, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 50));
        const offset = (page - 1) * pageSize;
        const action = String(req.query.action || "").trim();
        const values = [];
        const filters = ["1 = 1"];
        if (action) {
            filters.push("al.action = ?");
            values.push(action);
        }
        const [rows] = await db.promise().query(
            `SELECT al.id, al.user_id, al.action, al.entity_type, al.entity_id,
                    al.details, al.ip_address, al.created_at, u.name AS actor_name,
                    u.email AS actor_email
             FROM audit_logs al LEFT JOIN users u ON u.id = al.user_id
             WHERE ${filters.join(" AND ")}
             ORDER BY al.created_at DESC, al.id DESC LIMIT ? OFFSET ?`,
            [...values, pageSize, offset]
        );
        const [countRows] = await db.promise().query(
            `SELECT COUNT(*) AS total FROM audit_logs al WHERE ${filters.join(" AND ")}`,
            values
        );
        res.json({ success: true, logs: rows, page, pageSize, total: Number(countRows[0]?.total || 0) });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch audit logs", error: error.message });
    }
};

exports.getEmployeeById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.promise().query(`${baseUserQuery} WHERE u.id = ?`, [id]);

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "Employee not found" });
        }

        res.json(rows[0]);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch employee", error: error.message });
    }
};

exports.getUserById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.promise().query(`${baseUserQuery} WHERE u.id = ?`, [id]);

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        res.json(rows[0]);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch user", error: error.message });
    }
};

exports.createEmployee = async (req, res) => {
    try {
        const { name, email, password, role, department_id, shift_id, employee_id, designation, joining_date, emergency_contact, manager_id, profile_photo, status } = req.body;

        if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
            return res.status(400).json({ success: false, message: "Name, email and password are required" });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({ success: false, message: "A valid email address is required" });
        }

        const [existing] = await db.promise().query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
        if (existing.length) {
            return res.status(409).json({ success: false, message: "Email already exists" });
        }

        if (!isStrongPassword(password)) {
            return res.status(400).json({ success: false, message: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character" });
        }

        const normalizedRole = role === undefined ? "employee" : normalizeRole(role);
        if (!normalizedRole) {
            return res.status(400).json({ success: false, message: "Role must be admin or employee" });
        }

        const normalizedStatus = status === undefined ? "active" : status;
        if (!["active", "inactive"].includes(normalizedStatus)) {
            return res.status(400).json({ success: false, message: "Status must be active or inactive" });
        }
        if (![department_id, shift_id, manager_id].every(isValidOptionalId) || !isValidDate(joining_date)) {
            return res.status(400).json({ success: false, message: "Department, shift, manager, or joining date is invalid" });
        }
        if (!(await referenceExists("departments", department_id)) || !(await referenceExists("shifts", shift_id)) || !(await referenceExists("users", manager_id))) {
            return res.status(400).json({ success: false, message: "Department, shift, or manager was not found" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const [result] = await db.promise().query(
            `INSERT INTO users (name, email, password, role, status, department_id, shift_id, employee_id, designation, joining_date, emergency_contact, manager_id, profile_photo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [name.trim(), normalizedEmail, hashedPassword, normalizedRole, normalizedStatus, department_id || null, shift_id || null, employee_id || null, designation || null, joining_date || null, emergency_contact || null, manager_id || null, profile_photo || null]
        );

        await writeAuditLog(req, "ADMIN_USER_CREATED", "user", result.insertId, { role: normalizedRole, status: normalizedStatus });
        res.status(201).json({ success: true, message: "User created", userId: result.insertId });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "Email already exists" });
        }
        res.status(500).json({ success: false, message: "Failed to create user", error: error.message });
    }
};

exports.updateEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, department_id, status, shift_id, employee_id, designation, joining_date, emergency_contact, manager_id, profile_photo, name, email, password } = req.body;

        const [targetRows] = await db.promise().query("SELECT * FROM users WHERE id = ?", [id]);
        if (!targetRows.length) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const targetUser = targetRows[0];
        if (isProtectedSuperAdmin(targetUser) && (role !== undefined || status !== undefined || password !== undefined)) {
            return res.status(403).json({ success: false, message: "The default super admin account cannot be modified." });
        }

        if (role !== undefined && !normalizeRole(role)) {
            return res.status(400).json({ success: false, message: "Role must be admin or employee" });
        }

        if (status !== undefined && !["active", "inactive"].includes(status)) {
            return res.status(400).json({ success: false, message: "Status must be active or inactive" });
        }
        if (![department_id, shift_id, manager_id].every(isValidOptionalId) || !isValidDate(joining_date)) {
            return res.status(400).json({ success: false, message: "Department, shift, manager, or joining date is invalid" });
        }
        if (!(await referenceExists("departments", department_id)) || !(await referenceExists("shifts", shift_id)) || !(await referenceExists("users", manager_id))) {
            return res.status(400).json({ success: false, message: "Department, shift, or manager was not found" });
        }
        if (manager_id !== undefined && manager_id !== null && manager_id !== "" && Number(manager_id) === Number(id)) {
            return res.status(400).json({ success: false, message: "A user cannot be their own manager" });
        }

        const updates = [];
        const values = [];

        if (name !== undefined) {
            if (typeof name !== "string" || !name.trim()) {
                return res.status(400).json({ success: false, message: "Name cannot be empty" });
            }
            updates.push("name = ?");
            values.push(name.trim());
        }

        if (email !== undefined) {
            if (typeof email !== "string" || !email.trim()) {
                return res.status(400).json({ success: false, message: "Email cannot be empty" });
            }
            const normalizedEmail = String(email).trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
                return res.status(400).json({ success: false, message: "A valid email address is required" });
            }
            const [existing] = await db.promise().query("SELECT id FROM users WHERE email = ? AND id <> ?", [normalizedEmail, id]);
            if (existing.length) {
                return res.status(409).json({ success: false, message: "Email already exists" });
            }
            updates.push("email = ?");
            values.push(normalizedEmail);
        }

        if (password !== undefined) {
            if (!isStrongPassword(password)) {
                return res.status(400).json({ success: false, message: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character" });
            }
            updates.push("password = ?");
            values.push(await bcrypt.hash(password, 10));
        }

        if (role !== undefined) {
            updates.push("role = ?");
            values.push(role);
        }

        if (department_id !== undefined) {
            updates.push("department_id = ?");
            values.push(department_id || null);
        }

        if (status !== undefined) {
            updates.push("status = ?");
            values.push(status);
        }

        if (shift_id !== undefined) {
            updates.push("shift_id = ?");
            values.push(shift_id || null);
        }

        if (employee_id !== undefined) {
            updates.push("employee_id = ?");
            values.push(employee_id || null);
        }

        if (designation !== undefined) {
            updates.push("designation = ?");
            values.push(designation || null);
        }

        if (joining_date !== undefined) {
            updates.push("joining_date = ?");
            values.push(joining_date || null);
        }

        if (emergency_contact !== undefined) {
            updates.push("emergency_contact = ?");
            values.push(emergency_contact || null);
        }

        if (manager_id !== undefined) {
            updates.push("manager_id = ?");
            values.push(manager_id || null);
        }

        if (profile_photo !== undefined) {
            updates.push("profile_photo = ?");
            values.push(profile_photo || null);
        }

        if (!updates.length) {
            return res.status(400).json({ success: false, message: "No updates supplied" });
        }

        values.push(id);
        if (password !== undefined) {
            updates.push("token_version = token_version + 1");
            await updateUserAndRevokeTokens(
                id,
                `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
                values,
                req,
                "ADMIN_PASSWORD_CHANGED"
            );
        } else {
            await db.promise().query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, values);
            await writeAuditLog(req, "ADMIN_USER_UPDATED", "user", id, { fields: updates.map((field) => field.split(" = ")[0]) });
        }

        res.json({ success: true, message: "User updated" });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "Email already exists" });
        }
        res.status(500).json({ success: false, message: "Failed to update user", error: error.message });
    }
};

exports.updateUserRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;
        const normalizedRole = normalizeRole(role);

        if (!normalizedRole) {
            return res.status(400).json({ success: false, message: "A valid role is required" });
        }

        const [targetRows] = await db.promise().query("SELECT * FROM users WHERE id = ?", [id]);
        if (!targetRows.length) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const targetUser = targetRows[0];
        if (isProtectedSuperAdmin(targetUser)) {
            return res.status(403).json({ success: false, message: "The default super admin account cannot be demoted." });
        }

        await db.promise().query("UPDATE users SET role = ? WHERE id = ?", [normalizedRole, id]);
        await writeAuditLog(req, "ADMIN_ROLE_CHANGED", "user", id, { role: normalizedRole });
        res.json({ success: true, message: `User role updated to ${normalizedRole}` });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to update user role", error: error.message });
    }
};

exports.updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!status || !["active", "inactive"].includes(status)) {
            return res.status(400).json({ success: false, message: "Status must be active or inactive" });
        }

        const [targetRows] = await db.promise().query("SELECT * FROM users WHERE id = ?", [id]);
        if (!targetRows.length) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const targetUser = targetRows[0];
        if (isProtectedSuperAdmin(targetUser)) {
            return res.status(403).json({ success: false, message: "The default super admin account cannot be deactivated." });
        }

        await db.promise().query("UPDATE users SET status = ? WHERE id = ?", [status, id]);
        await writeAuditLog(req, "ADMIN_STATUS_CHANGED", "user", id, { status });
        res.json({ success: true, message: `User account ${status}` });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to update user status", error: error.message });
    }
};

exports.resetUserPassword = async (req, res) => {
    try {
        const { id } = req.params;
        const { password } = req.body;

        if (!password) {
            return res.status(400).json({ success: false, message: "A new password is required" });
        }

        if (!isStrongPassword(password)) {
            return res.status(400).json({ success: false, message: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character" });
        }

        const [targetRows] = await db.promise().query("SELECT * FROM users WHERE id = ?", [id]);
        if (!targetRows.length) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const targetUser = targetRows[0];
        if (isProtectedSuperAdmin(targetUser)) {
            return res.status(403).json({ success: false, message: "The default super admin password cannot be reset from this panel." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await updateUserAndRevokeTokens(
            id,
            "UPDATE users SET password = ?, token_version = token_version + 1 WHERE id = ?",
            [hashedPassword, id],
            req,
            "ADMIN_PASSWORD_RESET"
        );
        res.json({ success: true, message: "Password reset successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to reset password", error: error.message });
    }
};

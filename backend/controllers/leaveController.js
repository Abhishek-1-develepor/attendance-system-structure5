const db = require("../config/db");

exports.applyLeave = async (req, res) => {
    try {
        const userId = req.user.id;
        const { leave_type, start_date, end_date, reason } = req.body;

        const leaveType = String(leave_type || "").trim();
        const leaveReason = String(reason || "").trim();
        const validDate = (value) => {
            if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
            const date = new Date(`${value}T00:00:00.000Z`);
            return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
        };

        if (!leaveType || leaveType.length > 50 || !leaveReason || !validDate(start_date) || !validDate(end_date)) {
            return res.status(400).json({ success: false, message: "All leave fields are required" });
        }

        const daysCount = Math.round((new Date(`${end_date}T00:00:00.000Z`) - new Date(`${start_date}T00:00:00.000Z`)) / 86400000) + 1;
        if (daysCount < 1) {
            return res.status(400).json({ success: false, message: "End date cannot be before start date" });
        }

        const [result] = await db.promise().query(
            `INSERT INTO leaves (user_id, leave_type, start_date, end_date, days_count, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
            [userId, leaveType, start_date, end_date, daysCount, leaveReason]
        );

        const leaveId = result.insertId;

        // Create notifications for all admins and emit socket event to admin room
        const [admins] = await db.promise().query(`SELECT id, name FROM users WHERE role = 'admin' AND status = 'active'`);

        if (admins.length > 0) {
            const insertPromises = admins.map((admin) => {
                return db.promise().query(
                    `INSERT INTO notifications (user_id, title, message, notification_type, related_id, is_read, role, created_at)
                     VALUES (?, ?, ?, ?, ?, 0, ?, NOW())`,
                    [admin.id, 'New Leave Request', `A new leave request (#${leaveId}) requires your approval`, 'leave_request', leaveId, 'admin']
                );
            });

            await Promise.all(insertPromises);
        }

        const io = req.app.get("io");
        if (io) {
            // emit to role_admin room so only admins connected receive it
            io.to('role_admin').emit("admin-notification", { title: "New Leave Request", message: "A new leave request is waiting for approval", leaveId, userId });
            io.to('role_admin').emit("leave-update", { type: "NEW_LEAVE", leaveId, userId });
        }

        res.status(201).json({ success: true, message: "Leave request submitted", leaveId });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to submit leave request", error: error.message });
    }
};

exports.getMyLeaves = async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            `SELECT l.*, u.name AS employee_name, d.department_name
       FROM leaves l
       JOIN users u ON u.id = l.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE l.user_id = ?
       ORDER BY l.created_at DESC`,
            [req.user.id]
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch leave history", error: error.message });
    }
};

exports.getAllLeaves = async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            `SELECT l.*, u.name AS employee_name, d.department_name
       FROM leaves l
       JOIN users u ON u.id = l.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       ORDER BY l.created_at DESC`
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch leaves", error: error.message });
    }
};

// Get leave by id with authorization: employee (owner) or admin
exports.getLeaveById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.promise().query(
            `SELECT l.*, u.name AS employee_name, d.department_name
             FROM leaves l
             JOIN users u ON u.id = l.user_id
             LEFT JOIN departments d ON d.id = u.department_id
             WHERE l.id = ?
             LIMIT 1`,
            [id]
        );

        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Leave not found' });
        }

        const leave = rows[0];

        // Authorization: allow if admin or owner
        if (req.user.role !== 'admin' && String(req.user.id) !== String(leave.user_id)) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        res.json(leave);
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to fetch leave', error: error.message });
    }
};

const updateLeaveStatus = async (req, res, requestedStatus = req.body.status) => {
    try {
        const { id } = req.params;
        const leaveId = Number(id);
        const { status } = { status: requestedStatus };
        const rejectionReason = String(req.body.rejection_reason || req.body.reason || "").trim();

        if (!Number.isInteger(leaveId) || leaveId <= 0 || !["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid leave status" });
        }
        if (status === "Rejected" && !rejectionReason) {
            return res.status(400).json({ success: false, message: "Rejection reason is required" });
        }

        const [result] = await db.promise().query(
            `UPDATE leaves SET status = ?, approved_by = ?, approved_at = NOW(), rejection_reason = ?
             WHERE id = ? AND status = 'Pending'`,
            [status, req.user.id, status === "Rejected" ? rejectionReason : null, leaveId]
        );
        if (!result.affectedRows) {
            const [existing] = await db.promise().query("SELECT status FROM leaves WHERE id = ? LIMIT 1", [leaveId]);
            if (!existing.length) return res.status(404).json({ success: false, message: "Leave request not found" });
            return res.status(409).json({ success: false, message: "Leave request has already been reviewed" });
        }

        const [leaves] = await db.promise().query(`SELECT * FROM leaves WHERE id = ? LIMIT 1`, [leaveId]);
        const leave = leaves[0];

        if (leave) {
            const adminUser = req.user;
            const title = status === 'Approved' ? 'Leave Approved' : 'Leave Rejected';
            const message = status === 'Approved'
                ? `Your leave request (#${leaveId}) has been approved by ${adminUser.name || 'Admin'}`
                : `Your leave request (#${leaveId}) has been rejected by ${adminUser.name || 'Admin'}: ${rejectionReason}`;

            await db.promise().query(
                `INSERT INTO notifications (user_id, title, message, notification_type, related_id, is_read, role, created_at)
                 VALUES (?, ?, ?, ?, ?, 0, ?, NOW())`,
                [leave.user_id, title, message, status === 'Approved' ? 'leave_approved' : 'leave_rejected', leaveId, 'employee']
            );

            const io = req.app.get("io");
            if (io) {
                io.to(`user_${leave.user_id}`).emit('notification', { title, message, leaveId: id, status });
                io.to('role_admin').emit('leave-update', { type: 'LEAVE_STATUS_CHANGED', leaveId, status });
            }
        }

        res.json({ success: true, message: `Leave ${status.toLowerCase()}` });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to update leave status", error: error.message });
    }
};

exports.updateLeaveStatus = (req, res) => updateLeaveStatus(req, res);

exports.rejectLeave = async (req, res) => {
    return updateLeaveStatus(req, res, "Rejected");
};

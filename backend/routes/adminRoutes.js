const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const {
    getEmployees,
    getEmployeeById,
    createEmployee,
    updateEmployee,
    getUsers,
    getUserById,
    updateUserRole,
    updateUserStatus,
    resetUserPassword,
    getAuditLogs,
} = require("../controllers/adminController");

router.get("/audit-logs", authMiddleware, adminMiddleware, getAuditLogs);
router.get("/employees", authMiddleware, adminMiddleware, getEmployees);
router.get("/employees/:id", authMiddleware, adminMiddleware, getEmployeeById);
router.post("/employees", authMiddleware, adminMiddleware, createEmployee);
router.put("/employees/:id", authMiddleware, adminMiddleware, updateEmployee);

router.get("/users", authMiddleware, adminMiddleware, getUsers);
router.get("/users/:id", authMiddleware, adminMiddleware, getUserById);
router.put("/users/:id/role", authMiddleware, adminMiddleware, updateUserRole);
router.put("/users/:id/status", authMiddleware, adminMiddleware, updateUserStatus);
router.post("/users/:id/reset-password", authMiddleware, adminMiddleware, resetUserPassword);

module.exports = router;

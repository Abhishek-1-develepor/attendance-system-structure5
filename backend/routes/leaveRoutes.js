const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const { applyLeave, getMyLeaves, getAllLeaves, updateLeaveStatus, rejectLeave, getLeaveById } = require("../controllers/leaveController");

router.post("/", authMiddleware, applyLeave);
router.get("/my", authMiddleware, getMyLeaves);
router.get("/all", authMiddleware, adminMiddleware, getAllLeaves);
// Get leave by id (employee or admin) - keep after other static routes
router.get("/:id", authMiddleware, getLeaveById);
router.put("/:id/status", authMiddleware, adminMiddleware, updateLeaveStatus);
router.put("/:id/reject", authMiddleware, adminMiddleware, rejectLeave);

module.exports = router;

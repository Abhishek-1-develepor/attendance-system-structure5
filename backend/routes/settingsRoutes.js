const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const {
    getAttendanceRules, updateAttendanceRules, getSettings, updateUserSettings,
    updateOrganizationSettings, changePassword, getSessions, revokeSessions
} = require("../controllers/settingsController");

router.get("/", authMiddleware, getSettings);
router.put("/user", authMiddleware, updateUserSettings);
router.post("/password", authMiddleware, changePassword);
router.get("/sessions", authMiddleware, getSessions);
router.delete("/sessions", authMiddleware, revokeSessions);
router.put("/organization", authMiddleware, adminMiddleware, updateOrganizationSettings);
router.get("/attendance-rules", authMiddleware, adminMiddleware, getAttendanceRules);
router.put("/attendance-rules", authMiddleware, adminMiddleware, updateAttendanceRules);

module.exports = router;

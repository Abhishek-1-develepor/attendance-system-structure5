const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const { getAttendanceReport, getAttendanceSummary, getMyAttendanceReport, exportAttendanceExcel, exportAttendancePdf, exportAttendanceWord } = require("../controllers/reportController");

router.get("/my", authMiddleware, getMyAttendanceReport);
router.get("/", authMiddleware, adminMiddleware, getAttendanceReport);
router.get("/summary", authMiddleware, adminMiddleware, getAttendanceSummary);
router.get("/export/excel", authMiddleware, adminMiddleware, exportAttendanceExcel);
router.get("/export/pdf", authMiddleware, adminMiddleware, exportAttendancePdf);
router.get("/export/word", authMiddleware, adminMiddleware, exportAttendanceWord);

module.exports = router;

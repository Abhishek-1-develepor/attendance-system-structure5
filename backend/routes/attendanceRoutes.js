const express = require("express");

const router = express.Router();

const authMiddleware =
  require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

const {
  checkIn,
  checkOut,
  getMyAttendance,
  getAllAttendance,
  trackLocation,
  getLiveTracking,
  getTrackingHistory,
  getOpenOutsideActivity,
  setOutsideActivityReason,
  getOutsideActivities,
  updateOutsideActivityStatus,
  createCorrectionRequest,
  getCorrectionRequests,
  reviewCorrectionRequest
} = require(
  "../controllers/attendanceController"
);

router.post(
  "/check-in",
  authMiddleware,
  checkIn
);

router.put(
  "/check-out",
  authMiddleware,
  checkOut
);

router.get(
  "/my",
  authMiddleware,
  getMyAttendance
);

router.get(
  "/all",
  authMiddleware,
  adminMiddleware,
  getAllAttendance
);

router.post(
  "/track",
  authMiddleware,
  trackLocation
);

router.get(
  "/live",
  authMiddleware,
  adminMiddleware,
  getLiveTracking
);

router.get(
  "/tracking-history",
  authMiddleware,
  adminMiddleware,
  getTrackingHistory
);

router.get(
  "/outside-activities/open",
  authMiddleware,
  getOpenOutsideActivity
);

router.post(
  "/outside-activities/:id/reason",
  authMiddleware,
  setOutsideActivityReason
);

router.get(
  "/outside-activities",
  authMiddleware,
  adminMiddleware,
  getOutsideActivities
);

router.put(
  "/outside-activities/:id/status",
  authMiddleware,
  adminMiddleware,
  updateOutsideActivityStatus
);

router.post(
  "/corrections",
  authMiddleware,
  createCorrectionRequest
);

router.get(
  "/corrections/my",
  authMiddleware,
  getCorrectionRequests
);

router.get(
  "/corrections",
  authMiddleware,
  adminMiddleware,
  getCorrectionRequests
);

router.put(
  "/corrections/:id/status",
  authMiddleware,
  adminMiddleware,
  reviewCorrectionRequest
);

module.exports = router;
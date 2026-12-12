const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const { listShifts, createShift, updateShift, deleteShift, assignShift } = require("../controllers/shiftsController");

router.get("/", authMiddleware, listShifts);
router.post("/", authMiddleware, adminMiddleware, createShift);
router.put("/:id", authMiddleware, adminMiddleware, updateShift);
router.delete("/:id", authMiddleware, adminMiddleware, deleteShift);
router.post("/:id/assign", authMiddleware, adminMiddleware, assignShift);

module.exports = router;

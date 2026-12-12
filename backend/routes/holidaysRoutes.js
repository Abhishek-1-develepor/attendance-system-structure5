const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const { listHolidays, createHoliday, updateHoliday, deleteHoliday } = require("../controllers/holidaysController");

router.get("/", authMiddleware, listHolidays);
router.post("/", authMiddleware, adminMiddleware, createHoliday);
router.put("/:id", authMiddleware, adminMiddleware, updateHoliday);
router.delete("/:id", authMiddleware, adminMiddleware, deleteHoliday);

module.exports = router;

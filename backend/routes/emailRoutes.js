const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const { sendMail } = require("../controllers/emailController");

router.post("/send", authMiddleware, adminMiddleware, sendMail);

module.exports = router;

const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const { register, login, refreshToken, logout } = require("../controllers/authController");
const { getMyProfile, updateMyProfile, updateMyProfilePhoto } = require("../controllers/profileController");
const { authLimiter, loginLimiter } = require("../controllers/securityController");

router.post("/register", authLimiter, register);
router.post("/login", loginLimiter, login);
router.post("/refresh", authLimiter, refreshToken);
router.post("/logout", authLimiter, logout);
router.get("/profile", authMiddleware, getMyProfile);
router.put("/profile", authMiddleware, updateMyProfile);
router.put("/profile/photo", express.json({ limit: "3mb" }), authMiddleware, updateMyProfilePhoto);
router.get("/me", authMiddleware, (req, res) => {
  res.json({ success: true, user: { ...req.user, role: req.user?.role || "employee" } });
});

module.exports = router;

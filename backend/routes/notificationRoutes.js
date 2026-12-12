// const express = require("express");
// const router = express.Router();
// const authMiddleware = require("../middleware/authMiddleware");
// const { getNotifications, markAsRead, getUnreadCount } = require("../controllers/notificationController");

// router.get("/", authMiddleware, getNotifications);
// router.get("/unread-count", authMiddleware, getUnreadCount);
// router.put(":id/read", authMiddleware, markAsRead);

// module.exports = router;
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const {
  getNotifications,
 markAsRead,
  getUnreadCount,
} = require("../controllers/notificationController");

router.get("/", authMiddleware, getNotifications);
router.get("/unread-count", authMiddleware, getUnreadCount);

// FIX
router.put("/:id/read", authMiddleware, markAsRead);

module.exports = router;
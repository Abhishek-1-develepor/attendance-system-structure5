// const db = require("../config/db");

// exports.getNotifications = async (req, res) => {
//   try {
//     const userId = req.user.id;
//     const [rows] = await db.promise().query(
//       `SELECT id, user_id, title, message, notification_type, is_read, related_id, role, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC`,
//       [userId]
//     );
//     res.json(rows);
//   } catch (error) {
//     res.status(500).json({ success: false, message: "Failed to fetch notifications", error: error.message });
//   }
// };

// exports.getUnreadCount = async (req, res) => {
//   try {
//     const userId = req.user.id;
//     const [rows] = await db.promise().query(
//       `SELECT COUNT(*) as unread FROM notifications WHERE user_id = ? AND is_read = 0`,
//       [userId]
//     );
//     res.json(rows[0] || { unread: 0 });
//   } catch (error) {
//     res.status(500).json({ success: false, message: "Failed to fetch unread count", error: error.message });
//   }
// };

// exports.markAsRead = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const userId = req.user.id;

//     await db.promise().query(
//       `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`,
//       [id, userId]
//     );

//     res.json({ success: true, message: "Notification marked as read" });
//   } catch (error) {
//     res.status(500).json({ success: false, message: "Failed to mark notification as read", error: error.message });
//   }
// };

const db = require("../config/db");

exports.getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;

    const [rows] = await db.promise().query(
      `
      SELECT
        id,
        user_id,
        title,
        message,
        notification_type,
        related_id,
        role,
        is_read,
        created_at
      FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC
      `,
      [userId]
    );

    res.json(rows);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
    });
  }
};

exports.getUnreadCount = async (req, res) => {
  try {
    const userId = req.user.id;

    const [rows] = await db.promise().query(
      `
      SELECT COUNT(*) AS unread
      FROM notifications
      WHERE user_id = ?
      AND is_read = 0
      `,
      [userId]
    );

    res.json(rows[0]);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch unread count",
    });                                                                                                                                                                                                                                                                                                                                                                                                                                                                               w
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const [result] = await db.promise().query(
      `
      UPDATE notifications
      SET is_read = 1
      WHERE id = ?
      AND user_id = ?
      `,
      [id, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    res.json({
      success: true,
      message: "Marked as read",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to update notification",
    });
  }
};

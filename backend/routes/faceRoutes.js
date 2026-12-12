const express = require("express");

const router = express.Router();

const authMiddleware =
require("../middleware/authMiddleware");

const {
  saveFaceDescriptor,
  getMyFace
} = require("../controllers/faceController");

router.post(
  "/register-face",
  authMiddleware,
  saveFaceDescriptor
);

router.get(
  "/my-face",
  authMiddleware,
  getMyFace
);

module.exports = router;
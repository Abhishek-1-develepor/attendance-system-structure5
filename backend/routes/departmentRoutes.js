const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const { createDepartment, getDepartments, updateDepartment, deleteDepartment, assignEmployees } = require("../controllers/departmentController");

router.post("/", authMiddleware, adminMiddleware, createDepartment);
router.get("/", authMiddleware, getDepartments);
router.put("/:id", authMiddleware, adminMiddleware, updateDepartment);
router.delete("/:id", authMiddleware, adminMiddleware, deleteDepartment);
router.post("/:id/assign", authMiddleware, adminMiddleware, assignEmployees);

module.exports = router;

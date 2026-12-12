
require("dotenv").config();

const { validateEnvironment } = require("./config/environment");
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const db = require("./config/db");
const { ensureDefaultSuperAdmin } = require("./controllers/authController");
const { autoCheckoutActiveAttendances, scanTrackingAlerts } = require("./controllers/attendanceController");

const authRoutes = require("./routes/authRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const faceRoutes = require("./routes/faceRoutes");
const leaveRoutes = require("./routes/leaveRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const adminRoutes = require("./routes/adminRoutes");
const reportRoutes = require("./routes/reportRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const holidaysRoutes = require("./routes/holidaysRoutes");
const shiftsRoutes = require("./routes/shiftsRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const emailRoutes = require("./routes/emailRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();

const server = http.createServer(app);
const allowedOrigins = (process.env.FRONTEND_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin is not allowed by CORS"));
  },
  methods: ["GET", "POST", "PUT", "DELETE"]
};

const io = new Server(server, {
  cors: corsOptions
});

// Socket authentication: verify JWT from client handshake auth and add to rooms
const jwt = require("jsonwebtoken");

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Socket authentication required"));
    if (!process.env.JWT_SECRET) return next(new Error("Socket authentication is not configured"));

    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (decoded.type === "refresh" || !Number.isSafeInteger(decoded.id) || decoded.id <= 0
      || !Number.isSafeInteger(decoded.tokenVersion) || decoded.tokenVersion < 0 || !Number.isFinite(decoded.exp)) {
      return next(new Error("Socket authentication failed"));
    }
    const [users] = await db.promise().query(
      "SELECT id, name, email, role, status, token_version FROM users WHERE id = ? LIMIT 1",
      [decoded.id]
    );
    const user = users[0];
    if (!user || user.status !== "active" || decoded.tokenVersion !== Number(user.token_version)) {
      return next(new Error("Socket user is inactive or unavailable"));
    }

    socket.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    socket.data.authExpiresAt = decoded.exp ? decoded.exp * 1000 : null;

    socket.join(`user_${user.id}`);
    if (user.role === "admin") {
      socket.join(`role_${user.role}`);
    }

    return next();
  } catch (err) {
    console.warn("Socket auth failed:", err.message);
    return next(new Error("Socket authentication failed"));
  }
});

// Socket.IO globally available
app.set("io", io);

app.use(cors(corsOptions));
app.use(express.json({
  limit: "100kb",
  type: (req) => req.originalUrl.split("?")[0] !== "/api/auth/profile/photo"
}));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/face", faceRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/holidays", holidaysRoutes);
app.use("/api/shifts", shiftsRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/email", emailRoutes);
app.use("/api/notifications", notificationRoutes);

// Socket Connection
io.on("connection", (socket) => {
  console.log("User Connected:", socket.id, "user:", socket.user?.id || null);

  if (socket.data.authExpiresAt) {
    const remaining = socket.data.authExpiresAt - Date.now();
    if (remaining <= 0) return socket.disconnect(true);
    socket.data.authExpiryTimer = setTimeout(() => socket.disconnect(true), remaining);
  }

  socket.on("disconnect", () => {
    if (socket.data.authExpiryTimer) clearTimeout(socket.data.authExpiryTimer);
    console.log("User Disconnected:", socket.id);
  });
});

// Health Check
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Attendance API Running"
  });
});

const PORT = Number(process.env.PORT);

const startServer = async () => {
  try {
    validateEnvironment();
    await db.initializeDatabase();
    await ensureDefaultSuperAdmin();
    console.log("✅ Default Super Admin initialization complete");

    server.listen(PORT, () => {
      console.log(`🚀 Server Running On Port ${PORT}`);
      autoCheckoutActiveAttendances(io);
      scanTrackingAlerts(io);
      const autoCheckoutTimer = setInterval(() => autoCheckoutActiveAttendances(io), 60000);
      const trackingAlertTimer = setInterval(() => scanTrackingAlerts(io), 60000);
      autoCheckoutTimer.unref?.();
      trackingAlertTimer.unref?.();
    });
  } catch (error) {
    console.error("❌ Server startup aborted: configuration or database is not ready.");
    if (/^(Configuration error:|JWT_SECRET|JWT_REFRESH_SECRET|DEFAULT_ADMIN_EMAIL|A strong DEFAULT_ADMIN_PASSWORD|Default admin email)/.test(error.message || "")) {
      console.error(error.message);
    }
    await db.closeDatabase().catch(() => {});
    process.exitCode = 1;
  }
};

startServer();

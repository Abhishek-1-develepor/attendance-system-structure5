const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const DEFAULT_ADMIN_EMAIL = process.env.DEFAULT_ADMIN_EMAIL?.trim().toLowerCase();
const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD;
const DEFAULT_ADMIN_NAME = process.env.DEFAULT_ADMIN_NAME;
const DEFAULT_ADMIN_ROLE = process.env.DEFAULT_ADMIN_ROLE;

const getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET must be configured");
  }
  return process.env.JWT_SECRET;
};

const getRefreshSecret = () => {
  if (!process.env.JWT_REFRESH_SECRET) {
    throw new Error("JWT_REFRESH_SECRET must be configured");
  }
  return process.env.JWT_REFRESH_SECRET;
};

const databaseUnavailableResponse = (res, error) => {
  if (!db.isDatabaseError(error)) {
    return false;
  }

  res.status(503).json({
    success: false,
    message: "Database service unavailable"
  });
  return true;
};

const generateTokens = (user) => {
  const tokenVersion = Number(user.token_version) || 0;
  const accessToken = jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name, tokenVersion },
    getJwtSecret(),
    { expiresIn: "15m" }
  );

  const refreshToken = jwt.sign(
    { id: user.id, type: "refresh", tokenVersion, jti: crypto.randomBytes(32).toString("hex") },
    getRefreshSecret(),
    { expiresIn: "7d" }
  );

  return { accessToken, refreshToken };
};

const isStrongPassword = (password) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(password);

const ensureDefaultSuperAdmin = async () => {
  try {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(DEFAULT_ADMIN_EMAIL) || DEFAULT_ADMIN_EMAIL.length > 100) {
      throw new Error("DEFAULT_ADMIN_EMAIL must be a valid email address");
    }

    const [adminRows] = await db.promise().query("SELECT id, email, role FROM users WHERE role = ? LIMIT 1", [DEFAULT_ADMIN_ROLE]);

    if (adminRows.length > 0) {
      return { created: false, user: adminRows[0] };
    }

    const [existingRows] = await db.promise().query("SELECT id FROM users WHERE email = ?", [DEFAULT_ADMIN_EMAIL]);

    if (existingRows.length > 0) {
      throw new Error("Default admin email belongs to a non-admin account; configure DEFAULT_ADMIN_EMAIL");
    }

    if (!isStrongPassword(DEFAULT_ADMIN_PASSWORD) || DEFAULT_ADMIN_PASSWORD.length > 128) {
      throw new Error("A strong DEFAULT_ADMIN_PASSWORD environment variable is required to create the initial admin");
    }

    const hashedPassword = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);
    const [result] = await db.promise().query(
      "INSERT INTO users (name, email, password, role, status, department_id) VALUES (?, ?, ?, ?, ?, ?)",
      [DEFAULT_ADMIN_NAME, DEFAULT_ADMIN_EMAIL, hashedPassword, DEFAULT_ADMIN_ROLE, "active", null]
    );

    return { created: true, userId: result.insertId };
  } catch (error) {
    console.error("Default admin initialization error", error);
    throw error;
  }
};

exports.ensureDefaultSuperAdmin = ensureDefaultSuperAdmin;

exports.register = async (req, res) => {
  try {
    await ensureDefaultSuperAdmin();

    const { name, email, password, department_id, department } = req.body || {};

    if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string" || !name.trim() || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: "Name, email, and password are required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (name.trim().length > 100 || normalizedEmail.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Please provide a valid name and email address" });
    }

    if (password.length > 128 || !isStrongPassword(password)) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character" });
    }

    const [existing] = await db.promise().query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: "Email already exists" });
    }

    let resolvedDepartmentId = department_id || null;

    if (!resolvedDepartmentId && department) {
      const departmentName = String(department).trim();
      const [deptRows] = await db.promise().query("SELECT id FROM departments WHERE department_name = ?", [departmentName]);

      if (deptRows.length > 0) {
        resolvedDepartmentId = deptRows[0].id;
      } else {
        const [deptResult] = await db.promise().query("INSERT INTO departments (department_name) VALUES (?)", [departmentName]);
        resolvedDepartmentId = deptResult.insertId;
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await db.promise().query(
      "INSERT INTO users (name, email, password, role, status, department_id) VALUES (?, ?, ?, ?, ?, ?)",
      [name.trim(), normalizedEmail, hashedPassword, "employee", "active", resolvedDepartmentId]
    );

    return res.status(201).json({ success: true, message: "User registered successfully", userId: result.insertId });
  } catch (error) {
    console.error("Register error", error);
    if (databaseUnavailableResponse(res, error)) return;
    return res.status(500).json({ success: false, message: "Registration failed" });
  }
};

exports.login = async (req, res) => {
  try {
    await ensureDefaultSuperAdmin();

    const { email, password } = req.body || {};

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password || email.length > 100 || password.length > 128) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [rows] = await db.promise().query(
      "SELECT id, name, email, password, role, status, token_version FROM users WHERE email = ?",
      [normalizedEmail]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const user = rows[0];

    if (user.status && user.status !== "active") {
      return res.status(403).json({ success: false, message: "Account is inactive" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const { accessToken, refreshToken } = generateTokens(user);
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.promise().query(
      "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
      [user.id, tokenHash, expiresAt]
    );

    return res.json({
      success: true,
      message: "Login successful",
      token: accessToken,
      accessToken,
      refreshToken,
      role: user.role,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }
    });
  } catch (error) {
    console.error("Login error", error);
    if (databaseUnavailableResponse(res, error)) return;
    return res.status(500).json({ success: false, message: "Login failed" });
  }
};

exports.refreshToken = async (req, res) => {
  let connection;
  try {
    const { refreshToken } = req.body || {};

    if (typeof refreshToken !== "string" || !refreshToken || refreshToken.length > 4096) {
      return res.status(401).json({ success: false, message: "Refresh token required" });
    }

    const decoded = jwt.verify(refreshToken, getRefreshSecret(), { algorithms: ["HS256"] });
    if (decoded.type !== "refresh" || !Number.isSafeInteger(decoded.id) || decoded.id <= 0
      || !Number.isSafeInteger(decoded.tokenVersion) || decoded.tokenVersion < 0 || !Number.isFinite(decoded.exp)) {
      return res.status(401).json({ success: false, message: "Invalid refresh token" });
    }

    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      "SELECT id, user_id FROM refresh_tokens WHERE token_hash = ? AND revoked = FALSE AND expires_at > NOW() LIMIT 1 FOR UPDATE",
      [tokenHash]
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(401).json({ success: false, message: "Invalid refresh token" });
    }

    const [users] = await connection.query(
      "SELECT id, name, email, role, status, token_version FROM users WHERE id = ? LIMIT 1",
      [decoded.id]
    );
    if (!users.length || String(rows[0].user_id) !== String(decoded.id)) {
      await connection.rollback();
      return res.status(401).json({ success: false, message: "Invalid refresh token" });
    }

    const user = users[0];
    if (user.status !== "active" || Number(user.token_version) !== decoded.tokenVersion) {
      await connection.query("UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = ?", [user.id]);
      await connection.commit();
      return res.status(401).json({
        success: false,
        message: user.status !== "active" ? "Account is inactive" : "Refresh token has been revoked"
      });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);
    const newHash = crypto.createHash("sha256").update(newRefreshToken).digest("hex");
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await connection.query("UPDATE refresh_tokens SET revoked = TRUE WHERE id = ?", [rows[0].id]);
    await connection.query(
      "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
      [user.id, newHash, newExpiresAt]
    );
    await connection.commit();

    return res.json({ success: true, token: accessToken, accessToken, refreshToken: newRefreshToken, role: user.role });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    console.error("Refresh token error", error);
    if (databaseUnavailableResponse(res, error)) return;
    return res.status(401).json({ success: false, message: "Token refresh failed" });
  } finally {
    connection?.release();
  }
};

exports.logout = async (req, res) => {
  let connection;
  try {
    const { refreshToken } = req.body || {};
    const authHeader = req.headers.authorization;
    const bearerMatch = typeof authHeader === "string" ? authHeader.match(/^Bearer\s+(\S+)$/i) : null;
    const accessToken = bearerMatch?.[1];
    const hasRefreshCredential = typeof refreshToken === "string" && refreshToken.length > 0 && refreshToken.length <= 4096;
    const hasAccessCredential = typeof accessToken === "string" && accessToken.length > 0;

    // Keep logout idempotent for clients that already cleared their local credentials.
    if (!hasRefreshCredential && !hasAccessCredential) {
      return res.json({ success: true, message: "Logged out securely" });
    }

    const verify = (token, secret) => {
      try {
        return jwt.verify(token, secret, { algorithms: ["HS256"] });
      } catch {
        return null;
      }
    };
    const decodedRefresh = hasRefreshCredential
      ? verify(refreshToken, getRefreshSecret())
      : null;
    const decodedAccess = hasAccessCredential && process.env.JWT_SECRET
      ? verify(accessToken, getJwtSecret())
      : null;
    const validRefreshClaims = decodedRefresh
      && decodedRefresh.type === "refresh"
      && Number.isSafeInteger(decodedRefresh.id)
      && decodedRefresh.id > 0
      && Number.isSafeInteger(decodedRefresh.tokenVersion)
      && decodedRefresh.tokenVersion >= 0
      && Number.isFinite(decodedRefresh.exp);
    const validAccessClaims = decodedAccess
      && decodedAccess.type !== "refresh"
      && Number.isSafeInteger(decodedAccess.id)
      && decodedAccess.id > 0
      && Number.isSafeInteger(decodedAccess.tokenVersion)
      && decodedAccess.tokenVersion >= 0
      && Number.isFinite(decodedAccess.exp);

    if (validRefreshClaims && validAccessClaims && decodedRefresh.id !== decodedAccess.id) {
      return res.status(401).json({ success: false, message: "Logout credentials do not match" });
    }
    if (!validRefreshClaims && !validAccessClaims) {
      return res.status(401).json({ success: false, message: "A valid session token is required" });
    }

    const userId = validAccessClaims ? decodedAccess.id : decodedRefresh.id;
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    let activeRefresh = false;
    if (validRefreshClaims) {
      const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
      const [refreshRows] = await connection.query(
        `SELECT id, user_id, revoked, expires_at > NOW() AS is_unexpired
         FROM refresh_tokens WHERE token_hash = ? AND user_id = ? LIMIT 1 FOR UPDATE`,
        [tokenHash, userId]
      );
      activeRefresh = Boolean(
        refreshRows.length
        && !refreshRows[0].revoked
        && Number(refreshRows[0].is_unexpired) === 1
      );
    }

    const [users] = await connection.query(
      "SELECT id, status, token_version FROM users WHERE id = ? LIMIT 1 FOR UPDATE",
      [userId]
    );
    const user = users[0];
    const activeAccess = Boolean(
      user
      && user.status === "active"
      && validAccessClaims
      && decodedAccess.tokenVersion === Number(user.token_version)
    );
    activeRefresh = Boolean(
      user
      && activeRefresh
      && decodedRefresh.tokenVersion === Number(user.token_version)
    );

    if (!user || (!activeAccess && !activeRefresh)) {
      await connection.rollback();
      return res.status(401).json({ success: false, message: "Invalid or expired session token" });
    }

    await connection.query("UPDATE users SET token_version = token_version + 1 WHERE id = ?", [userId]);
    await connection.query("UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = ?", [userId]);
    await connection.commit();

    const io = req.app.get("io");
    if (io) io.in(`user_${userId}`).disconnectSockets(true);

    return res.json({ success: true, message: "Logged out securely" });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("Logout error", error);
    if (databaseUnavailableResponse(res, error)) return;
    return res.status(500).json({ success: false, message: "Logout failed" });
  } finally {
    connection?.release();
  }
};

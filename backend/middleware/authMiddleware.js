const jwt = require("jsonwebtoken");
const db = require("../config/db");

module.exports = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== "string" || !authHeader.trim()) {
      return res.status(401).json({ success: false, message: "Access denied. No token provided." });
    }

    const bearerMatch = authHeader.match(/^Bearer\s+(\S+)$/i);
    const token = bearerMatch ? bearerMatch[1] : authHeader.trim();
    if (!process.env.JWT_SECRET) {
      return res.status(503).json({ success: false, message: "Authentication is not configured" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (decoded.type === "refresh" || !Number.isSafeInteger(decoded.id) || decoded.id <= 0
      || !Number.isSafeInteger(decoded.tokenVersion) || decoded.tokenVersion < 0 || !Number.isFinite(decoded.exp)) {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    const [users] = await db.promise().query(
      "SELECT id, name, email, role, status, token_version FROM users WHERE id = ? LIMIT 1",
      [decoded.id]
    );
    const user = users[0];
    if (!user || user.status !== "active" || decoded.tokenVersion !== Number(user.token_version)) {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    req.user = {
      ...decoded,
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    };
    next();
  } catch (error) {
    if (db.isDatabaseError(error)) {
      return res.status(503).json({ success: false, message: "Database service unavailable" });
    }
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
};

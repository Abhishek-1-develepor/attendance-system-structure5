const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const db = require("../config/db");

const profilePhotoDirectory = path.join(__dirname, "..", "uploads", "profiles");

const requireEmployee = (req, res) => {
  if (req.user?.role === "employee") return true;
  res.status(403).json({ success: false, message: "Employee access required" });
  return false;
};

const fetchProfile = async (userId) => {
  const [rows] = await db.promise().query(
    `SELECT u.id, u.name, u.email, u.phone, u.address, u.employee_id, u.designation,
            u.emergency_contact, m.name AS manager_name,
            DATE_FORMAT(u.joining_date, '%Y-%m-%d') AS joining_date, u.profile_photo,
            u.department_id, d.department_name
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     LEFT JOIN users m ON m.id = u.manager_id
     WHERE u.id = ? AND u.role = 'employee' AND u.status = 'active'
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
};

exports.getMyProfile = async (req, res) => {
  if (!requireEmployee(req, res)) return;
  try {
    const user = await fetchProfile(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "Employee profile not found" });
    return res.json({ success: true, user });
  } catch (error) {
    console.error("Failed to fetch employee profile", error);
    return res.status(500).json({ success: false, message: "Failed to fetch profile" });
  }
};

exports.updateMyProfile = async (req, res) => {
  if (!requireEmployee(req, res)) return;
  const { name, email, phone, address } = req.body || {};
  const updates = [];
  const values = [];

  if (name !== undefined) {
    const normalizedName = String(name).trim();
    if (!normalizedName || normalizedName.length > 100) {
      return res.status(400).json({ success: false, message: "Name must be between 1 and 100 characters" });
    }
    updates.push("name = ?");
    values.push(normalizedName);
  }
  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (normalizedEmail.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    }
    updates.push("email = ?");
    values.push(normalizedEmail);
  }
  if (phone !== undefined) {
    const normalizedPhone = String(phone).trim();
    if (normalizedPhone.length > 50) {
      return res.status(400).json({ success: false, message: "Phone must be 50 characters or fewer" });
    }
    updates.push("phone = ?");
    values.push(normalizedPhone || null);
  }
  if (address !== undefined) {
    const normalizedAddress = String(address).trim();
    if (normalizedAddress.length > 2000) {
      return res.status(400).json({ success: false, message: "Address must be 2000 characters or fewer" });
    }
    updates.push("address = ?");
    values.push(normalizedAddress || null);
  }
  if (!updates.length) {
    return res.status(400).json({ success: false, message: "No editable profile fields were provided" });
  }

  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [profileRows] = await connection.query(
      "SELECT id FROM users WHERE id = ? AND role = 'employee' AND status = 'active' LIMIT 1",
      [req.user.id]
    );
    if (!profileRows.length) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Employee profile not found" });
    }

    values.push(req.user.id);
    await connection.query(
      `UPDATE users SET ${updates.join(", ")} WHERE id = ? AND role = 'employee' AND status = 'active'`,
      values
    );
    await connection.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, 'PROFILE_UPDATED', 'employee_profile', ?, ?, ?)`,
      [req.user.id, req.user.id, JSON.stringify({ changedFields: updates.map((field) => field.split(" = ")[0]) }), req.ip || null]
    );
    await connection.commit();
    return res.json({ success: true, message: "Profile updated", user: await fetchProfile(req.user.id) });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ success: false, message: "Email address is already in use" });
    }
    console.error("Failed to update employee profile", error);
    return res.status(500).json({ success: false, message: "Failed to update profile" });
  } finally {
    connection?.release();
  }
};

exports.updateMyProfilePhoto = async (req, res) => {
  if (!requireEmployee(req, res)) return;

  const match = typeof req.body?.imageData === "string"
    ? req.body.imageData.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/)
    : null;
  if (!match) {
    return res.status(400).json({ success: false, message: "Choose a PNG, JPEG, or WebP image" });
  }

  const [, imageType, encodedImage] = match;
  const image = Buffer.from(encodedImage, "base64");
  const isPng = imageType === "png"
    && image.length >= 33
    && image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    && image.toString("ascii", 12, 16) === "IHDR"
    && image.readUInt32BE(16) > 0
    && image.readUInt32BE(20) > 0
    && image.readUInt32BE(16) <= 8192
    && image.readUInt32BE(20) <= 8192
    && image.toString("ascii", image.length - 8, image.length - 4) === "IEND";
  const isJpeg = imageType === "jpeg"
    && image.length >= 4
    && image[0] === 0xff
    && image[1] === 0xd8
    && image[image.length - 2] === 0xff
    && image[image.length - 1] === 0xd9;
  const isWebp = imageType === "webp"
    && image.length >= 16
    && image.toString("ascii", 0, 4) === "RIFF"
    && image.readUInt32LE(4) === image.length - 8
    && image.toString("ascii", 8, 12) === "WEBP";
  const hasValidSignature = isPng || isJpeg || isWebp;

  if (image.length === 0 || image.length > 2 * 1024 * 1024 || !hasValidSignature) {
    return res.status(400).json({ success: false, message: "Image must be valid and no larger than 2 MB" });
  }

  const extension = imageType === "jpeg" ? "jpg" : imageType;
  const filename = `${req.user.id}-${crypto.randomUUID()}.${extension}`;
  const imagePath = path.join(profilePhotoDirectory, filename);
  let imageSaved = false;
  let connection;
  try {
    const profile = await fetchProfile(req.user.id);
    if (!profile) return res.status(404).json({ success: false, message: "Employee profile not found" });

    await fs.mkdir(profilePhotoDirectory, { recursive: true });
    await fs.writeFile(imagePath, image, { flag: "wx" });
    imageSaved = true;
    const profilePhoto = `/uploads/profiles/${filename}`;
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [updated] = await connection.query(
      "UPDATE users SET profile_photo = ? WHERE id = ? AND role = 'employee' AND status = 'active'",
      [profilePhoto, req.user.id]
    );
    if (!updated.affectedRows) {
      await connection.rollback();
      await fs.unlink(imagePath);
      imageSaved = false;
      return res.status(404).json({ success: false, message: "Employee profile not found" });
    }
    await connection.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, 'PROFILE_PHOTO_UPDATED', 'employee_profile', ?, ?, ?)`,
      [req.user.id, req.user.id, JSON.stringify({ changedFields: ["profile_photo"] }), req.ip || null]
    );
    await connection.commit();
    return res.json({
      success: true,
      message: "Profile photo updated",
      user: { ...profile, profile_photo: profilePhoto }
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (imageSaved) await fs.unlink(imagePath).catch((cleanupError) => {
      console.error("Failed to clean up unlinked profile photo", cleanupError);
    });
    console.error("Failed to update employee profile photo", error);
    return res.status(500).json({ success: false, message: "Failed to update profile photo" });
  } finally {
    connection?.release();
  }
};

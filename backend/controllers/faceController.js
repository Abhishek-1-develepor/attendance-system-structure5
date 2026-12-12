const db = require("../config/db");

exports.saveFaceDescriptor = (req, res) => {

  try {

    const userId = req.user.id;

    const { descriptor } = req.body;

    if (!descriptor) {
      return res.status(400).json({
        success: false,
        message: "Face descriptor required"
      });
    }

    db.query(
      `
      UPDATE users
      SET
      face_descriptor = ?,
      face_registered = true
      WHERE id = ?
      `,
      [
        JSON.stringify(descriptor),
        userId
      ],
      (err) => {

        if (err) {
          return res.status(500).json(err);
        }

        res.json({
          success: true,
          message: "Face Registered Successfully"
        });
      }
    );

  } catch (error) {
    res.status(500).json(error);
  }
};

exports.getMyFace = (req, res) => {

  db.query(
    `
    SELECT face_descriptor
    FROM users
    WHERE id = ?
    `,
    [req.user.id],
    (err, result) => {

      if (err) {
        return res.status(500).json(err);
      }

      res.json(result[0]);
    }
  );
};
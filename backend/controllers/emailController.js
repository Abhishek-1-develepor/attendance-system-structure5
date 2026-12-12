const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

exports.sendMail = async (req, res) => {
    try {
        const { to, subject, html } = req.body;
        if (!to || !subject || !html) {
            return res.status(400).json({ success: false, message: "Recipient, subject, and html are required" });
        }

        await transporter.sendMail({ from: process.env.EMAIL_USER, to, subject, html });
        res.json({ success: true, message: "Email sent" });
    } catch {
        res.status(500).json({ success: false, message: "Failed to send email", error: "Email delivery failed" });
    }
};

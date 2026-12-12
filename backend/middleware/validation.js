const validateRequired = (req, res, next, fields) => {
    const missing = fields.filter((field) => !req.body[field] && req.body[field] !== 0);

    if (missing.length) {
        return res.status(400).json({
            success: false,
            message: `Missing required fields: ${missing.join(", ")}`
        });
    }

    next();
};

module.exports = {
    validateRequired
};

const OFFICE_LOCATION = Object.freeze({
  latitude: Number(process.env.OFFICE_LATITUDE),
  longitude: Number(process.env.OFFICE_LONGITUDE)
});
const OFFICE_RADIUS_METERS = Number(process.env.OFFICE_RADIUS_METERS);

const REQUIRED_ENVIRONMENT_VARIABLES = [
  "PORT",
  "FRONTEND_ORIGIN",
  "DB_HOST",
  "DB_PORT",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "JWT_SECRET",
  "JWT_REFRESH_SECRET",
  "DEFAULT_ADMIN_EMAIL",
  "DEFAULT_ADMIN_PASSWORD",
  "DEFAULT_ADMIN_NAME",
  "DEFAULT_ADMIN_ROLE",
  "OFFICE_LATITUDE",
  "OFFICE_LONGITUDE",
  "OFFICE_RADIUS_METERS"
];

const validateEnvironment = () => {
  const missing = REQUIRED_ENVIRONMENT_VARIABLES.filter((name) => {
    const value = process.env[name];
    return typeof value !== "string" || !value.trim();
  });

  if (missing.length) {
    throw new Error(`Configuration error: Missing required environment variables: ${missing.join(", ")}`);
  }

  const numericVariables = [
    ["PORT", 1, 65535, true],
    ["DB_PORT", 1, 65535, true],
    ["OFFICE_LATITUDE", -90, 90, false],
    ["OFFICE_LONGITUDE", -180, 180, false],
    ["OFFICE_RADIUS_METERS", 1, 2147483647, true]
  ];
  const invalid = numericVariables
    .filter(([name, min, max, integer]) => {
      const value = Number(process.env[name]);
      return !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value));
    })
    .map(([name]) => name);

  if (invalid.length) {
    throw new Error(`Configuration error: Invalid numeric environment variables: ${invalid.join(", ")}`);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.DEFAULT_ADMIN_EMAIL.trim())
    || process.env.DEFAULT_ADMIN_EMAIL.length > 100) {
    throw new Error("Configuration error: DEFAULT_ADMIN_EMAIL must be a valid email address");
  }

  if (process.env.DEFAULT_ADMIN_NAME.trim().length > 100) {
    throw new Error("Configuration error: DEFAULT_ADMIN_NAME must be 100 characters or fewer");
  }

  if (process.env.DEFAULT_ADMIN_ROLE !== "admin") {
    throw new Error("Configuration error: DEFAULT_ADMIN_ROLE must be admin");
  }
};

module.exports = {
  OFFICE_LOCATION,
  OFFICE_RADIUS_METERS,
  validateEnvironment
};

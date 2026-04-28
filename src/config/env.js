const path = require("path");
require("dotenv").config({ path: path.join(process.cwd(), ".env") });

const nodeEnv = process.env.NODE_ENV || "development";
const port = Number(process.env.PORT || 3000);

module.exports = {
  appName: "Intern Platform",
  env: nodeEnv,
  isProduction: nodeEnv === "production",
  host: process.env.HOST || (nodeEnv === "production" ? "0.0.0.0" : "127.0.0.1"),
  port,
  appUrl: process.env.APP_URL || `http://localhost:${port}`,
  sessionSecret: process.env.SESSION_SECRET || "intern-platform-demo-secret",
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "Intern Platform <no-reply@example.com>"
  }
};

const { db } = require("../db");

function logActivity(user, action, metadata = {}) {
  db.prepare(
    `
      INSERT INTO activity_logs (user_id, role, action, metadata)
      VALUES (?, ?, ?, ?)
    `
  ).run(
    user?.id || null,
    user?.role || "system",
    action,
    JSON.stringify(metadata)
  );
}

module.exports = {
  logActivity
};

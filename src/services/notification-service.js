const { appUrl } = require("../config/env");
const { db } = require("../db");
const { sendEmail } = require("./email-service");

async function notifyUser(userId, options) {
  const {
    title,
    body,
    link = "/notifications",
    emailSubject,
    emailText
  } = options;

  db.prepare(
    `
      INSERT INTO notifications (user_id, title, body, link)
      VALUES (?, ?, ?, ?)
    `
  ).run(userId, title, body, link);

  const recipient = db
    .prepare(
      `
        SELECT id, full_name, email
        FROM users
        WHERE id = ?
      `
    )
    .get(userId);

  if (!recipient || !emailSubject) {
    return;
  }

  const detailText =
    emailText ||
    `${title}\n\n${body}\n\nOpen the platform: ${appUrl}${link || ""}`;

  await sendEmail({
    to: recipient.email,
    subject: emailSubject,
    text: detailText
  });
}

module.exports = {
  notifyUser
};

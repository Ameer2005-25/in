const nodemailer = require("nodemailer");
const { smtp } = require("../config/env");

const canSendRealEmail = Boolean(smtp.host && smtp.user && smtp.pass);

const transporter = canSendRealEmail
  ? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: {
        user: smtp.user,
        pass: smtp.pass
      }
    })
  : null;

async function sendEmail({ to, subject, text, html }) {
  if (!canSendRealEmail) {
    console.log(`[email:mock] To: ${to} | Subject: ${subject}`);
    return { mocked: true };
  }

  return transporter.sendMail({
    from: smtp.from,
    to,
    subject,
    text,
    html
  });
}

module.exports = {
  canSendRealEmail,
  sendEmail
};

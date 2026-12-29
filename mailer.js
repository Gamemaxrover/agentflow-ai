const nodemailer = require('nodemailer');

let transporter;

function getTransporter() {
  const user = process.env.GMAIL_USER;
  const password = process.env.GMAIL_APP_PASSWORD;
  if (!user || !password) return null;

  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass: password }
    });
  }
  return transporter;
}

async function sendGmail({ to, subject, text, replyTo }) {
  const client = getTransporter();
  if (!client || !to) return { configured: false };

  try {
    await client.sendMail({
      from: process.env.GMAIL_FROM_EMAIL || process.env.GMAIL_USER,
      to,
      replyTo,
      subject,
      text
    });
    return { configured: true, delivered: true };
  } catch (error) {
    console.error('Gmail delivery failed:', error.message);
    return { configured: true, delivered: false, error: 'Gmail delivery failed' };
  }
}

module.exports = { sendGmail };

const nodemailer = require('nodemailer');

const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
const smtpPass = process.env.SMTP_APP_PASSWORD || process.env.EMAIL_PASS;
const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
const smtpPort = parseInt(process.env.SMTP_PORT, 10) || 587;

let transportConfig;

if (smtpHost.includes('gmail')) {
  // Use Nodemailer's built-in Gmail service configuration for maximum compatibility on cloud hosts
  transportConfig = {
    service: 'gmail',
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  };
} else {
  transportConfig = {
    host: smtpHost,
    port: smtpPort,
    secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  };
}

const transporter = nodemailer.createTransport(transportConfig);

// Verify connection configuration
transporter.verify((error, success) => {
  if (error) {
    console.error('[Mailer Config] Connection verification failed:', error.message);
  } else {
    console.log('[Mailer Config] Server is ready to take our messages ✓');
  }
});

module.exports = transporter;

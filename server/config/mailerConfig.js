const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT, 10) || 465,
  secure: process.env.SMTP_SECURE !== 'false', // true for 465, false for 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_APP_PASSWORD,
  },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

// Verify connection configuration
transporter.verify((error, success) => {
  if (error) {
    console.error('[Mailer Config] Connection verification failed:', error.message);
  } else {
    console.log('[Mailer Config] Server is ready to take our messages ✓');
  }
});

module.exports = transporter;

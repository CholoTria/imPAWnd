const nodemailer = require('nodemailer');

const rawUser = process.env.SMTP_USER || process.env.EMAIL_USER || '';
const rawPass = process.env.SMTP_APP_PASSWORD || process.env.EMAIL_PASS || '';

const smtpUser = rawUser.trim();
// Strip spaces from Gmail App Passwords (e.g. "abcd efgh ijkl mnop" -> "abcdefghijklmnop")
const smtpPass = rawPass.replace(/\s+/g, '');

const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
// Default to 465 (direct SSL/TLS) for Gmail in cloud environments to bypass port 587 STARTTLS firewall blocks
const smtpPort = parseInt(process.env.SMTP_PORT, 10) || (smtpHost.includes('gmail') ? 465 : 587);
const isSecure = process.env.SMTP_SECURE !== undefined ? process.env.SMTP_SECURE === 'true' : (smtpPort === 465);

const transportConfig = {
  host: smtpHost,
  port: smtpPort,
  secure: isSecure,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
  tls: {
    rejectUnauthorized: false
  },
  connectionTimeout: 20_000,
  greetingTimeout: 20_000,
  socketTimeout: 30_000,
};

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

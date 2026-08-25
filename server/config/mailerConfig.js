const nodemailer = require('nodemailer');
const dns = require('dns');

// Force IPv4 first DNS lookup to prevent ENETUNREACH IPv6 errors on Render/cloud hosts
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}

const rawUser = process.env.SMTP_USER || process.env.EMAIL_USER || '';
const rawPass = process.env.SMTP_APP_PASSWORD || process.env.EMAIL_PASS || '';

const smtpUser = rawUser.trim();
// Strip spaces from Gmail App Passwords (e.g. "abcd efgh ijkl mnop" -> "abcdefghijklmnop")
const smtpPass = rawPass.replace(/\s+/g, '');

const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
const smtpPort = parseInt(process.env.SMTP_PORT, 10) || 465;

let transportConfig;

if (smtpHost.includes('gmail')) {
  // Use Nodemailer built-in 'gmail' service for max compatibility
  transportConfig = {
    service: 'gmail',
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    family: 4, // Force IPv4 connection to fix Render ENETUNREACH IPv6 error
    tls: {
      rejectUnauthorized: false
    },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 30_000,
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
    family: 4, // Force IPv4 connection to fix Render ENETUNREACH IPv6 error
    tls: {
      rejectUnauthorized: false
    },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 30_000,
  };
}

if (!smtpUser || !smtpPass) {
  console.warn('[Mailer Config] WARNING: SMTP_USER / EMAIL_USER or SMTP_APP_PASSWORD / EMAIL_PASS is missing in environment variables.');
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

const fs = require('fs');
const path = require('path');
const transporter = require('../config/mailerConfig');

/**
 * Generic function to send email using an HTML template
 * @param {Object} options
 * @param {string} options.to - Recipient email address
 * @param {string} options.subject - Email subject line
 * @param {string} options.templateName - Name of the html file under templates/ (without extension)
 * @param {Object} options.context - Variables to replace inside the template (e.g. { name: 'John' })
 */
async function sendMail({ to, subject, templateName, context }) {
  try {
    const templatePath = path.join(__dirname, '../templates', `${templateName}.html`);
    
    // Check if template file exists
    if (!fs.existsSync(templatePath)) {
      throw new Error(`Email template not found: ${templateName}`);
    }

    let html = fs.readFileSync(templatePath, 'utf8');

    // Replace template variables wrapped in double curly braces, e.g. {{name}}
    if (context) {
      for (const key in context) {
        const regex = new RegExp(`{{${key}}}`, 'g');
        html = html.replace(regex, context[key] || '');
      }
    }

    // ── 1. Brevo HTTPS API (Sends to ANY recipient via Port 443 — No custom domain required) ──
    if (process.env.BREVO_API_KEY) {
      const rawSender = (process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
      let senderEmail = rawSender.includes('<') ? rawSender.match(/<([^>]+)>/)[1].trim() : rawSender;
      if (!senderEmail) senderEmail = 'no-reply@impawnd.com';

      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY.trim(),
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: 'imPAWnd Support', email: senderEmail },
          to: [{ email: to }],
          subject,
          htmlContent: html
        })
      });

      const brevoData = await brevoRes.json();
      if (!brevoRes.ok) {
        const errorDetails = brevoData.message || brevoData.code || JSON.stringify(brevoData);
        throw new Error(`[Brevo API Error] ${brevoRes.status}: ${errorDetails}`);
      }

      console.log(`[MailerService] Email sent via Brevo HTTPS API to ${to} (Message ID: ${brevoData.messageId})`);
      return { messageId: brevoData.messageId };
    }

    // ── 2. Resend HTTPS API (Fallback) ──
    if (process.env.RESEND_API_KEY) {
      // Unless EMAIL_FROM is explicitly set to a verified custom domain, default to Resend's free testing sender domain
      const fromAddr = process.env.EMAIL_FROM?.trim() || 'imPAWnd Support <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddr,
          to: Array.isArray(to) ? to : [to],
          subject,
          html
        })
      });

      const resendData = await resendRes.json();
      if (!resendRes.ok) {
        const errorDetails = resendData.message || resendData.name || JSON.stringify(resendData);
        throw new Error(`[Resend API Error] ${resendRes.status}: ${errorDetails}`);
      }

      console.log(`[MailerService] Email sent via Resend HTTPS API to ${to} (Message ID: ${resendData.id})`);
      return { messageId: resendData.id };
    }

    // ── 2. Standard Nodemailer SMTP Fallback ──
    const fromUser = (process.env.SMTP_USER || process.env.EMAIL_USER || 'no-reply@impawnd.com').trim();
    const mailOptions = {
      from: `"imPAWnd Support" <${fromUser}>`,
      to,
      subject,
      html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`[MailerService] Email sent successfully via SMTP to ${to} (Message ID: ${info.messageId})`);
    return info;
  } catch (error) {
    const errorMsg = error.message || String(error);
    console.error(`[MailerService] Error sending mail to ${to} using template ${templateName}:`, errorMsg);
    lastMailerError = errorMsg;
    // Suppress error so that auth workflows don't crash if SMTP credentials aren't configured yet
    return null;
  }
}

let lastMailerError = null;

function getLastMailerError() {
  return lastMailerError;
}

/**
 * Send welcome/pending email when a resident registers
 */
async function sendWelcomePendingEmail(email, givenName) {
  const origin = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const verifyUrl = `${origin}/api/auth/verify-email?email=${encodeURIComponent(email)}`;

  return sendMail({
    to: email,
    subject: 'Welcome to imPAWnd — Please Verify Your Email',
    templateName: 'verify-email',
    context: {
      name: givenName,
      email: email,
      verifyUrl: verifyUrl,
      year: new Date().getFullYear().toString()
    }
  });
}

/**
 * Send password reset email with reset link
 */
async function sendResetPasswordEmail(email, givenName, resetUrl) {
  return sendMail({
    to: email,
    subject: 'Reset Your imPAWnd Password',
    templateName: 'reset-password',
    context: {
      name: givenName,
      email: email,
      resetUrl: resetUrl,
      year: new Date().getFullYear().toString()
    }
  });
}

module.exports = {
  sendMail,
  sendWelcomePendingEmail,
  sendResetPasswordEmail,
  getLastMailerError
};

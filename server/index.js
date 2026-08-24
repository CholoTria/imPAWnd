const express = require('express');
const cors = require('cors');
const path = require('path');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));


// ─── Serve Static Frontend Files ─────────────────────────────────────────────
// Serves HTML pages from client/public (e.g. /login.html, /register.html)
app.use(express.static(path.join(__dirname, '../client/public')));

// Serves compiled CSS, JS, and assets from client/src
app.use('/src', express.static(path.join(__dirname, '../client/src')));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    const { supabaseAdmin } = require('./config/supabaseAdmin');

    // Ping Supabase by fetching a single row from a known table
    const { error } = await supabaseAdmin
      .from('users')
      .select('user_id')
      .limit(1);

    if (error && error.code !== 'PGRST116') {
      // PGRST116 = no rows found (acceptable — table exists, just empty)
      return res.status(500).json({
        status: 'error',
        message: 'Supabase connection failed',
        detail: error.message,
      });
    }

    return res.json({
      status: 'ok',
      message: 'Server is running and Supabase is connected ✓',
      supabaseUrl: process.env.SUPABASE_URL,
    });
  } catch (err) {
    return res.status(500).json({
      status: 'error',
      message: err.message,
    });
  }
});

// ─── Realtime / Supabase Public Config ────────────────────────────────────────
app.get('/api/realtime/config', (req, res) => {
  return res.json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ''
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
// Route files will be wired here as modules are developed
app.use('/api/auth',       require('./routes/auth.routes'));
app.use('/api/incidents',  require('./routes/incidents.routes'));
app.use('/api/profiling',  require('./routes/profiling.routes'));
app.use('/api/pound',      require('./routes/pound.routes'));

// Admin endpoints
app.use('/api/admin', require('./routes/admin.routes'));

// Notifications endpoints
app.use('/api/notifications', require('./routes/notification.routes'));

// Reports endpoints
app.use('/api/reports', require('./routes/reports.routes'));
app.use('/api/reports-generation', require('./routes/reportsGeneration.routes'));
// app.use('/api/redemption', require('./routes/redemption.routes'));
// app.use('/api/adoption',   require('./routes/adoption.routes'));
// app.use('/api/routing',    require('./routes/routing.routes'));
// app.use('/api/upload',     require('./routes/upload.routes'));

// ─── Live Database Schema Endpoint for AI ─────────────────────────────────────
app.get('/api/dev/schema', async (req, res) => {
  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({ error: "Missing Supabase URL or Service Role Key in your .env file." });
    }

    // This fetches the live blueprint directly from your Supabase cloud
    const response = await axios.get(`${supabaseUrl}/rest/v1/`, {
      headers: {
        'apikey': serviceRoleKey,
        'Authorization': `Bearer ${serviceRoleKey}`
      }
    });

    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch live schema", details: error.message });
  }
});

// ─── Live Users Endpoint for AI ─────────────────────────────────────────────
app.get('/api/dev/users', async (req, res) => {
  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({ error: "Missing Supabase URL or Service Role Key in your .env file." });
    }

    // Fetch all users from the database
    const response = await axios.get(`${supabaseUrl}/rest/v1/users?select=*`, {
      headers: {
        'apikey': serviceRoleKey,
        'Authorization': `Bearer ${serviceRoleKey}`
      }
    });

    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch users", details: error.message });
  }
});

// Mailer diagnostic test endpoint
app.get('/api/dev/test-mailer', async (req, res) => {
  const to = req.query.to || process.env.SMTP_USER || process.env.EMAIL_USER;
  const transporter = require('./config/mailerConfig');
  const { sendMail, getLastMailerError } = require('./services/mailerService');

  const rawUser = process.env.SMTP_USER || process.env.EMAIL_USER || '';
  const rawPass = process.env.SMTP_APP_PASSWORD || process.env.EMAIL_PASS || '';

  const diagnostic = {
    env: {
      hasBrevoApiKey: Boolean(process.env.BREVO_API_KEY?.trim()),
      hasResendApiKey: Boolean(process.env.RESEND_API_KEY?.trim()),
      hasUser: Boolean(rawUser.trim()),
      userLength: rawUser.trim().length,
      hasPass: Boolean(rawPass.replace(/\s+/g, '')),
      passLength: rawPass.replace(/\s+/g, '').length,
      smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com (default)',
      smtpPort: process.env.SMTP_PORT || '465 (default)',
      smtpSecure: process.env.SMTP_SECURE || 'auto',
      baseUrl: process.env.BASE_URL || 'http://localhost:3000'
    },
    mode: process.env.BREVO_API_KEY?.trim() ? 'Brevo HTTPS API (Port 443)' : (process.env.RESEND_API_KEY?.trim() ? 'Resend HTTPS API (Port 443)' : 'Standard Nodemailer SMTP'),
    verify: null,
    sendResult: null,
    error: null
  };

  const isApiMode = Boolean(process.env.BREVO_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim());
  if (!isApiMode) {
    try {
      await new Promise((resolve, reject) => {
        transporter.verify((err, success) => {
          if (err) reject(err);
          else resolve(success);
        });
      });
      diagnostic.verify = 'SUCCESS - SMTP connection verified';
    } catch (verifyErr) {
      diagnostic.verify = 'FAILED';
      diagnostic.error = `SMTP Verify Error: ${verifyErr.message}`;
      return res.status(500).json(diagnostic);
    }
  } else {
    diagnostic.verify = `SKIPPED - Using ${diagnostic.mode}`;
  }

  if (!to) {
    diagnostic.error = 'No recipient provided. Pass ?to=your_email@gmail.com in URL query parameter.';
    return res.status(400).json(diagnostic);
  }

  try {
    const result = await sendMail({
      to,
      subject: 'imPAWnd Production Mailer Test',
      templateName: 'verify-email',
      context: {
        name: 'Production Tester',
        email: to,
        verifyUrl: `${process.env.BASE_URL || 'http://localhost:3000'}/api/auth/verify-email?email=${encodeURIComponent(to)}`,
        year: new Date().getFullYear().toString()
      }
    });

    if (result) {
      diagnostic.sendResult = `SUCCESS - Message ID: ${result.messageId}`;
      return res.json(diagnostic);
    } else {
      diagnostic.sendResult = 'FAILED';
      diagnostic.error = getLastMailerError() || 'sendMail returned null.';
      return res.status(500).json(diagnostic);
    }
  } catch (sendErr) {
    diagnostic.sendResult = 'FAILED';
    diagnostic.error = `Send Error: ${sendErr.message}`;
    return res.status(500).json(diagnostic);
  }
});

// ─── Catch-all: serve index.html for unknown routes ──────────────────────────
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/public/index.html'));
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`\n🐾 imPAWnd server running at http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health`);
  console.log(`   Schema endpoint: http://localhost:${PORT}/api/dev/schema`);
  console.log(`   Users endpoint: http://localhost:${PORT}/api/dev/users`);
  console.log(`   Mailer test endpoint: http://localhost:${PORT}/api/dev/test-mailer?to=your_email@gmail.com\n`);
});

// Graceful shutdown to release port on Windows / nodemon restarts
function handleShutdown(signal) {
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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

// ─── API Routes ───────────────────────────────────────────────────────────────
// Route files will be wired here as modules are developed
app.use('/api/auth',       require('./routes/auth.routes'));
app.use('/api/admin',      require('./routes/admin.routes'));
// app.use('/api/reports',    require('./routes/reports.routes'));
// app.use('/api/incidents',  require('./routes/incidents.routes'));
// app.use('/api/pound',      require('./routes/profiling.routes'));
// app.use('/api/redemption', require('./routes/redemption.routes'));
// app.use('/api/adoption',   require('./routes/adoption.routes'));
// app.use('/api/routing',    require('./routes/routing.routes'));
// app.use('/api/upload',     require('./routes/upload.routes'));

// ─── Catch-all: serve index.html for unknown routes ──────────────────────────
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/public/index.html'));
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🐾 imPAWnd server running at http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health\n`);
});

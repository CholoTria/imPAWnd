const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Standard Supabase client (uses anon key — respects Row Level Security)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  }
);

// Admin Supabase client (uses service_role key — bypasses Row Level Security)
// Use ONLY for trusted server-side operations (admin tasks, verification, etc.)
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  }
);

module.exports = { supabase, supabaseAdmin };

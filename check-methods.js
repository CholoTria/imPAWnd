const { supabaseAdmin } = require('./server/config/supabaseAdmin');
console.log('Methods:', Object.keys(supabaseAdmin.auth.admin));
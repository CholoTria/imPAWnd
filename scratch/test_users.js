const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

async function run() {
  const { data: users } = await supabaseAdmin.from('users').select('user_id, email, created_at').order('created_at', { ascending: false });
  console.log('Users:', JSON.stringify(users, null, 2));
}
run();

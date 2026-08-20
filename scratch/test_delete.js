const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

async function run() {
  const userId = 'dc1c7598-c6bf-4989-9aa5-726e489893d5';
  
  const { data, error } = await supabaseAdmin.from('notification_recipients').delete().eq('user_id', userId);
  console.log('Delete result:', { data, error });
}
run();

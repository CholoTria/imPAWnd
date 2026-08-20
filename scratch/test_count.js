const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

async function run() {
  const { count: notifCount } = await supabaseAdmin.from('notifications').select('*', { count: 'exact', head: true });
  console.log('Total notifications:', notifCount);

  const { count: recCount } = await supabaseAdmin.from('notification_recipients').select('*', { count: 'exact', head: true });
  console.log('Total recipients:', recCount);
  
  const { count: userCount } = await supabaseAdmin.from('users').select('*', { count: 'exact', head: true });
  console.log('Total users:', userCount);
}
run();

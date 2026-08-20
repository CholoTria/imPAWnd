const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

async function run() {
  const userId = 'dc1c7598-c6bf-4989-9aa5-726e489893d5';
  
  const { data: recs } = await supabaseAdmin.from('notification_recipients').select('*').eq('user_id', userId);
  console.log('Recipients:', JSON.stringify(recs, null, 2));

  if (recs && recs.length > 0) {
    const notifIds = recs.map(r => r.notification_id);
    const { data: notifs } = await supabaseAdmin.from('notifications').select('*').in('notification_id', notifIds);
    console.log('Notifications:', JSON.stringify(notifs, null, 2));
  }
}
run();

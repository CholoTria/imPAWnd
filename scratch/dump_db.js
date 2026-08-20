const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: 'server/.env' });

const supabaseUrl = process.env.SUPABASE_URL || 'YOUR_SUPABASE_URL';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || 'YOUR_SUPABASE_SERVICE_KEY';

const s = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data: notifs } = await s.from('notifications').select('*').order('sent_at', { ascending: false }).limit(10);
  console.log('--- LATEST NOTIFICATIONS ---');
  console.log(JSON.stringify(notifs, null, 2));

  const { data: recs } = await s.from('notification_recipients').select('*').order('notification_id', { ascending: false }).limit(20);
  console.log('\n--- LATEST RECIPIENTS ---');
  console.log(JSON.stringify(recs, null, 2));

  const { data: users } = await s.from('users').select('*').order('created_at', { ascending: false }).limit(5);
  console.log('\n--- LATEST USERS ---');
  console.log(JSON.stringify(users, null, 2));
}

run();

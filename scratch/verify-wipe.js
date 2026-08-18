const { supabaseAdmin } = require('../server/config/supabaseAdmin');

async function verify() {
  const r = await supabaseAdmin.from('reports').select('*', { count: 'exact', head: true });
  const i = await supabaseAdmin.from('incidents').select('*', { count: 'exact', head: true });
  const im = await supabaseAdmin.from('impound_records').select('*', { count: 'exact', head: true });
  const a = await supabaseAdmin.from('animals').select('*', { count: 'exact', head: true });
  const nr = await supabaseAdmin.from('notification_recipients').select('*', { count: 'exact', head: true });
  const n = await supabaseAdmin.from('notifications').select('*', { count: 'exact', head: true });

  console.log('--- Verification Results ---');
  console.log(`Reports count: ${r.count}`);
  console.log(`Incidents count: ${i.count}`);
  console.log(`Impound records count: ${im.count}`);
  console.log(`Animals count: ${a.count}`);
  console.log(`Notification recipients count: ${nr.count}`);
  console.log(`Notifications count: ${n.count}`);
}

verify();

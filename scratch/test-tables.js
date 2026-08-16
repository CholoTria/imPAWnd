const { supabaseAdmin } = require('../server/config/supabaseAdmin');

async function testTables() {
  console.log('Testing connection and checking tables...');
  try {
    // 1. Try querying pound_settings
    const { data: psData, error: psErr } = await supabaseAdmin.from('pound_settings').select('*').limit(1);
    if (psErr) {
      console.log('❌ pound_settings table does not exist or error:', psErr.message);
    } else {
      console.log('✅ pound_settings table exists:', psData);
    }

    // 2. Try querying settings
    const { data: sData, error: sErr } = await supabaseAdmin.from('settings').select('*').limit(1);
    if (sErr) {
      console.log('❌ settings table does not exist or error:', sErr.message);
    } else {
      console.log('✅ settings table exists:', sData);
    }

    // 3. Try querying configurations
    const { data: cData, error: cErr } = await supabaseAdmin.from('configurations').select('*').limit(1);
    if (cErr) {
      console.log('❌ configurations table does not exist or error:', cErr.message);
    } else {
      console.log('✅ configurations table exists:', cData);
    }
  } catch (err) {
    console.error('Unexpected error:', err);
  }
}

testTables();

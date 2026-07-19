const path = require('path');
const { supabaseAdmin } = require(path.join(__dirname, 'server/config/supabaseAdmin'));

async function checkColumns() {
  try {
    const { data: reports, error } = await supabaseAdmin.from('reports').select('*').limit(1);
    if (error) throw error;
    console.log('Report columns:', Object.keys(reports[0] || {}));
  } catch (e) {
    console.error(e);
  }
}

checkColumns();

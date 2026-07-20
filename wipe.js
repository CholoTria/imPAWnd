require('dotenv').config({path: '.env'});
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function wipe() {
  try {
    // Delete reports first since they might reference incidents
    const { error: reportsError } = await supabase.from('reports').delete().neq('report_id', '00000000-0000-0000-0000-000000000000');
    if (reportsError) throw reportsError;
    console.log("✅ Successfully deleted all reports.");

    // Then delete incidents
    const { error: incidentsError } = await supabase.from('incidents').delete().neq('incident_id', '00000000-0000-0000-0000-000000000000');
    if (incidentsError) throw incidentsError;
    console.log("✅ Successfully deleted all incidents.");

  } catch (err) {
    console.error("❌ Error during wipe:", err.message);
  }
}

wipe();

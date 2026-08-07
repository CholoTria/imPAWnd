require('dotenv').config({ path: '.env' });
const { supabaseAdmin } = require('./server/config/supabaseAdmin');

async function wipeAllDatabaseRecords() {
  console.log('\n🧹 Starting full Supabase impound & animal records wipe...\n');

  try {
    // 1. Delete all rows from impound_records (child table)
    const { error: errRecords, count: countRecords } = await supabaseAdmin
      .from('impound_records')
      .delete({ count: 'exact' })
      .neq('impound_id', '00000000-0000-0000-0000-000000000000');

    if (errRecords) {
      console.error('❌ Error wiping impound_records:', errRecords.message);
    } else {
      console.log(`✅ Deleted ${countRecords ?? 0} row(s) from impound_records.`);
    }

    // 2. Delete all rows from animals (parent table)
    const { error: errAnimals, count: countAnimals } = await supabaseAdmin
      .from('animals')
      .delete({ count: 'exact' })
      .neq('animal_id', '00000000-0000-0000-0000-000000000000');

    if (errAnimals) {
      console.error('❌ Error wiping animals:', errAnimals.message);
    } else {
      console.log(`✅ Deleted ${countAnimals ?? 0} row(s) from animals.`);
    }

    console.log('\n✨ Database wipe complete! You can now manually test with clean tables.\n');
  } catch (err) {
    console.error('❌ Unexpected error during database wipe:', err);
  }
}

wipeAllDatabaseRecords();

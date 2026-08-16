require('dotenv').config({path: '.env'});
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

async function wipeAnimals() {
  try {

    // 2. Clear Supabase impound_records and animals tables if connected
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      
      const { error: recErr } = await supabase.from('impound_records').delete().not('animal_id', 'is', null);
      if (recErr) {
        console.warn('⚠️ Supabase impound_records delete notice:', recErr.message);
      } else {
        console.log('✅ Successfully deleted all records from Supabase impound_records table.');
      }

      const { error: animErr } = await supabase.from('animals').delete().not('animal_id', 'is', null);
      if (animErr) {
        console.warn('⚠️ Supabase animals delete notice:', animErr.message);
      } else {
        console.log('✅ Successfully deleted all animals from Supabase animals table.');
      }
    }
  } catch (err) {
    console.error('❌ Error during wipeAnimals:', err.message);
  }
}

wipeAnimals();

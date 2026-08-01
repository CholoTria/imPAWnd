require('dotenv').config({path: '.env'});
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const DATA_FILE_ROOT = path.join(__dirname, 'data/animals_store.json');
const DATA_FILE_SERVER = path.join(__dirname, 'server/data/animals_store.json');

async function wipeAnimals() {
  try {
    // 1. Clear JSON file stores
    if (fs.existsSync(path.dirname(DATA_FILE_ROOT))) {
      fs.writeFileSync(DATA_FILE_ROOT, '[]', 'utf8');
    }
    if (fs.existsSync(path.dirname(DATA_FILE_SERVER))) {
      fs.writeFileSync(DATA_FILE_SERVER, '[]', 'utf8');
    }
    console.log('✅ Cleared all persistent animal store JSON files.');

    // 2. Clear Supabase animals table if connected
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      const { error } = await supabase.from('animals').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) {
        console.warn('⚠️ Supabase animals delete notice:', error.message);
      } else {
        console.log('✅ Successfully deleted all animals from Supabase table.');
      }
    }
  } catch (err) {
    console.error('❌ Error during wipeAnimals:', err.message);
  }
}

wipeAnimals();

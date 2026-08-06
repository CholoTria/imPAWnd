require('dotenv').config({ path: '.env' });
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const DATA_FILE_ROOT = path.join(__dirname, 'data/animals_store.json');
const DATA_FILE_SERVER = path.join(__dirname, 'server/data/animals_store.json');

// Statuses to wipe (delete from records entirely)
const STATUSES_TO_WIPE = [
  'adoptable',
  'redeemable',
  'reclaimable',
  'awaiting_redemption',
  'awaiting_adoption',
  'awaiting',
];

function shouldWipe(status) {
  return STATUSES_TO_WIPE.includes((status || '').toLowerCase().trim());
}

function processJsonFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      console.log(`⏭️  File not found, skipping: ${filePath}`);
      return;
    }

    const raw = fs.readFileSync(filePath, 'utf8');
    let animals = JSON.parse(raw);

    if (!Array.isArray(animals)) {
      console.warn(`⚠️  File is not an array, skipping: ${filePath}`);
      return;
    }

    const before = animals.length;

    // 1. Remove animals whose current status matches the wipe list
    animals = animals.filter(a => !shouldWipe(a.status));

    // 2. Clear impound_records on all remaining animals
    animals = animals.map(a => ({
      ...a,
      impound_records: [],
    }));

    fs.writeFileSync(filePath, JSON.stringify(animals, null, 2), 'utf8');

    const removed = before - animals.length;
    console.log(`✅ ${path.relative(__dirname, filePath)}: removed ${removed} animal(s), cleared impound_records on ${animals.length} remaining.`);
  } catch (err) {
    console.error(`❌ Error processing ${filePath}:`, err.message);
  }
}

async function wipeSupabase() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log('⏭️  Supabase env vars not set, skipping Supabase wipe.');
    return;
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

  // 1. Delete animals matching the wipe statuses from Supabase
  let totalDeleted = 0;
  for (const status of STATUSES_TO_WIPE) {
    const { error, count } = await supabase
      .from('animals')
      .delete({ count: 'exact' })
      .eq('status', status);

    if (error) {
      console.warn(`⚠️  Supabase delete notice for status "${status}":`, error.message);
    } else {
      console.log(`   🗑️  Deleted ${count ?? '?'} animal(s) with status "${status}" from Supabase.`);
      totalDeleted += count ?? 0;
    }
  }
  console.log(`✅ Supabase: ${totalDeleted} animal(s) deleted in total.`);

  // 2. Clear impound_records on all remaining animals in Supabase
  const { error: updateErr, count: updateCount } = await supabase
    .from('animals')
    .update({ impound_records: [] }, { count: 'exact' })
    .neq('id', '00000000-0000-0000-0000-000000000000'); // target all rows

  if (updateErr) {
    console.warn('⚠️  Supabase impound_records clear notice:', updateErr.message);
  } else {
    console.log(`✅ Supabase: cleared impound_records on ${updateCount ?? 'all'} remaining animal(s).`);
  }
}

async function main() {
  console.log('\n🧹 Starting impound data wipe...');
  console.log(`   Statuses targeted: ${STATUSES_TO_WIPE.join(', ')}\n`);

  // Process local JSON stores
  processJsonFile(DATA_FILE_ROOT);
  processJsonFile(DATA_FILE_SERVER);

  // Process Supabase
  await wipeSupabase();

  console.log('\n✅ Impound data wipe complete.\n');
}

main();

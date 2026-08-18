const { supabaseAdmin } = require('./server/config/supabaseAdmin');

async function wipeAllData() {
  console.log('\n🧹 Starting full database data wipe (reports, incidents, animal profiles, notifications)...\n');

  try {
    // 1. Delete all rows from reports (has FK referencing incidents)
    console.log('Deleting reports...');
    const { error: errReports, count: countReports } = await supabaseAdmin
      .from('reports')
      .delete({ count: 'exact' })
      .neq('report_id', '00000000-0000-0000-0000-000000000000');

    if (errReports) {
      console.error('❌ Error wiping reports:', errReports.message);
      return;
    } else {
      console.log(`  ✅ Deleted ${countReports ?? 0} row(s) from reports.`);
    }

    // 2. Delete all rows from incidents
    console.log('Deleting incidents...');
    const { error: errIncidents, count: countIncidents } = await supabaseAdmin
      .from('incidents')
      .delete({ count: 'exact' })
      .neq('incident_id', '00000000-0000-0000-0000-000000000000');

    if (errIncidents) {
      console.error('❌ Error wiping incidents:', errIncidents.message);
      return;
    } else {
      console.log(`  ✅ Deleted ${countIncidents ?? 0} row(s) from incidents.`);
    }

    // 3. Delete all rows from impound_records (has FK referencing animals)
    console.log('Deleting impound_records...');
    const { error: errRecords, count: countRecords } = await supabaseAdmin
      .from('impound_records')
      .delete({ count: 'exact' })
      .neq('impound_id', '00000000-0000-0000-0000-000000000000');

    if (errRecords) {
      console.error('❌ Error wiping impound_records:', errRecords.message);
      return;
    } else {
      console.log(`  ✅ Deleted ${countRecords ?? 0} row(s) from impound_records.`);
    }

    // 4. Delete all rows from animals
    console.log('Deleting animals...');
    const { error: errAnimals, count: countAnimals } = await supabaseAdmin
      .from('animals')
      .delete({ count: 'exact' })
      .neq('animal_id', '00000000-0000-0000-0000-000000000000');

    if (errAnimals) {
      console.error('❌ Error wiping animals:', errAnimals.message);
      return;
    } else {
      console.log(`  ✅ Deleted ${countAnimals ?? 0} row(s) from animals.`);
    }

    // 5. Delete all rows from notification_recipients (has FK referencing notifications)
    console.log('Deleting notification_recipients...');
    const { error: errRecipients, count: countRecipients } = await supabaseAdmin
      .from('notification_recipients')
      .delete({ count: 'exact' })
      .neq('notification_id', '00000000-0000-0000-0000-000000000000');

    if (errRecipients) {
      console.error('❌ Error wiping notification_recipients:', errRecipients.message);
      return;
    } else {
      console.log(`  ✅ Deleted ${countRecipients ?? 0} row(s) from notification_recipients.`);
    }

    // 6. Delete all rows from notifications
    console.log('Deleting notifications...');
    const { error: errNotifs, count: countNotifs } = await supabaseAdmin
      .from('notifications')
      .delete({ count: 'exact' })
      .neq('notification_id', '00000000-0000-0000-0000-000000000000');

    if (errNotifs) {
      console.error('❌ Error wiping notifications:', errNotifs.message);
      return;
    } else {
      console.log(`  ✅ Deleted ${countNotifs ?? 0} row(s) from notifications.`);
    }

    console.log('\n✨ Database wipe completed successfully!\n');
  } catch (err) {
    console.error('❌ Unexpected error during database wipe:', err);
  }
}

wipeAllData();

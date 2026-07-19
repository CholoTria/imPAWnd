const path = require('path');
const { supabaseAdmin } = require(path.join(__dirname, 'server/config/supabaseAdmin'));

async function testIncidentConstraint() {
  try {
    // 1. Fetch a report
    const { data: reports, error: fetchError } = await supabaseAdmin
      .from('reports')
      .select('report_id, status, incident_id')
      .limit(1);

    if (fetchError) throw fetchError;
    if (!reports || reports.length === 0) {
      console.log('No reports found.');
      return;
    }

    const testId = reports[0].report_id;
    const originalStatus = reports[0].status;
    const originalIncidentId = reports[0].incident_id;
    console.log(`Report ID: ${testId}, Status: ${originalStatus}, Incident ID: ${originalIncidentId}`);

    // 2. Create a temporary incident in incidents table
    console.log('Creating a temporary incident...');
    const { data: incident, error: incidentError } = await supabaseAdmin
      .from('incidents')
      .insert({
        status: 'in-progress'
      })
      .select()
      .single();

    if (incidentError) {
      console.error('Failed to create incident:', incidentError);
      return;
    }

    const tempIncidentId = incident.incident_id;
    console.log(`Temporary Incident created with ID: ${tempIncidentId}`);

    // 3. Try to update report status to 'verified' with the incident_id linked
    console.log(`Attempting to update status to 'verified' with incident_id=${tempIncidentId}...`);
    const { data: updatedReport, error: updateError } = await supabaseAdmin
      .from('reports')
      .update({
        status: 'verified',
        incident_id: tempIncidentId
      })
      .eq('report_id', testId)
      .select();

    if (updateError) {
      console.error('❌ Update failed:', updateError.message);
    } else {
      console.log('✅ Update SUCCESS! Report updated:', updatedReport);
    }

    // 4. Cleanup: Restore report status/incident_id and delete the temporary incident
    console.log('Restoring report to original values...');
    await supabaseAdmin
      .from('reports')
      .update({
        status: originalStatus,
        incident_id: originalIncidentId
      })
      .eq('report_id', testId);

    console.log('Deleting temporary incident...');
    await supabaseAdmin
      .from('incidents')
      .delete()
      .eq('incident_id', tempIncidentId);

    console.log('Cleanup completed.');
  } catch (err) {
    console.error('Unhandled exception:', err);
  }
}

testIncidentConstraint();

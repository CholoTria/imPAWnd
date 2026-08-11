const { supabaseAdmin } = require('../config/supabaseAdmin');

// Helper to determine severity based on report type
function getSeverityLevel(reportType) {
  const type = (reportType || '').toLowerCase();
  if (type.includes('rabies') || type.includes('suspicion')) {
    return { text: 'CRITICAL', rank: 4, weight: 4, class: 'badge-critical' };
  }
  if (type.includes('biting') || type.includes('bite') || type.includes('aggression')) {
    return { text: 'HIGH', rank: 3, weight: 3, class: 'badge-high' };
  }
  if (type.includes('chasing') || type.includes('follow')) {
    return { text: 'MEDIUM', rank: 2, weight: 2, class: 'badge-medium' };
  }
  if (type.includes('surrender')) {
    return { text: 'LOW', rank: 1, weight: 1, class: 'badge-low' };
  }
  if (type.includes('loitering')) {
    return { text: 'LOW', rank: 1, weight: 1, class: 'badge-low' };
  }
  return { text: 'LOW', rank: 1, weight: 1, class: 'badge-low' };
}

// Helper to derive incident properties from linked reports
function getIncidentSummary(incident) {
  const reports = incident.reports || [];
  if (reports.length === 0) {
    return {
      severity: { text: 'LOW', rank: 1, class: 'badge-low' },
      barangay: '-',
      location_description: 'No reports linked'
    };
  }

  // Find the highest severity level
  let maxSeverity = { text: 'LOW', rank: 1, class: 'badge-low' };
  reports.forEach(r => {
    const sev = getSeverityLevel(r.report_type);
    if (sev.rank > maxSeverity.rank) {
      maxSeverity = sev;
    }
  });

  // Use the first linked report's location as representative
  const primaryReport = reports[0];
  return {
    severity: maxSeverity,
    barangay: primaryReport.barangay || '-',
    location_description: primaryReport.location_description || '-'
  };
}

/**
 * GET /api/incidents
 * Retrieve a list of incidents with linked reports.
 * Supports status filtering ('active', 'resolved'), dateRange filtering, and pagination.
 */
async function getIncidents(req, res) {
  try {
    const { status, dateRange, page = 1, limit = 10 } = req.query;

    let query = supabaseAdmin
      .from('incidents')
      .select(`
        *,
        reports (
          *,
          user:users (
            given_name,
            last_name,
            email,
            phone_number
          )
        )
      `, { count: 'exact' });

    // Status filter
    if (status === 'active') {
      query = query.eq('status', 'in-progress');
    } else if (status === 'resolved') {
      query = query.in('status', ['accomplished', 'unsuccessful']);
    } else if (status) {
      query = query.eq('status', status);
    }

    // Date range filter
    if (dateRange) {
      const now = new Date();
      let startDate;
      if (dateRange === 'last-24h') {
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      } else if (dateRange === 'last-7d') {
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (dateRange === 'last-30d') {
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }
      if (startDate) {
        query = query.gte('created_at', startDate.toISOString());
      }
    }

    // Order and pagination
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const from = (pageNum - 1) * limitNum;
    const to = from + limitNum - 1;
    query = query.range(from, to).order('created_at', { ascending: false });

    const { data, count, error } = await query;
    if (error) throw error;

    // Enrich incidents with derived summary fields
    const enrichedIncidents = (data || []).map(inc => {
      const summary = getIncidentSummary(inc);
      return {
        ...inc,
        derived: summary
      };
    });

    return res.json({
      incidents: enrichedIncidents,
      total: count,
      page: pageNum,
      limit: limitNum
    });
  } catch (err) {
    console.error('[getIncidents] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve incidents.' });
  }
}

/**
 * GET /api/incidents/:id
 * Retrieve a single incident by ID with all linked reports.
 */
async function getIncidentById(req, res) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Incident ID is required.' });
    }

    const { data: incident, error } = await supabaseAdmin
      .from('incidents')
      .select(`
        *,
        reports (
          *,
          user:users (
            given_name,
            last_name,
            email,
            phone_number
          )
        ),
        verified_by_user:users (
          given_name,
          last_name
        )
      `)
      .eq('incident_id', id)
      .maybeSingle();

    if (error) throw error;
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    const summary = getIncidentSummary(incident);

    return res.json({
      ...incident,
      derived: summary
    });
  } catch (err) {
    console.error('[getIncidentById] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve incident.' });
  }
}

/**
 * PUT /api/incidents/:id/status
 * Update an incident's status. If accomplished/unsuccessful, updates resolved_at.
 */
async function updateIncidentStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!id) {
      return res.status(400).json({ error: 'Incident ID is required.' });
    }

    if (!['in-progress', 'accomplished', 'unsuccessful'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value. Must be in-progress, accomplished, or unsuccessful.' });
    }

    const updates = { status };
    if (status === 'accomplished' || status === 'unsuccessful') {
      updates.resolved_at = new Date().toISOString();
    } else {
      updates.resolved_at = null;
    }

    const { data: incident, error } = await supabaseAdmin
      .from('incidents')
      .update(updates)
      .eq('incident_id', id)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    // Also update any linked reports' status in the reports table
    let reportStatus = status;
    if (status === 'accomplished') reportStatus = 'resolved';
    else if (status === 'in-progress') reportStatus = 'in_progress';
    else if (status === 'unsuccessful') reportStatus = 'unsuccessful';

    const { error: reportsUpdateErr } = await supabaseAdmin
      .from('reports')
      .update({ status: reportStatus })
      .eq('incident_id', id);

    if (reportsUpdateErr) {
      console.error('[updateIncidentStatus] error updating linked reports status:', reportsUpdateErr);
    }

    return res.json({
      message: 'Incident status updated successfully.',
      incident
    });
  } catch (err) {
    console.error('[updateIncidentStatus] error:', err);
    return res.status(500).json({ error: 'Failed to update incident status.' });
  }
}

/**
 * POST /api/incidents/:id/link
 * Link an existing report to an incident.
 */
async function linkReportToIncident(req, res) {
  try {
    const { id: incidentId } = req.params;
    const { reportId } = req.body;

    if (!incidentId || !reportId) {
      return res.status(400).json({ error: 'Incident ID and Report ID are required.' });
    }

    // 1. Verify incident exists and get its status
    const { data: incident, error: incidentErr } = await supabaseAdmin
      .from('incidents')
      .select('incident_id, status')
      .eq('incident_id', incidentId)
      .maybeSingle();

    if (incidentErr || !incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    let reportStatus = 'in_progress';
    if (incident.status === 'accomplished') reportStatus = 'resolved';
    else if (incident.status === 'unsuccessful') reportStatus = 'unsuccessful';
    else if (incident.status === 'in-progress') reportStatus = 'in_progress';

    // 2. Link report and set appropriate status
    const { data: report, error: reportErr } = await supabaseAdmin
      .from('reports')
      .update({ incident_id: incidentId, status: reportStatus })
      .eq('report_id', reportId)
      .select()
      .maybeSingle();

    if (reportErr) throw reportErr;
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    return res.json({
      message: 'Report linked to incident successfully.',
      report
    });
  } catch (err) {
    console.error('[linkReportToIncident] error:', err);
    return res.status(500).json({ error: 'Failed to link report to incident.' });
  }
}

/**
 * GET /api/incidents/public
 * Retrieve sanitized public incident and report marker data for landing page map.
 */
async function getPublicIncidents(req, res) {
  try {
    const { data: incidents, error } = await supabaseAdmin
      .from('incidents')
      .select(`
        incident_id,
        status,
        created_at,
        reports (
          report_id,
          report_type,
          barangay,
          latitude,
          longitude,
          location_description,
          created_at
        )
      `)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;

    // Format pins with valid latitude and longitude
    const pins = [];
    (incidents || []).forEach(inc => {
      const summary = getIncidentSummary(inc);
      (inc.reports || []).forEach(rep => {
        if (rep.latitude && rep.longitude) {
          pins.push({
            incident_id: inc.incident_id,
            status: inc.status,
            report_type: rep.report_type || 'Incident',
            barangay: rep.barangay || summary.barangay || 'Orani',
            location_description: rep.location_description || summary.location_description || '',
            latitude: parseFloat(rep.latitude),
            longitude: parseFloat(rep.longitude),
            severity: summary.severity,
            created_at: rep.created_at || inc.created_at
          });
        }
      });
    });

    return res.json({
      status: 'ok',
      pins
    });
  } catch (err) {
    console.error('[getPublicIncidents] error:', err);
    return res.status(500).json({ error: 'Failed to fetch public map markers.' });
  }
}

module.exports = {
  getIncidents,
  getIncidentById,
  updateIncidentStatus,
  linkReportToIncident,
  getPublicIncidents
};


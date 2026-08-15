const { supabaseAdmin } = require('../config/supabaseAdmin');

const ALL_BARANGAYS = [
  'Apollo', 'Bagong Paraiso', 'Balut', 'Bayan', 'Calero', 
  'Centro I', 'Centro II', 'Dona', 'Kabalutan', 'Kaparangan', 
  'Masantol', 'Maria Fe', 'Mulawin', 'Pag-asa', 'Paking-Carbonero', 
  'Palihan', 'Pantalan Bago', 'Pantalan Luma', 'Parang Parang', 'Puksuan', 
  'Sibul', 'Silahis', 'Tagumpay', 'Tala', 'Talimundoc', 
  'Tapulao', 'Tenejero', 'Tugatog', 'Wawa'
];

/**
 * Helper to retrieve the latest approved/linked report for an incident.
 */
function getLatestReport(reports) {
  if (!reports || !Array.isArray(reports) || reports.length === 0) return null;
  return [...reports].sort((a, b) => {
    const timeA = new Date(a.submitted_at || a.created_at || a.verified_at || 0).getTime();
    const timeB = new Date(b.submitted_at || b.created_at || b.verified_at || 0).getTime();
    if (timeA !== timeB) return timeB - timeA;
    const idA = typeof a.report_id === 'number' ? a.report_id : parseInt(String(a.report_id || 0), 10) || 0;
    const idB = typeof b.report_id === 'number' ? b.report_id : parseInt(String(b.report_id || 0), 10) || 0;
    return idB - idA;
  })[0];
}

/**
 * GET /api/reports-generation/analytics
 * Fetches operational summary statistics, chart datasets, and detail tables
 * connected directly to all database records across the system.
 */
async function getAnalyticsData(req, res) {
  try {
    const { year = 'All', month = 'All', status = 'All' } = req.query;

    let filterStartDate = null;
    let filterEndDate = null;

    if (month && month !== 'All' && year && year !== 'All') {
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      let monthIdx = monthNames.findIndex(m => m.toLowerCase() === month.toLowerCase());
      if (monthIdx !== -1) {
        const selectedYear = parseInt(year, 10) || new Date().getFullYear();
        filterStartDate = new Date(Date.UTC(selectedYear, monthIdx, 1, 0, 0, 0));
        filterEndDate = new Date(Date.UTC(selectedYear, monthIdx + 1, 0, 23, 59, 59));
      }
    }

    // 1. Fetch Reports from Database
    let reportsQuery = supabaseAdmin.from('reports').select('*');
    if (filterStartDate && filterEndDate) {
      reportsQuery = reportsQuery
        .gte('submitted_at', filterStartDate.toISOString())
        .lte('submitted_at', filterEndDate.toISOString());
    }
    // Note: 'status' param is a period label (Ongoing/Completed/All Time) — not a DB filter.
    // Always fetch all records for the date range and aggregate on the server side.
    const { data: rawReports, error: reportsErr } = await reportsQuery;
    if (reportsErr) console.warn('[getAnalyticsData] reports query warning:', reportsErr.message);
    const dbReports = rawReports || [];

    // Fetch user profiles for report submitters
    const userIds = [...new Set(dbReports.map(r => r.user_id).filter(Boolean))];
    let usersMap = {};
    if (userIds.length > 0) {
      const { data: usersData } = await supabaseAdmin
        .from('users')
        .select('user_id, given_name, last_name, email')
        .in('user_id', userIds);
      (usersData || []).forEach(u => { usersMap[u.user_id] = u; });
    }

    // 2. Fetch Incidents from Database
    let incidentsQuery = supabaseAdmin.from('incidents').select('*, reports(*)');
    if (filterStartDate && filterEndDate) {
      incidentsQuery = incidentsQuery
        .gte('created_at', filterStartDate.toISOString())
        .lte('created_at', filterEndDate.toISOString());
    }
    const { data: rawIncidents, error: incidentsErr } = await incidentsQuery;
    if (incidentsErr) console.warn('[getAnalyticsData] incidents query warning:', incidentsErr.message);
    const dbIncidents = rawIncidents || [];

    // 3. Fetch Impound Records & Animals from Database
    let impoundQuery = supabaseAdmin.from('impound_records').select('*');
    if (filterStartDate && filterEndDate) {
      impoundQuery = impoundQuery
        .gte('intake_at', filterStartDate.toISOString())
        .lte('intake_at', filterEndDate.toISOString());
    }
    const { data: rawImpounds, error: impoundErr } = await impoundQuery;
    if (impoundErr) console.warn('[getAnalyticsData] impound query warning:', impoundErr.message);
    const dbImpounds = rawImpounds || [];

    const { data: rawAnimals } = await supabaseAdmin.from('animals').select('*');
    const animalsMap = {};
    (rawAnimals || []).forEach(a => { animalsMap[String(a.animal_id || a.id)] = a; });

    // ─── Aggregating Reports Statistics ─────────────────────────────────
    let totalReports = dbReports.length;
    let verifiedReports = 0;
    let rejectedReports = 0;
    let pendingReports = 0;

    const reportTypes = {
      surrender: 0,
      loitering: 0,
      chasing: 0,
      biting: 0,
      suspicionOfRabies: 0
    };

    const reportsPerBarangayMap = {};
    ALL_BARANGAYS.forEach(b => { reportsPerBarangayMap[b] = 0; });

    dbReports.forEach(r => {
      const st = (r.status || 'pending').toLowerCase();
      if (st === 'verified' || st === 'in_progress' || st === 'approved' || r.incident_id) verifiedReports++;
      else if (st === 'rejected') rejectedReports++;
      else pendingReports++;

      const rt = (r.report_type || '').toLowerCase();
      if (rt.includes('surrender')) reportTypes.surrender++;
      else if (rt.includes('loiter')) reportTypes.loitering++;
      else if (rt.includes('chasing') || rt.includes('chase')) reportTypes.chasing++;
      else if (rt.includes('biting') || rt.includes('bite')) reportTypes.biting++;
      else if (rt.includes('rabies') || rt.includes('suspicion')) reportTypes.suspicionOfRabies++;
      else reportTypes.loitering++;

      if (r.barangay && reportsPerBarangayMap[r.barangay] !== undefined) {
        reportsPerBarangayMap[r.barangay]++;
      }
    });

    // ─── Aggregating Incidents Statistics ───────────────────────────────
    let totalIncidents = dbIncidents.length;
    let resolvedIncidents = 0;
    let unsuccessfulIncidents = 0;
    let inProgressIncidents = 0;

    const incidentsPerBarangayMap = {};
    ALL_BARANGAYS.forEach(b => { incidentsPerBarangayMap[b] = 0; });

    dbIncidents.forEach(inc => {
      const st = (inc.status || 'in-progress').toLowerCase();
      if (['accomplished', 'resolved'].includes(st)) resolvedIncidents++;
      else if (st === 'unsuccessful') unsuccessfulIncidents++;
      else inProgressIncidents++;

      const rep = getLatestReport(inc.reports);
      if (rep && rep.barangay && incidentsPerBarangayMap[rep.barangay] !== undefined) {
        incidentsPerBarangayMap[rep.barangay]++;
      }
    });

    // ─── Aggregating Impound Statistics ─────────────────────────────────
    let totalImpounded = dbImpounds.length;
    let totalDogs = 0;
    let totalCats = 0;

    const animalsCaughtPerBarangayMap = {};
    ALL_BARANGAYS.forEach(b => { animalsCaughtPerBarangayMap[b] = 0; });

    dbImpounds.forEach(imp => {
      const anim = animalsMap[String(imp.animal_id)] || {};
      const type = (anim.type || anim.animal_type || 'Dog').toLowerCase();
      if (type.includes('cat')) totalCats++;
      else totalDogs++;

      const bgy = imp.barangay_caught || anim.barangay || 'Apollo';
      if (animalsCaughtPerBarangayMap[bgy] !== undefined) {
        animalsCaughtPerBarangayMap[bgy]++;
      }
    });

    // ─── Aggregating Resolution Statistics ──────────────────────────────
    let redeemed = 0;
    let adopted = 0;
    let deceased = 0;

    function getResolutionOutcome(statusStr) {
      if (!statusStr) return null;
      const s = statusStr.toLowerCase().trim();
      if (s === 'adopted') return 'adopted';
      if (s === 'redeemed' || s === 'reclaimed' || s === 'claimed') return 'redeemed';
      if (s === 'deceased' || s === 'euthanized') return 'deceased';
      return null;
    }

    dbImpounds.forEach(imp => {
      const outcome = getResolutionOutcome(imp.status);
      if (outcome === 'redeemed') redeemed++;
      else if (outcome === 'adopted') adopted++;
      else if (outcome === 'deceased') deceased++;
    });

    let totalImpoundResolution = redeemed + adopted + deceased;
    let totalStillInPound = Math.max(0, totalImpounded - totalImpoundResolution);

    // ─── Data Tables for Analytics & PDF Exports ──────────────────────
    const reportsTable = dbReports.map(r => {
      const user = usersMap[r.user_id] || {};
      const reporterName = [user.given_name, user.last_name].filter(Boolean).join(' ') || 'Resident';
      const submittedFormatted = r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-US', {
        month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true
      }) : '-';

      const st = (r.status || 'Pending').toLowerCase();
      const statusText = (st === 'verified' || st === 'in_progress' || r.incident_id) ? 'Verified' : (st === 'rejected' ? 'Rejected' : 'Pending');

      return {
        reporterName,
        animalType: r.animal_type || 'Dog',
        noOfAnimals: r.number_of_animal || 1,
        barangay: r.barangay || '-',
        typeOfReport: r.report_type || 'Loitering',
        status: statusText,
        submittedAt: submittedFormatted
      };
    });

    const incidentsTable = dbIncidents.map(inc => {
      const rep = getLatestReport(inc.reports) || {};
      const verifiedFormatted = inc.created_at || inc.verified_at ? new Date(inc.created_at || inc.verified_at).toLocaleString('en-US', {
        month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true
      }) : '-';
      const resolvedFormatted = inc.resolved_at ? new Date(inc.resolved_at).toLocaleString('en-US', {
        month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true
      }) : '-';

      const st = (inc.status || 'In-Progress').toLowerCase();
      const formattedStatus = (st === 'accomplished' || st === 'resolved') ? 'Resolved' : (st === 'unsuccessful' ? 'Unsuccessful' : 'In-Progress');

      return {
        severity: inc.severity || 'Medium',
        verifiedAt: verifiedFormatted,
        barangay: rep.barangay || '-',
        status: formattedStatus,
        resolvedAt: resolvedFormatted
      };
    });

    function cleanNum(val, fallback = '1') {
      if (!val) return String(fallback);
      const d = String(val).replace(/[^0-9]/g, '');
      return d ? String(parseInt(d, 10)) : String(val).trim();
    }

    const impoundTable = dbImpounds.map((imp, idx) => {
      const anim = animalsMap[String(imp.animal_id)] || {};
      const intakeFormatted = imp.intake_at ? new Date(imp.intake_at).toLocaleString('en-US', {
        month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true
      }) : '-';

      return {
        animalType: anim.type || anim.animal_type || 'Dog',
        breed: anim.breed || 'Aspin',
        dogCatNo: cleanNum(imp.dog_cat_no || anim.dog_cat_no || anim.tag_no, idx + 1),
        cageNo: imp.cage_no || '1',
        barangayCaught: imp.barangay_caught || anim.barangay || '-',
        intakeAt: intakeFormatted
      };
    });

    const resolutionTable = dbImpounds
      .filter(imp => getResolutionOutcome(imp.status) !== null)
      .map((imp, idx) => {
        const anim = animalsMap[String(imp.animal_id)] || {};
        const resolvedFormatted = imp.resolved_at ? new Date(imp.resolved_at).toLocaleString('en-US', {
          month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true
        }) : '-';

        const outcome = getResolutionOutcome(imp.status);
        const statusTitle = outcome === 'adopted' ? 'Adopted' : (outcome === 'deceased' ? 'Deceased' : 'Redeemed');

        return {
          claimantName: imp.claimant_name || 'Resident',
          claimantNumber: imp.claimant_number || '-',
          dogCatNo: cleanNum(imp.dog_cat_no || anim.dog_cat_no || anim.tag_no, idx + 1),
          cageNo: imp.cage_no || '1',
          status: statusTitle,
          resolvedAt: resolvedFormatted
        };
      });

    return res.json({
      success: true,
      filter: { year, month, status },
      summaryTitle: `Operational Summary ${month !== 'All' ? 'for ' + month.toUpperCase() : 'Overview'} ${year !== 'All' ? year : ''}`,
      reports: {
        total: totalReports,
        verified: verifiedReports,
        rejected: rejectedReports,
        pending: pendingReports,
        types: reportTypes,
        perBarangay: ALL_BARANGAYS.map(b => ({ barangay: b, count: reportsPerBarangayMap[b] || 0 }))
      },
      incidents: {
        total: totalIncidents,
        resolved: resolvedIncidents,
        unsuccessful: unsuccessfulIncidents,
        inProgress: inProgressIncidents,
        perBarangay: ALL_BARANGAYS.map(b => ({ barangay: b, count: incidentsPerBarangayMap[b] || 0 }))
      },
      impound: {
        total: totalImpounded,
        dogs: totalDogs,
        cats: totalCats,
        perBarangay: ALL_BARANGAYS.map(b => ({ barangay: b, count: animalsCaughtPerBarangayMap[b] || 0 }))
      },
      resolution: {
        totalResolution: totalImpoundResolution,
        redeemed,
        adopted,
        deceased,
        stillInPound: totalStillInPound
      },
      tables: {
        reportsTable,
        incidentsTable,
        impoundTable,
        resolutionTable
      }
    });

  } catch (err) {
    console.error('[getAnalyticsData] error:', err);
    return res.status(500).json({ error: 'Failed to generate analytics data.' });
  }
}

module.exports = {
  getAnalyticsData
};

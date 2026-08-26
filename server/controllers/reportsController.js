const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadReportImage } = require('../services/cloudinaryService');
const { getPoundStatusHelper } = require('./poundController');
const { capitalizeFirst, formatCapitalizedReason } = require('../utils/textFormatter');

/**
 * POST /api/reports/submit
 * Handles submission of a new stray animal report from a resident.
 */
async function submitReport(req, res) {
  try {
    // 0. Check if stray reporting is currently on hold / frozen
    const freezeInfo = await getPoundStatusHelper();
    if (freezeInfo.isFrozen) {
      return res.status(403).json({
        error: 'Stray reporting is currently on hold.',
        message: freezeInfo.reason || 'Reporting is temporarily paused due to pound capacity limits.',
        isFrozen: true,
        reason: freezeInfo.reason
      });
    }

    // 0b. Check if resident account is currently suspended
    if (req.user && req.user.account_status === 'Suspended') {
      return res.status(403).json({
        error: 'Account Suspended',
        message: 'Your account is currently suspended and cannot submit stray animal reports. Please check your profile for details.',
        isSuspended: true
      });
    }

    // 0c. Check if resident ID is unverified (email verification is NOT required)
    if (req.user && !req.user.id_verified) {
      return res.status(403).json({
        error: 'ID Verification Required',
        message: 'Your valid ID verification is pending or unverified. An approved valid ID is required to submit stray animal reports.',
        isUnverified: true,
        email_verified: !!req.user.email_verified,
        id_verified: false
      });
    }

    const {
      animal_type,
      number_of_animal,
      report_type,
      reason,
      location_description,
      last_seen,
      usual_time_seen,
      barangay,
      latitude,
      longitude,
      breed,
      primary_color,
    } = req.body;

    // Validate required fields
    if (!animal_type || !animal_type.trim() || !report_type || !report_type.trim()) {
      return res.status(400).json({ error: 'Animal Type and Type of Report are required.' });
    }

    // Require photo attachment for stray animal reports
    if (!req.file) {
      return res.status(400).json({
        error: 'Photo Required',
        message: 'A photo of the stray animal is required to submit a report.'
      });
    }

    // Process photo upload via Cloudinary
    let pictureUrl = null;
    try {
      pictureUrl = await uploadReportImage(req.file.buffer);
    } catch (err) {
      console.error('[submitReport] Cloudinary upload error:', err);
      return res.status(500).json({
        error: 'Image Upload Failed',
        message: 'Failed to upload report photo to Cloudinary: ' + (err.message || 'Please try again or select a different image file.')
      });
    }

    // Format capitalized fields
    const formattedReasonText = reason ? capitalizeFirst(reason.trim()) : '';
    let finalReason = formattedReasonText;
    if (breed && breed.trim()) {
      finalReason = `[Breed: ${capitalizeFirst(breed.trim())}] ${formattedReasonText}`.trim();
    }

    const formattedColor = primary_color ? capitalizeFirst(primary_color.trim()) : null;
    const formattedLocationDesc = location_description ? capitalizeFirst(location_description.trim()) : null;
    const formattedUsualTime = usual_time_seen ? capitalizeFirst(usual_time_seen.trim()) : null;
    const formattedAnimalType = capitalizeFirst((animal_type || 'Dog').trim());
    const formattedReportType = capitalizeFirst((report_type || 'Loitering').trim());

    // Parse values
    const parsedLat = latitude ? parseFloat(latitude) : null;
    const parsedLng = longitude ? parseFloat(longitude) : null;
    const numAnimals = number_of_animal ? parseInt(number_of_animal, 10) : 1;

    // Normalize barangay if necessary
    let finalBarangay = (barangay || '').trim() || null;
    if (finalBarangay) {
      if (finalBarangay.toLowerCase() === 'dona') {
        finalBarangay = 'Doña';
      } else if (/^bayan(\s*\(poblacion\))?$/i.test(finalBarangay)) {
        finalBarangay = 'Bayan';
      }
    } else {
      return res.status(400).json({ error: 'A valid Barangay location inside Orani is required to submit a stray animal report.' });
    }

    let formattedLastSeen = null;
    if (last_seen) {
      const d = new Date(last_seen);
      if (!isNaN(d.getTime())) {
        if (d > new Date()) {
          return res.status(400).json({
            error: 'Invalid Last Seen Date',
            message: 'Last seen timestamp cannot be in the future. Please select the current time or an earlier date/time.'
          });
        }
        formattedLastSeen = d.toISOString();
      } else {
        formattedLastSeen = last_seen;
      }
    }

    // Insert report record in the database
    const { data, error } = await supabaseAdmin
      .from('reports')
      .insert({
        user_id: req.user.user_id, // Attached by authMiddleware
        animal_type: formattedAnimalType,
        number_of_animal: numAnimals,
        report_type: formattedReportType,
        reason: finalReason,
        color: formattedColor,
        location_description: formattedLocationDesc,
        last_seen: formattedLastSeen || null,
        usual_time_seen: formattedUsualTime,
        barangay: finalBarangay,
        latitude: parsedLat,
        longitude: parsedLng,
        picture_url: pictureUrl,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      console.error('[submitReport] Supabase error:', error);
      throw error;
    }

    return res.status(201).json({
      message: 'Report submitted successfully.',
      report: data,
    });
  } catch (err) {
    console.error('[submitReport] Unhandled error:', err);
    return res.status(500).json({ error: err.message || 'An unexpected error occurred.' });
  }
}

/**
 * GET /api/reports/my-reports
 * Returns reports submitted by the authenticated resident.
 */
async function getMyReports(req, res) {
  try {
    const userId = req.user.user_id;
    const { status, date_range } = req.query;

    let query = supabaseAdmin
      .from('reports')
      .select('*, incidents(status)')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false });

    if (date_range && date_range !== 'all') {
      const now = new Date();
      let pastMs = 0;
      if (date_range === '7days') pastMs = 7 * 24 * 60 * 60 * 1000;
      else if (date_range === '30days') pastMs = 30 * 24 * 60 * 60 * 1000;
      else if (date_range === '90days') pastMs = 90 * 24 * 60 * 60 * 1000;

      if (pastMs > 0) {
        const pastDate = new Date(now.getTime() - pastMs);
        query = query.gte('submitted_at', pastDate.toISOString());
      }
    }

    const { data, error } = await query;

    if (error) {
      console.error('[getMyReports] Supabase error:', error);
      throw error;
    }

    let mappedReports = (data || []).map(r => {
      let rawStatus = (r.status || 'pending').toLowerCase().trim();
      const incidentStatus = (r.incidents?.status || '').toLowerCase().trim();

      let effectiveStatus = rawStatus;

      if (rawStatus === 'awaiting_redemption' || rawStatus === 'awaiting redemption') {
        effectiveStatus = 'awaiting_redemption';
      } else if (rawStatus === 'awaiting_adoption' || rawStatus === 'awaiting adoption') {
        effectiveStatus = 'awaiting_adoption';
      } else if (incidentStatus === 'accomplished' || incidentStatus === 'resolved') {
        effectiveStatus = 'resolved';
      } else if (incidentStatus === 'unsuccessful') {
        effectiveStatus = 'unsuccessful';
      } else if (incidentStatus === 'in-progress' || incidentStatus === 'in_progress') {
        effectiveStatus = 'in_progress';
      } else if (effectiveStatus === 'pending' && r.incident_id) {
        effectiveStatus = 'in_progress';
      } else if (effectiveStatus === 'in-progress' || effectiveStatus === 'in progress') {
        effectiveStatus = 'in_progress';
      }

      const { incidents, ...cleanReport } = r;
      return {
        ...cleanReport,
        animal_type: cleanReport.animal_type ? capitalizeFirst(cleanReport.animal_type) : 'Dog',
        report_type: cleanReport.report_type ? capitalizeFirst(cleanReport.report_type) : 'Loitering',
        color: cleanReport.color ? capitalizeFirst(cleanReport.color) : null,
        reason: cleanReport.reason ? formatCapitalizedReason(cleanReport.reason) : null,
        location_description: cleanReport.location_description ? capitalizeFirst(cleanReport.location_description) : null,
        usual_time_seen: cleanReport.usual_time_seen ? capitalizeFirst(cleanReport.usual_time_seen) : null,
        status: effectiveStatus
      };
    });

    if (status && status !== 'all') {
      const reqStatus = (status || '').toLowerCase().trim();
      mappedReports = mappedReports.filter(r => {
        const curStatus = (r.status || '').toLowerCase().trim();
        if (reqStatus === 'in_progress' || reqStatus === 'in-progress' || reqStatus === 'in progress') {
          return curStatus === 'in_progress' || curStatus === 'in-progress' || curStatus === 'in progress';
        }
        return curStatus === reqStatus;
      });
    }

    return res.status(200).json({ reports: mappedReports });
  } catch (err) {
    console.error('[getMyReports] Unhandled error:', err);
    return res.status(500).json({ error: err.message || 'Failed to fetch user reports.' });
  }
}

module.exports = { submitReport, getMyReports };


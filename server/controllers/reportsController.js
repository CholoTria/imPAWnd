const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadReportImage } = require('../services/cloudinaryService');

/**
 * POST /api/reports/submit
 * Handles submission of a new stray animal report from a resident.
 */
async function submitReport(req, res) {
  try {
    const {
      animal_type,
      number_of_animal,
      report_type,
      reason,
      location_description,
      last_seen,
      usual_time_seen,
      location_source,
      barangay,
      latitude,
      longitude,
      breed,
      primary_color,
    } = req.body;

    // Validate required fields
    if (!animal_type || !report_type || !location_source) {
      return res.status(400).json({ error: 'Animal Type, Type of Report, and Location Source are required.' });
    }

    // Process photo upload if exists
    let pictureUrl = null;
    if (req.file) {
      try {
        pictureUrl = await uploadReportImage(req.file.buffer);
      } catch (err) {
        console.error('[submitReport] Cloudinary upload error:', err);
        return res.status(500).json({ error: 'Failed to upload report photo.' });
      }
    }

    // Construct final reason to store breed & primary color if provided
    let finalReason = reason || '';
    if (breed || primary_color) {
      const details = [];
      if (breed) details.push(`Breed: ${breed}`);
      if (primary_color) details.push(`Color: ${primary_color}`);
      finalReason = `[${details.join(', ')}] ${finalReason}`;
    }

    // Parse values
    const parsedLat = latitude ? parseFloat(latitude) : null;
    const parsedLng = longitude ? parseFloat(longitude) : null;
    const numAnimals = number_of_animal ? parseInt(number_of_animal, 10) : 1;

    // Insert report record in the database
    const { data, error } = await supabaseAdmin
      .from('reports')
      .insert({
        user_id: req.user.user_id, // Attached by authMiddleware
        animal_type,
        number_of_animal: numAnimals,
        report_type: report_type,
        reason: finalReason,
        location_description: location_description || null,
        last_seen: last_seen || null,
        usual_time_seen: usual_time_seen || null,
        location_source: location_source,
        barangay: barangay || null,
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

module.exports = { submitReport };

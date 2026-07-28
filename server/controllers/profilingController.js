const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadAnimalProfileImage, uploadProofImage } = require('../services/cloudinaryService');

// Fallback in-memory storage if database table is not provisioned yet
const inMemoryAnimals = [];

/**
 * GET /api/profiling/residents
 * Retrieve list of registered resident accounts matching search for autocomplete suggestion.
 */
async function searchResidents(req, res) {
  try {
    const { q } = req.query;
    let query = supabaseAdmin
      .from('users')
      .select('user_id, given_name, middle_name, last_name, phone_number, role')
      .eq('role', 'Resident');

    if (q) {
      const searchTerm = `%${q.trim()}%`;
      query = query.or(`given_name.ilike.${searchTerm},last_name.ilike.${searchTerm}`);
    }

    const { data, error } = await query.limit(10);
    if (error) throw error;

    const residents = (data || []).map(u => ({
      name: [u.given_name, u.middle_name, u.last_name].filter(Boolean).join(' '),
      phone: u.phone_number || ''
    }));

    return res.json({ success: true, residents });
  } catch (err) {
    console.error('[searchResidents] error:', err);
    return res.status(500).json({ error: 'Failed to search residents.' });
  }
}

/**
 * GET /api/profiling/animals
 * Retrieve list of all profiled impounded animals.
 */
async function getAnimals(req, res) {
  try {
    const { status, type, search } = req.query;
    const { data, error } = await supabaseAdmin.from('animals').select('*').order('created_at', { ascending: false });
    
    if (error) {
      // Table doesn't exist yet in Supabase schema, return in-memory list
      return res.json({ success: true, animals: inMemoryAnimals });
    }

    return res.json({ success: true, animals: data || [] });
  } catch (err) {
    console.error('[getAnimals] fallback to in-memory:', err);
    return res.json({ success: true, animals: inMemoryAnimals });
  }
}

/**
 * POST /api/profiling/animals
 * Create a new animal profile (Intake) and upload photo to Cloudinary animal profile bucket.
 */
async function createAnimal(req, res) {
  try {
    const { tag_no, animal_type, breed, primary_color, sex, characteristics, status } = req.body;

    if (!tag_no || !animal_type) {
      return res.status(400).json({ error: 'Tag number and animal type are required.' });
    }

    let photoUrl = null;
    if (req.file) {
      try {
        photoUrl = await uploadAnimalProfileImage(req.file.buffer);
      } catch (err) {
        console.error('[createAnimal] Cloudinary upload error:', err);
        return res.status(500).json({ error: 'Failed to upload animal photo to Cloudinary.' });
      }
    }

    const newAnimal = {
      id: `anim-${Date.now()}`,
      tag_no,
      animal_type: animal_type || 'Dog',
      breed: breed || 'Unknown',
      primary_color: primary_color || 'Unknown',
      sex: sex || 'Unknown',
      characteristics: characteristics || '',
      status: status || 'reclaimable',
      photo_url: photoUrl,
      impound_records: [],
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from('animals')
      .insert({
        tag_no,
        animal_type: animal_type || 'Dog',
        breed: breed || 'Unknown',
        primary_color: primary_color || 'Unknown',
        sex: sex || 'Unknown',
        characteristics: characteristics || '',
        status: status || 'reclaimable',
        photo_url: photoUrl,
        impound_records: [],
      })
      .select()
      .single();

    if (error) {
      console.warn('[createAnimal] Database error, storing in server memory:', error.message);
      inMemoryAnimals.unshift(newAnimal);
      return res.status(201).json({ success: true, animal: newAnimal });
    }

    return res.status(201).json({ success: true, animal: data });
  } catch (err) {
    console.error('[createAnimal] error:', err);
    return res.status(500).json({ error: 'Failed to save animal profile.' });
  }
}

/**
 * PATCH /api/profiling/animals/:id
 * Update status of an animal profile (e.g. redeemed, adopted, deceased).
 */
async function updateAnimalStatus(req, res) {
  try {
    const { id } = req.params;
    const { status, owner_name, owner_number } = req.body;

    const allowedStatuses = ['reclaimable', 'adoptable', 'redeemed', 'adopted', 'deceased'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    // Fetch existing animal record to handle history archiving on re-impounding
    let existingAnimal = null;
    try {
      const { data: fetchExisting } = await supabaseAdmin.from('animals').select('*').eq('id', id).single();
      if (fetchExisting) existingAnimal = fetchExisting;
    } catch (e) {
      // Supabase query error fallback
    }
    if (!existingAnimal) {
      existingAnimal = inMemoryAnimals.find(a => String(a.id) === String(id));
    }

    // Upload proof image to Cloudinary if provided
    let proofUrl = null;
    if (req.file) {
      try {
        proofUrl = await uploadProofImage(req.file.buffer);
      } catch (err) {
        console.error('[updateAnimalStatus] Cloudinary proof upload error:', err);
      }
    }

    const isResolvedStatus = ['redeemed', 'adopted', 'deceased'].includes(status);
    const resolvedAtTimestamp = isResolvedStatus ? new Date().toISOString() : null;

    let impoundRecords = Array.isArray(existingAnimal?.impound_records) ? [...existingAnimal.impound_records] : [];

    const wasResolved = ['redeemed', 'adopted', 'deceased'].includes(existingAnimal?.status);
    const nowActive = ['reclaimable', 'adoptable'].includes(status);

    // Archive previous resolved record when re-impounding
    if (wasResolved && nowActive && existingAnimal) {
      const recordNum = impoundRecords.length + 1;
      impoundRecords.push({
        id: `#IMPND ${recordNum}`,
        status: (existingAnimal.status || 'REDEEMED').toUpperCase(),
        intakeDate: existingAnimal.created_at ? new Date(existingAnimal.created_at).toLocaleString() : '-',
        resolvedAt: existingAnimal.resolved_at ? new Date(existingAnimal.resolved_at).toLocaleString() : '-',
        owner: existingAnimal.owner_name || '-',
        ownerNumber: existingAnimal.owner_number || '-',
        proofSrc: existingAnimal.proof_url || ''
      });
    }

    const updatePayload = {
      status,
      owner_name: owner_name || (existingAnimal ? existingAnimal.owner_name : null),
      owner_number: owner_number || (existingAnimal ? existingAnimal.owner_number : null),
      resolved_at: resolvedAtTimestamp,
      impound_records: impoundRecords
    };
    if (proofUrl) updatePayload.proof_url = proofUrl;

    // Try updating in Supabase
    const { data, error } = await supabaseAdmin
      .from('animals')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      // Fallback: update in-memory array
      const idx = inMemoryAnimals.findIndex(a => String(a.id) === String(id));
      if (idx !== -1) {
        inMemoryAnimals[idx].status = status;
        if (owner_name) inMemoryAnimals[idx].owner_name = owner_name;
        if (owner_number) inMemoryAnimals[idx].owner_number = owner_number;
        if (proofUrl) inMemoryAnimals[idx].proof_url = proofUrl;
        inMemoryAnimals[idx].resolved_at = resolvedAtTimestamp;
        inMemoryAnimals[idx].impound_records = impoundRecords;
        return res.json({ success: true, animal: inMemoryAnimals[idx] });
      }
      return res.status(404).json({ error: 'Animal not found.' });
    }

    return res.json({ success: true, animal: data });
  } catch (err) {
    console.error('[updateAnimalStatus] error:', err);
    return res.status(500).json({ error: 'Failed to update animal status.' });
  }
}

module.exports = { getAnimals, createAnimal, searchResidents, updateAnimalStatus };

const fs = require('fs');
const path = require('path');
const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadAnimalProfileImage, uploadProofImage } = require('../services/cloudinaryService');

// Persistent JSON file fallback path so data persists across server restarts
const DATA_FILE = path.join(__dirname, '../../data/animals_store.json');

function loadPersistentAnimals() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const loaded = JSON.parse(raw);
      if (Array.isArray(loaded)) {
        return loaded;
      }
    }
  } catch (err) {
    console.error('Error reading animals_store.json:', err);
  }
  // Return empty array if file doesn't exist or is invalid
  savePersistentAnimals([]);
  return [];
}

function savePersistentAnimals(animals) {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(animals, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing animals_store.json:', err);
  }
}

let inMemoryAnimals = loadPersistentAnimals();

/**
 * GET /api/profiling/residents
 * Retrieve list of registered resident accounts matching search for autocomplete suggestion.
 */
async function searchResidents(req, res) {
  try {
    const { q } = req.query;
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('user_id, given_name, middle_name, last_name, email, phone_number, role, barangay, house_number, street, sex');

    if (error) console.error('[searchResidents] Supabase query notice:', error);

    let usersList = (data || [])
      .filter(u => {
        const r = (u.role || '').toLowerCase();
        return r === 'resident' || r === 'user' || !u.role;
      })
      .map(u => {
        const parts = [u.given_name, u.middle_name, u.last_name].filter(Boolean);
        const fullName = parts.join(' ').trim() || u.email || '';
        const streetVal = [u.house_number, u.street].filter(Boolean).join(' ').trim();
        const bgyVal = (u.barangay || '').trim();
        
        let fullAddrParts = [];
        if (streetVal) fullAddrParts.push(streetVal);
        if (bgyVal && !streetVal.toLowerCase().includes(bgyVal.toLowerCase())) fullAddrParts.push(bgyVal);
        if (!fullAddrParts.join(' ').toLowerCase().includes('bataan')) fullAddrParts.push('Orani, Bataan');

        const addr = fullAddrParts.join(', ');
        return {
          name: fullName,
          phone: u.phone_number || u.email || '',
          email: u.email || '',
          address: addr,
          sex: u.sex || ''
        };
      }).filter(u => u.name.length > 0);

    let results = usersList;
    if (q && q.trim()) {
      const searchTerms = q.trim().toLowerCase().split(/\s+/);
      results = usersList.filter(u => {
        const nameLower = u.name.toLowerCase();
        const emailLower = u.email.toLowerCase();
        const phoneLower = u.phone.toLowerCase();
        return searchTerms.every(term => 
          nameLower.includes(term) || emailLower.includes(term) || phoneLower.includes(term)
        );
      });
    }

    return res.json({ success: true, residents: results.slice(0, 15) });
  } catch (err) {
    console.error('[searchResidents] error:', err);
    return res.status(500).json({ error: 'Failed to search residents.' });
  }
}

/**
 * Helper to transition redeemable/reclaimable animals to adoptable after 3 days.
 */
function applyThreeDayStatusTransition(animalsList) {
  if (!Array.isArray(animalsList)) return { list: [], changed: false };
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  let changed = false;

  const list = animalsList.map(animal => {
    const s = (animal.status || '').toLowerCase();
    const refDate = animal.intake_date || animal.created_at;
    if ((s === 'reclaimable' || s === 'redeemable') && refDate) {
      const intakeTime = new Date(refDate).getTime();
      if (!isNaN(intakeTime) && (now - intakeTime) >= THREE_DAYS_MS) {
        animal.status = 'adoptable';
        changed = true;
      }
    }
    return animal;
  });

  return { list, changed };
}

/**
 * GET /api/profiling/animals
 * Retrieve list of all profiled impounded animals.
 */
async function getAnimals(req, res) {
  try {
    const { status, type, search } = req.query;
    const { data, error } = await supabaseAdmin.from('animals').select('*').order('created_at', { ascending: false });
    
    let animalsList = [];
    if (error || !data || data.length === 0) {
      animalsList = loadPersistentAnimals();
    } else {
      animalsList = data;
    }

    const { list, changed } = applyThreeDayStatusTransition(animalsList);
    animalsList = list;

    if (changed) {
      const persistent = loadPersistentAnimals();
      persistent.forEach(p => {
        const match = animalsList.find(al => String(al.id) === String(p.id));
        if (match) p.status = match.status;
      });
      savePersistentAnimals(persistent);

      animalsList.forEach(animal => {
        if (animal.status === 'adoptable' && animal.id) {
          supabaseAdmin
            .from('animals')
            .update({ status: 'adoptable' })
            .eq('id', animal.id)
            .then(() => {})
            .catch(() => {});
        }
      });
    }

    return res.json({ success: true, animals: animalsList });
  } catch (err) {
    console.error('[getAnimals] fallback to in-memory:', err);
    let persistent = loadPersistentAnimals();
    const { list, changed } = applyThreeDayStatusTransition(persistent);
    if (changed) savePersistentAnimals(list);
    return res.json({ success: true, animals: list });
  }
}

/**
 * POST /api/profiling/animals
 * Create a new animal profile (Intake) and upload photo to Cloudinary animal profile bucket.
 */
async function createAnimal(req, res) {
  try {
    const { tag_no, animal_type, breed, primary_color, sex, characteristics, status, barangay, barangay_caught, cage_no, dog_cat_no } = req.body;

    if (!tag_no || !animal_type) {
      return res.status(400).json({ error: 'Tag number and animal type are required.' });
    }

    let photoUrl = null;
    if (req.file) {
      try {
        photoUrl = await uploadAnimalProfileImage(req.file.buffer);
      } catch (err) {
        console.warn('[createAnimal] Cloudinary upload error, using Data URL fallback:', err.message);
        const mime = req.file.mimetype || 'image/jpeg';
        photoUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
      }
    }

    const bgy = barangay_caught || barangay || 'Centro I';
    const nowIso = new Date().toISOString();
    const newAnimal = {
      id: `anim-${Date.now()}`,
      tag_no,
      animal_type: animal_type || 'Dog',
      breed: breed || 'Unknown',
      primary_color: primary_color || 'Unknown',
      sex: sex || 'Unknown',
      characteristics: characteristics || '',
      status: status || 'reclaimable',
      barangay: bgy,
      barangay_caught: bgy,
      cage_no: cage_no || '1',
      dog_cat_no: dog_cat_no || tag_no,
      photo_url: photoUrl,
      impound_records: [],
      created_at: nowIso,
      intake_date: nowIso,
    };

    // Save to persistent file storage
    inMemoryAnimals = loadPersistentAnimals();
    inMemoryAnimals.unshift(newAnimal);
    savePersistentAnimals(inMemoryAnimals);

    try {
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
          barangay: bgy,
          barangay_caught: bgy,
          cage_no: cage_no || '1',
          dog_cat_no: dog_cat_no || tag_no,
          photo_url: photoUrl,
          impound_records: [],
          created_at: nowIso,
          intake_date: nowIso,
        })
        .select()
        .single();

      if (!error && data) {
        return res.status(201).json({ success: true, animal: data });
      }
    } catch (e) {
      // Supabase insert fallback
    }

    return res.status(201).json({ success: true, animal: newAnimal });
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
    const { status, owner_name, owner_number, cancel_impound, barangay, barangay_caught, cage_no, tag_no, dog_cat_no } = req.body;

    inMemoryAnimals = loadPersistentAnimals();
    let existingAnimal = inMemoryAnimals.find(a => String(a.id) === String(id));

    if (!existingAnimal) {
      try {
        const { data: fetchExisting } = await supabaseAdmin.from('animals').select('*').eq('id', id).single();
        if (fetchExisting) existingAnimal = fetchExisting;
      } catch (e) {
        // Supabase query error fallback
      }
    }

    if (cancel_impound || status === 'cancel_impound') {
      let impoundRecords = Array.isArray(existingAnimal?.impound_records) ? [...existingAnimal.impound_records] : [];
      if (impoundRecords.length > 0) {
        const lastRec = impoundRecords.pop();
        const restoredStatus = (lastRec.status || 'REDEEMED').toLowerCase();
        const restoredOwner = (lastRec.owner && lastRec.owner !== '-') ? lastRec.owner : null;
        const restoredPhone = (lastRec.ownerNumber && lastRec.ownerNumber !== '-') ? lastRec.ownerNumber : null;
        const restoredProof = lastRec.proofSrc || null;
        const restoredResolved = (lastRec.resolvedAt && lastRec.resolvedAt !== '-') ? lastRec.resolvedAt : null;
        const restoredIntake = (lastRec.intakeDate && lastRec.intakeDate !== '-') ? lastRec.intakeDate : existingAnimal.intake_date;
        const restoredBarangay = (lastRec.barangay && lastRec.barangay !== '-') ? lastRec.barangay : existingAnimal.barangay;
        const restoredCage = (lastRec.cage_no && lastRec.cage_no !== '-') ? lastRec.cage_no : existingAnimal.cage_no;
        const restoredDogCatNo = (lastRec.dog_cat_no && lastRec.dog_cat_no !== '-') ? lastRec.dog_cat_no : existingAnimal.dog_cat_no;

        const updatePayload = {
          status: restoredStatus,
          owner_name: restoredOwner,
          owner_number: restoredPhone,
          proof_url: restoredProof,
          resolved_at: restoredResolved,
          intake_date: restoredIntake,
          barangay: restoredBarangay,
          barangay_caught: restoredBarangay,
          cage_no: restoredCage,
          dog_cat_no: restoredDogCatNo,
          impound_records: impoundRecords
        };

        const idx = inMemoryAnimals.findIndex(a => String(a.id) === String(id));
        if (idx !== -1) {
          inMemoryAnimals[idx] = { ...inMemoryAnimals[idx], ...updatePayload };
        }
        savePersistentAnimals(inMemoryAnimals);

        try {
          const { data, error } = await supabaseAdmin
            .from('animals')
            .update(updatePayload)
            .eq('id', id)
            .select()
            .single();
          if (!error && data) return res.json({ success: true, animal: data });
        } catch (e) {}

        const updatedItem = inMemoryAnimals.find(a => String(a.id) === String(id)) || existingAnimal;
        return res.json({ success: true, animal: updatedItem });
      } else {
        return res.status(400).json({ error: 'No impound records to cancel.' });
      }
    }

    const allowedStatuses = ['reclaimable', 'adoptable', 'redeemed', 'adopted', 'deceased', 'awaiting_redemption', 'awaiting_adoption'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    // Upload proof image to Cloudinary if provided
    let proofUrl = null;
    if (req.file) {
      try {
        proofUrl = await uploadProofImage(req.file.buffer);
      } catch (err) {
        console.warn('[updateAnimalStatus] Cloudinary proof upload error, using Data URL fallback:', err.message);
        const mime = req.file.mimetype || 'image/jpeg';
        proofUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
      }
    }

    const isResolvedStatus = ['redeemed', 'adopted', 'deceased'].includes(status);
    const resolvedAtTimestamp = isResolvedStatus ? new Date().toISOString() : null;

    let impoundRecords = Array.isArray(existingAnimal?.impound_records) ? [...existingAnimal.impound_records] : [];

    const prevStatus = (existingAnimal?.status || '').toLowerCase();
    const targetStatus = (status || '').toLowerCase();
    const wasResolved = ['redeemed', 'adopted', 'deceased', 'awaiting_redemption', 'awaiting_adoption'].includes(prevStatus);
    const nowActive = ['reclaimable', 'redeemable', 'adoptable'].includes(targetStatus);

    const origCreatedAt = existingAnimal ? existingAnimal.created_at : new Date().toISOString();
    let currentIntakeDate = req.body.intake_date || (existingAnimal ? (existingAnimal.intake_date || existingAnimal.created_at) : new Date().toISOString());

    // Archive previous resolved record when re-impounding and update intake_date to current time
    if (wasResolved && nowActive && existingAnimal) {
      const recordNum = impoundRecords.length + 1;
      const prevIntake = existingAnimal.intake_date || existingAnimal.created_at;
      impoundRecords.push({
        id: `#IMPND ${recordNum}`,
        status: (existingAnimal.status || 'REDEEMED').toUpperCase(),
        intakeDate: prevIntake ? new Date(prevIntake).toLocaleString() : '-',
        resolvedAt: existingAnimal.resolved_at ? new Date(existingAnimal.resolved_at).toLocaleString() : '-',
        owner: existingAnimal.owner_name || '-',
        ownerNumber: existingAnimal.owner_number || '-',
        proofSrc: existingAnimal.proof_url || '',
        barangay: existingAnimal.barangay_caught || existingAnimal.barangay || '-',
        cage_no: existingAnimal.cage_no || '-',
        dog_cat_no: existingAnimal.dog_cat_no || '-'
      });

      // Update intake date to current time for the new impound session (created_at remains original)
      currentIntakeDate = new Date().toISOString();
    }

    const newBarangay = barangay || barangay_caught || (existingAnimal ? (existingAnimal.barangay_caught || existingAnimal.barangay) : null);
    const newCageNo = cage_no || (existingAnimal ? existingAnimal.cage_no : null);
    const newDogCatNo = dog_cat_no || tag_no || (existingAnimal ? (existingAnimal.dog_cat_no || existingAnimal.tag_no) : null);

    const updatePayload = {
      status,
      created_at: origCreatedAt,
      intake_date: currentIntakeDate,
      barangay: newBarangay,
      barangay_caught: newBarangay,
      cage_no: newCageNo,
      dog_cat_no: newDogCatNo,
      owner_name: (wasResolved && nowActive) ? null : (owner_name || (existingAnimal ? existingAnimal.owner_name : null)),
      owner_number: (wasResolved && nowActive) ? null : (owner_number || (existingAnimal ? existingAnimal.owner_number : null)),
      resolved_at: resolvedAtTimestamp,
      impound_records: impoundRecords
    };
    if (wasResolved && nowActive) {
      updatePayload.proof_url = null;
    } else if (proofUrl) {
      updatePayload.proof_url = proofUrl;
    }

    // Update persistent file storage
    const idx = inMemoryAnimals.findIndex(a => String(a.id) === String(id));
    if (idx !== -1) {
      inMemoryAnimals[idx].status = status;
      inMemoryAnimals[idx].created_at = origCreatedAt;
      inMemoryAnimals[idx].intake_date = currentIntakeDate;
      if (newBarangay) {
        inMemoryAnimals[idx].barangay = newBarangay;
        inMemoryAnimals[idx].barangay_caught = newBarangay;
      }
      if (newCageNo) inMemoryAnimals[idx].cage_no = newCageNo;
      if (newDogCatNo) inMemoryAnimals[idx].dog_cat_no = newDogCatNo;
      if (wasResolved && nowActive) {
        inMemoryAnimals[idx].owner_name = null;
        inMemoryAnimals[idx].owner_number = null;
        inMemoryAnimals[idx].proof_url = null;
      } else {
        if (owner_name) inMemoryAnimals[idx].owner_name = owner_name;
        if (owner_number) inMemoryAnimals[idx].owner_number = owner_number;
        if (proofUrl) inMemoryAnimals[idx].proof_url = proofUrl;
      }
      inMemoryAnimals[idx].resolved_at = resolvedAtTimestamp;
      inMemoryAnimals[idx].impound_records = impoundRecords;
    } else if (existingAnimal) {
      const updated = { ...existingAnimal, ...updatePayload };
      inMemoryAnimals.unshift(updated);
    }
    savePersistentAnimals(inMemoryAnimals);

    // Try updating in Supabase
    try {
      const { data, error } = await supabaseAdmin
        .from('animals')
        .update(updatePayload)
        .eq('id', id)
        .select()
        .single();

      if (!error && data) return res.json({ success: true, animal: data });
    } catch (e) {
      // Supabase write error fallback
    }

    const updatedItem = inMemoryAnimals.find(a => String(a.id) === String(id)) || existingAnimal;
    return res.json({ success: true, animal: updatedItem });
  } catch (err) {
    console.error('[updateAnimalStatus] error:', err);
    return res.status(500).json({ error: 'Failed to update animal status.' });
  }
}

module.exports = { getAnimals, createAnimal, searchResidents, updateAnimalStatus };

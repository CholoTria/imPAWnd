const fs = require('fs');
const path = require('path');
const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadAnimalProfileImage, uploadProofImage } = require('../services/cloudinaryService');

// Persistent JSON file fallback path so data persists across server restarts
const DATA_FILE = path.join(__dirname, '../data/animals_store.json');

const INITIAL_SEED_ANIMALS = [
  {
    id: 'anim-seed-1',
    tag_no: '#PAW - 0001',
    dog_cat_no: '01',
    cage_no: '01',
    breed: 'GOLDEN RETRIEVER MIX',
    animal_type: 'Dog',
    sex: 'Male',
    primary_color: 'Light Brown',
    characteristics: 'Large, has a collar named (Max), well maintained, and has a visible scratch in his nose.',
    status: 'reclaimable',
    photo_url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=800&q=80',
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    impound_records: []
  },
  {
    id: 'anim-seed-2',
    tag_no: '#PAW - 0002',
    dog_cat_no: '02',
    cage_no: '02',
    breed: 'GERMAN SHEPHERD',
    animal_type: 'Dog',
    sex: 'Female',
    primary_color: 'Black & Brown',
    characteristics: 'Large, has a collar named (Cerberus), and has a chipped ear.',
    status: 'deceased',
    photo_url: 'https://images.unsplash.com/photo-1589941013453-ec89f33b5e95?auto=format&fit=crop&w=800&q=80',
    created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
    impound_records: []
  },
  {
    id: 'anim-seed-3',
    tag_no: '#PAW - 0003',
    dog_cat_no: '03',
    cage_no: '03',
    breed: 'JACK RUSSELL TERRIER',
    animal_type: 'Dog',
    sex: 'Female',
    primary_color: 'Brown & White',
    characteristics: 'Small, has a collar named (Luna), and has a curled tail.',
    status: 'adopted',
    photo_url: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=800&q=80',
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
    impound_records: []
  },
  {
    id: 'anim-seed-4',
    tag_no: '#PAW - 0004',
    dog_cat_no: '04',
    cage_no: '04',
    breed: 'PUSPIN',
    animal_type: 'Cat',
    sex: 'Male',
    primary_color: 'Black, Brown, & White',
    characteristics: 'Tilapia fur print, medium in size, has a small tail, and has a belly pouch.',
    status: 'redeemed',
    photo_url: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=800&q=80',
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    impound_records: []
  },
  {
    id: 'anim-seed-5',
    tag_no: '#PAW - 0005',
    dog_cat_no: '05',
    cage_no: '05',
    breed: 'SPHYNX',
    animal_type: 'Cat',
    sex: 'Female',
    primary_color: 'Black & White',
    characteristics: 'Tuxedo fur print, large eyes, awkward smile, and fat.',
    status: 'adoptable',
    photo_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&w=800&q=80',
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
    impound_records: []
  }
];

function loadPersistentAnimals() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const loaded = JSON.parse(raw);
      if (Array.isArray(loaded) && loaded.length > 0) {
        return loaded;
      }
    }
  } catch (err) {
    console.error('Error reading animals_store.json:', err);
  }
  // Initialize with seed animals if file doesn't exist or is empty
  savePersistentAnimals(INITIAL_SEED_ANIMALS);
  return INITIAL_SEED_ANIMALS;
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
    
    if (error || !data || data.length === 0) {
      const persistent = loadPersistentAnimals();
      return res.json({ success: true, animals: persistent });
    }

    return res.json({ success: true, animals: data });
  } catch (err) {
    console.error('[getAnimals] fallback to in-memory:', err);
    const persistent = loadPersistentAnimals();
    return res.json({ success: true, animals: persistent });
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
        console.warn('[createAnimal] Cloudinary upload error, using Data URL fallback:', err.message);
        const mime = req.file.mimetype || 'image/jpeg';
        photoUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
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
          photo_url: photoUrl,
          impound_records: [],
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
    const { status, owner_name, owner_number } = req.body;

    const allowedStatuses = ['reclaimable', 'adoptable', 'redeemed', 'adopted', 'deceased'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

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

    // Update persistent file storage
    const idx = inMemoryAnimals.findIndex(a => String(a.id) === String(id));
    if (idx !== -1) {
      inMemoryAnimals[idx].status = status;
      if (owner_name) inMemoryAnimals[idx].owner_name = owner_name;
      if (owner_number) inMemoryAnimals[idx].owner_number = owner_number;
      if (proofUrl) inMemoryAnimals[idx].proof_url = proofUrl;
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

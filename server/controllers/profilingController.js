const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadAnimalProfileImage, uploadProofImage } = require('../services/cloudinaryService');
const { capitalizeFirst } = require('../utils/textFormatter');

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
          id: u.user_id,
          user_id: u.user_id,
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
    if (['reclaimable', 'redeemable', 'impounded', 'unclaimed'].includes(s) && refDate) {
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
 * Retrieve list of all profiled impounded animals directly from Supabase.
 */
async function getAnimals(req, res) {
  try {
    const { data: animalsData, error: animalsErr } = await supabaseAdmin
      .from('animals')
      .select('*')
      .order('created_at', { ascending: false });

    if (animalsErr) {
      console.error('[getAnimals] Supabase error:', animalsErr.message);
      return res.status(500).json({ error: 'Failed to fetch animals from database.' });
    }

    const { data: recordsData, error: recordsErr } = await supabaseAdmin
      .from('impound_records')
      .select('*')
      .order('intake_at', { ascending: true });

    if (recordsErr) {
      console.error('[getAnimals] impound_records error:', recordsErr.message);
    }

    // Group impound records by animal_id
    const recordsByAnimal = {};
    if (recordsData) {
      recordsData.forEach(rec => {
        const key = String(rec.animal_id);
        if (!recordsByAnimal[key]) recordsByAnimal[key] = [];
        recordsByAnimal[key].push(rec);
      });
    }

    let animalsList = (animalsData || []).map(animal => {
      const animId = String(animal.animal_id || animal.id);
      const allRecs = recordsByAnimal[animId] || [];
      const activeRec = allRecs.length > 0 ? allRecs[allRecs.length - 1] : null;

      // Format historical impound records for modal history view
      const historyRecs = allRecs.slice(0, -1).map((rec, idx) => ({
        id: `#IMPND ${idx + 1}`,
        status: (rec.status || 'REDEEMED').toUpperCase(),
        intakeDate: rec.intake_at ? new Date(rec.intake_at).toLocaleString() : '-',
        resolvedAt: rec.resolved_at ? new Date(rec.resolved_at).toLocaleString() : '-',
        owner: rec.claimant_name || '-',
        ownerNumber: rec.claimant_number || '-',
        proofSrc: rec.proof_of_adoption_redemption || '',
        barangay: rec.barangay_caught || '-',
        cage_no: rec.cage_no || '-',
        dog_cat_no: rec.dog_cat_no || '-'
      }));

      const rawDogCatNo = activeRec?.dog_cat_no || animal.dog_cat_no || animal.tag_no || animId;
      const rawCageNo = activeRec?.cage_no || animal.cage_no || rawDogCatNo;
      const formattedTag = formatTagNo(animal.tag_no || rawDogCatNo, animId);

      return {
        id: animId,
        animal_id: animId,
        tag_no: formattedTag,
        dog_cat_no: activeRec?.dog_cat_no || rawDogCatNo,
        animal_type: (animal.type || animal.animal_type) ? capitalizeFirst(animal.type || animal.animal_type) : 'Dog',
        type: (animal.type || animal.animal_type) ? capitalizeFirst(animal.type || animal.animal_type) : 'Dog',
        breed: animal.breed ? capitalizeFirst(animal.breed) : 'Unknown',
        primary_color: animal.primary_color ? capitalizeFirst(animal.primary_color) : 'Unknown',
        sex: animal.sex ? capitalizeFirst(animal.sex) : 'Unknown',
        characteristics: (animal.unique_characteristics || animal.characteristics) ? capitalizeFirst(animal.unique_characteristics || animal.characteristics) : '',
        photo_url: animal.picture_of_animal || animal.photo_url || null,
        status: (activeRec?.status || animal.status || 'redeemable').toLowerCase(),
        barangay: activeRec?.barangay_caught || animal.barangay || animal.barangay_caught || 'Centro I',
        barangay_caught: activeRec?.barangay_caught || animal.barangay_caught || animal.barangay || 'Centro I',
        cage_no: rawCageNo,
        intake_date: activeRec?.intake_at || animal.intake_date || animal.created_at,
        resolved_at: activeRec?.resolved_at || animal.resolved_at || null,
        proof_url: activeRec?.proof_of_adoption_redemption || animal.proof_url || null,
        owner_name: activeRec?.claimant_name || animal.owner_name || null,
        owner_number: activeRec?.claimant_number || animal.owner_number || null,
        claimant_user_id: activeRec?.claimant_user_id || animal.claimant_user_id || animal.owner_user_id || null,
        owner_user_id: activeRec?.claimant_user_id || animal.claimant_user_id || animal.owner_user_id || null,
        submitted_by: activeRec?.submitted_by || null,
        impound_records: historyRecs,
        created_at: animal.created_at
      };
    });

    const { list, changed } = applyThreeDayStatusTransition(animalsList);
    animalsList = list;

    if (changed) {
      // Update Supabase for items transitioned to adoptable
      animalsList.forEach(animal => {
        if (animal.status === 'adoptable' && animal.id) {
          supabaseAdmin
            .from('impound_records')
            .update({ status: 'Adoptable' })
            .eq('animal_id', animal.id)
            .then(() => {})
            .catch(() => {});
        }
      });
    }

    return res.json({ success: true, animals: animalsList });
  } catch (err) {
    console.error('[getAnimals] error:', err);
    return res.status(500).json({ error: 'Failed to fetch animals.' });
  }
}

/**
 * POST /api/profiling/animals
 * Create a new animal profile (Intake) directly in Supabase database.
 */
async function createAnimal(req, res) {
  try {
    const { tag_no, animal_type, breed, primary_color, sex, characteristics, status, barangay, barangay_caught, cage_no, dog_cat_no } = req.body;

    if (!tag_no && !dog_cat_no) {
      return res.status(400).json({ error: 'Tag / Dog Cat number and animal type are required.' });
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
    const tagVal = tag_no || dog_cat_no;
    const saveDogCatNo = dog_cat_no || (tag_no ? String(tag_no).replace(/[^0-9]/g, '') : null) || tagVal || '1';
    const saveCageNo = cage_no || saveDogCatNo;
    const nowIso = new Date().toISOString();
    const targetStatus = formatStatusForDb(status || 'Redeemable');

    const formattedColor = primary_color ? capitalizeFirst(primary_color.trim()) : 'Unknown';
    const formattedCharacteristics = characteristics ? capitalizeFirst(characteristics.trim()) : '';
    const formattedBreed = breed ? capitalizeFirst(breed.trim()) : 'Unknown';
    const formattedType = animal_type ? capitalizeFirst(animal_type.trim()) : 'Dog';
    const formattedSex = sex ? capitalizeFirst(sex.trim()) : 'Unknown';

    // 1. Insert into Master `animals` Table
    const { data: insertedAnim, error: animErr } = await supabaseAdmin
      .from('animals')
      .insert({
        type: formattedType,
        sex: formattedSex,
        breed: formattedBreed,
        primary_color: formattedColor,
        unique_characteristics: formattedCharacteristics,
        picture_of_animal: photoUrl
      })
      .select()
      .single();

    if (animErr || !insertedAnim) {
      console.error('[createAnimal] Supabase animals insert error:', animErr);
      return res.status(500).json({ error: animErr ? animErr.message : 'Failed to insert animal profile into database.' });
    }

    const animId = insertedAnim.animal_id || insertedAnim.id;
    const animCreatedAt = insertedAnim.created_at || nowIso;
    const finalPhotoUrl = photoUrl;

    // 2. Insert NEW active record into Transactional `impound_records` Table
    const submittingUserId = req.user ? req.user.user_id : 'Caretaker';
    const isResidentSubmitter = req.user && (req.user.role || '').toLowerCase() === 'resident';
    const residentFullName = req.user ? [req.user.given_name, req.user.middle_name, req.user.last_name].filter(Boolean).join(' ') : null;
    const explicitClaimantName = req.body.claimant_name || req.body.owner_name || (isResidentSubmitter ? residentFullName : null);
    const explicitClaimantPhone = req.body.claimant_number || req.body.owner_number || (isResidentSubmitter ? (req.user.phone_number || null) : null);
    const explicitClaimantUserId = req.body.claimant_user_id || req.body.owner_user_id || (isResidentSubmitter ? req.user.user_id : null);

    const { data: insertedRecord, error: recErr } = await supabaseAdmin
      .from('impound_records')
      .insert({
        animal_id: animId,
        dog_cat_no: saveDogCatNo,
        cage_no: saveCageNo,
        barangay_caught: bgy,
        submitted_by: submittingUserId,
        claimant_user_id: explicitClaimantUserId,
        claimant_name: explicitClaimantName,
        claimant_number: explicitClaimantPhone,
        status: targetStatus,
        intake_at: nowIso
      })
      .select()
      .single();

    if (recErr) {
      console.error('[createAnimal] Supabase impound_records insert error:', recErr);
    }


    const finalItem = {
      id: String(animId),
      animal_id: String(animId),
      tag_no: formatTagNo(saveDogCatNo, animId),
      dog_cat_no: saveDogCatNo,
      animal_type: animal_type || 'Dog',
      type: animal_type || 'Dog',
      breed: breed || 'Unknown',
      primary_color: primary_color || 'Unknown',
      sex: sex || 'Unknown',
      characteristics: characteristics || '',
      photo_url: finalPhotoUrl || photoUrl,
      status: (status || 'Redeemable').toLowerCase(),
      barangay: bgy,
      barangay_caught: bgy,
      cage_no: cage_no || null,
      intake_date: nowIso,
      created_at: animCreatedAt,
      impound_records: []
    };

    // Trigger automatic notification for Resident Owner when an animal is impounded
    try {
      const { createNotificationHelper } = require('./notificationController');
      const rawId = String(animId || '').trim();
      const prefixId = rawId.includes('-') ? rawId.split('-')[0].trim() : (rawId || '1');
      const displayTag = `(#PAW-${prefixId})`;

      const searchName = explicitClaimantName || '';
      const searchPhone = explicitClaimantPhone || '';
      const searchUserId = explicitClaimantUserId || null;

      let targetResidentIds = [];
      if (searchUserId) {
        targetResidentIds.push(searchUserId);
      }

      if (searchName || searchPhone) {
        const { data: matchedUsers } = await supabaseAdmin
          .from('users')
          .select('user_id, given_name, last_name, phone_number, role');
        
        const residents = (matchedUsers || []).filter(u => {
          const r = (u.role || '').toLowerCase();
          return !r.includes('admin') && !r.includes('caretaker');
        });

        residents.forEach(u => {
          const fullName = `${u.given_name || ''} ${u.last_name || ''}`.toLowerCase().trim();
          const phoneDigits = (u.phone_number || '').replace(/[^0-9]/g, '');
          const searchPhoneDigits = (searchPhone || '').replace(/[^0-9]/g, '');

          const nameMatched = searchName && (
            fullName.includes(searchName.toLowerCase().trim()) ||
            searchName.toLowerCase().trim().includes(fullName)
          );
          const phoneMatched = searchPhoneDigits && phoneDigits && (
            phoneDigits.endsWith(searchPhoneDigits) || searchPhoneDigits.endsWith(phoneDigits)
          );

          if (nameMatched || phoneMatched) {
            targetResidentIds.push(u.user_id);
          }
        });
      }

      targetResidentIds = [...new Set(targetResidentIds.filter(Boolean))];

      // ONLY send notification if the resident owner has an account on the system
      if (targetResidentIds.length > 0) {
        await createNotificationHelper({
          title: `${displayTag} Has Been Impounded!`,
          body: `One of your pets, ${displayTag}, has been impounded! Please check the pound monitoring for the steps to redeem your animal. If this is not your pet, please give us a call immediately at 09123456789.`,
          type: 'Pound Updates',
          image_url: finalPhotoUrl || photoUrl || null,
          recipientUserIds: targetResidentIds
        });
      }
    } catch (notifErr) {
      console.warn('[createAnimal] Notification trigger warning:', notifErr.message);
    }

    return res.status(201).json({ success: true, animal: finalItem });
  } catch (err) {
    console.error('[createAnimal] error:', err);
    return res.status(500).json({ error: 'Failed to save animal profile.' });
  }
}

/**
 * Helper to format animal tag numbers using UUID prefix before first dash (e.g., #PAW-20f022b3).
 */
function formatTagNo(rawTag, fallbackId = '') {
  const idStr = String(fallbackId || rawTag || '').trim();
  if (idStr && idStr.includes('-')) {
    const prefix = idStr.split('-')[0].trim();
    if (prefix && prefix.toLowerCase() !== '#paw' && prefix.toLowerCase() !== 'paw') {
      return `#PAW-${prefix}`;
    }
  }
  if (rawTag) {
    const rawStr = String(rawTag).trim();
    if (rawStr.includes('-')) {
      const parts = rawStr.split('-');
      if (parts[0].trim().toLowerCase() === '#paw' || parts[0].trim().toLowerCase() === 'paw') {
        const afterPaw = parts.slice(1).join('-').trim();
        const sub = afterPaw.includes('-') ? afterPaw.split('-')[0].trim() : afterPaw;
        return `#PAW-${sub}`;
      }
      return `#PAW-${parts[0].trim()}`;
    }
    return rawStr.startsWith('#') ? rawStr : `#PAW-${rawStr}`;
  }
  return idStr ? `#PAW-${idStr}` : '#PAW-Unknown';
}

/**
 * Helper to format status strings for Supabase database check constraints.
 */
function formatStatusForDb(status) {
  if (!status) return 'Redeemable';
  const s = status.toLowerCase().trim();
  if (s === 'awaiting_redemption' || s === 'awaiting redemption') return 'awaiting_redemption';
  if (s === 'awaiting_adoption' || s === 'awaiting adoption') return 'awaiting_adoption';
  if (s === 'reclaimable' || s === 'redeemable') return 'Redeemable';
  if (s === 'adoptable') return 'Adoptable';
  if (s === 'redeemed') return 'Redeemed';
  if (s === 'adopted') return 'Adopted';
  if (s === 'deceased') return 'Deceased';
  return status;
}

/**
 * PATCH /api/profiling/animals/:id
 * Update status of an animal profile directly in Supabase database.
 */
async function updateAnimalStatus(req, res) {
  try {
    // Restrict animal status updates to Caretakers, Admins, and Super Admins
    if (req.user && req.user.role === 'Resident') {
      return res.status(403).json({ error: 'Unauthorized: Residents cannot change animal status.' });
    }

    const { id } = req.params;

    const { 
      status, 
      owner_name, 
      owner_number, 
      claimant_name, 
      claimant_number, 
      owner_user_id, 
      claimant_user_id, 
      cancel_impound, 
      barangay, 
      barangay_caught, 
      cage_no, 
      tag_no, 
      dog_cat_no 
    } = req.body;

    const hasExplicitClaimantUserId = (claimant_user_id !== undefined || owner_user_id !== undefined);
    const resolvedClaimantUserId = hasExplicitClaimantUserId ? (claimant_user_id || owner_user_id || null) : undefined;

    const hasExplicitClaimantName = (claimant_name !== undefined || owner_name !== undefined);
    const resolvedClaimantName = hasExplicitClaimantName ? (claimant_name || owner_name || null) : undefined;

    const hasExplicitClaimantNumber = (claimant_number !== undefined || owner_number !== undefined);
    const resolvedClaimantNumber = hasExplicitClaimantNumber ? (claimant_number || owner_number || null) : undefined;

    // Fetch existing animal record from Supabase
    const { data: existingAnimal, error: fetchErr } = await supabaseAdmin
      .from('animals')
      .select('*')
      .eq('animal_id', id)
      .single();

    if (fetchErr && !existingAnimal) {
      console.error('[updateAnimalStatus] Fetch notice:', fetchErr.message);
    }

    // --- CANCEL IMPOUND LOGIC ---
    if (cancel_impound || status === 'cancel_impound') {
      const { data: recs } = await supabaseAdmin
        .from('impound_records')
        .select('*')
        .eq('animal_id', id)
        .order('intake_at', { ascending: false });

      if (recs && recs.length > 0) {
        const targetRec = recs[0];
        const searchName = targetRec.claimant_name || '';
        const searchPhone = targetRec.claimant_number || '';
        const searchUserId = targetRec.claimant_user_id || null;

        let targetResidentIds = [];
        if (searchUserId) {
          targetResidentIds.push(searchUserId);
        }

        if (searchName || searchPhone) {
          const { data: matchedUsers } = await supabaseAdmin
            .from('users')
            .select('user_id, given_name, last_name, phone_number, role');
          
          const residents = (matchedUsers || []).filter(u => {
            const r = (u.role || '').toLowerCase();
            return !r.includes('admin') && !r.includes('caretaker');
          });

          residents.forEach(u => {
            const fullName = `${u.given_name || ''} ${u.last_name || ''}`.toLowerCase().trim();
            const phoneDigits = (u.phone_number || '').replace(/[^0-9]/g, '');
            const searchPhoneDigits = (searchPhone || '').replace(/[^0-9]/g, '');

            const nameMatched = searchName && (
              fullName.includes(searchName.toLowerCase().trim()) ||
              searchName.toLowerCase().trim().includes(fullName)
            );
            const phoneMatched = searchPhoneDigits && phoneDigits && (
              phoneDigits.endsWith(searchPhoneDigits) || searchPhoneDigits.endsWith(phoneDigits)
            );

            if (nameMatched || phoneMatched) {
              targetResidentIds.push(u.user_id);
            }
          });
        }

        targetResidentIds = [...new Set(targetResidentIds.filter(Boolean))];

        // Send automatic notification ONLY if resident owner account exists on system
        if (targetResidentIds.length > 0) {
          try {
            const { createNotificationHelper } = require('./notificationController');
            const rawId = String(id || '').trim();
            const prefixId = rawId.includes('-') ? rawId.split('-')[0].trim() : (rawId || '1');
            const displayTag = `(#PAW-${prefixId})`;

            await createNotificationHelper({
              title: `${displayTag} Impounding Cancelled`,
              body: `Sorry for the inconvenience! We mistook your pet, ${displayTag}, as an impounded animal. The impounding process has been cancelled and resolved.`,
              type: 'Pound Updates',
              recipientUserIds: targetResidentIds
            });
          } catch (notifErr) {
            console.warn('[cancel_impound] Notification trigger warning:', notifErr.message);
          }
        }

        // Delete latest active impound record row
        const { error: delErr } = await supabaseAdmin
          .from('impound_records')
          .delete()
          .eq('impound_id', targetRec.impound_id);

        if (delErr) {
          console.error('[cancel_impound] Delete error:', delErr);
          return res.status(500).json({ error: 'Failed to cancel impounding record.' });
        }
      }

      // Fetch remaining records to determine reverted state
      const { data: remainingRecs } = await supabaseAdmin
        .from('impound_records')
        .select('*')
        .eq('animal_id', id)
        .order('intake_at', { ascending: false });

      if (!remainingRecs || remainingRecs.length === 0) {
        // If all impound records were cancelled, remove master animal record to avoid orphaned rows
        await supabaseAdmin
          .from('animals')
          .delete()
          .eq('animal_id', id);

        return res.json({
          success: true,
          cancelled: true,
          message: 'Impounding cancelled successfully.',
          animal: null
        });
      }

      const activeRec = remainingRecs[0];
      const { data: updatedAnim } = await supabaseAdmin
        .from('animals')
        .select('*')
        .eq('animal_id', id)
        .single();

      const formattedTag = formatTagNo(activeRec.dog_cat_no || updatedAnim?.animal_id, id);

      const finalItem = {
        id: String(id),
        animal_id: String(id),
        tag_no: formattedTag,
        dog_cat_no: formattedTag,
        animal_type: updatedAnim?.type || 'Dog',
        type: updatedAnim?.type || 'Dog',
        breed: updatedAnim?.breed || 'Unknown',
        primary_color: updatedAnim?.primary_color || 'Unknown',
        sex: updatedAnim?.sex || 'Unknown',
        characteristics: updatedAnim?.unique_characteristics || '',
        photo_url: updatedAnim?.picture_of_animal,
        status: (activeRec.status || 'Redeemable').toLowerCase(),
        barangay: activeRec.barangay_caught || 'Centro I',
        barangay_caught: activeRec.barangay_caught || 'Centro I',
        cage_no: activeRec.cage_no || null,
        intake_date: activeRec.intake_at,
        created_at: updatedAnim?.created_at,
        owner_name: activeRec.claimant_name || null,
        owner_number: activeRec.claimant_number || null,
        proof_url: activeRec.proof_of_adoption_redemption || null,
        resolved_at: activeRec.resolved_at || null,
        impound_records: remainingRecs
      };

      return res.json({
        success: true,
        message: 'Impounding cancelled successfully.',
        animal: finalItem
      });
    }

    const allowedStatuses = ['reclaimable', 'adoptable', 'redeemed', 'adopted', 'deceased', 'awaiting_redemption', 'awaiting_adoption', 'redeemable'];
    if (!status || !allowedStatuses.includes(status.toLowerCase())) {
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

    const targetStatus = (status || '').toLowerCase();
    const dbStatus = formatStatusForDb(targetStatus);
    const isResolvedStatus = ['redeemed', 'adopted', 'deceased'].includes(targetStatus);
    const resolvedAtTimestamp = isResolvedStatus ? new Date().toISOString() : null;

    // Fetch active impound record for this animal
    const { data: activeRecs } = await supabaseAdmin
      .from('impound_records')
      .select('*')
      .eq('animal_id', id)
      .order('intake_at', { ascending: false });

    const latestRec = activeRecs && activeRecs.length > 0 ? activeRecs[0] : null;
    const prevStatus = (latestRec?.status || existingAnimal?.status || '').toLowerCase();

    // Enforce Backend Status Transition Rules
    if (targetStatus === 'redeemed') {
      if (['adopted', 'deceased'].includes(prevStatus)) {
        return res.status(400).json({ error: `Cannot mark as redeemed when current status is ${prevStatus.replace('_', ' ')}.` });
      }
      if (!proofUrl && !req.file && !req.body.proof_url && !req.body.proof) {
        return res.status(400).json({ error: 'Attaching proof photo is required to mark an animal as redeemed.' });
      }
    } else if (targetStatus === 'adopted') {
      if (['redeemed', 'deceased'].includes(prevStatus)) {
        return res.status(400).json({ error: `Cannot mark as adopted when current status is ${prevStatus.replace('_', ' ')}.` });
      }
      if (!proofUrl && !req.file && !req.body.proof_url && !req.body.proof) {
        return res.status(400).json({ error: 'Attaching proof photo is required to mark an animal as adopted.' });
      }
    } else if (targetStatus === 'awaiting_redemption') {
      if (['adopted', 'redeemed', 'deceased'].includes(prevStatus)) {
        return res.status(400).json({ error: `Cannot set awaiting redemption when current status is ${prevStatus.replace('_', ' ')}.` });
      }
    } else if (targetStatus === 'awaiting_adoption') {
      if (['adopted', 'redeemed', 'deceased'].includes(prevStatus)) {
        return res.status(400).json({ error: `Cannot set awaiting adoption when current status is ${prevStatus.replace('_', ' ')}.` });
      }
    }

    const wasResolved = ['redeemed', 'adopted', 'deceased'].includes(prevStatus);
    const nowActive = ['reclaimable', 'redeemable', 'adoptable'].includes(targetStatus);

    const newBarangay = barangay || barangay_caught || latestRec?.barangay_caught || 'Centro I';
    const newCageNo = cage_no || latestRec?.cage_no || null;
    const newDogCatNo = dog_cat_no || tag_no || latestRec?.dog_cat_no || null;
    const currentIntakeDate = new Date().toISOString();

    if (wasResolved && nowActive) {
      const existingOwnerName = resolvedClaimantName !== undefined ? resolvedClaimantName : (latestRec?.claimant_name || existingAnimal?.owner_name || null);
      const existingOwnerNumber = resolvedClaimantNumber !== undefined ? resolvedClaimantNumber : (latestRec?.claimant_number || existingAnimal?.owner_number || null);
      const existingOwnerUserId = resolvedClaimantUserId !== undefined ? resolvedClaimantUserId : (latestRec?.claimant_user_id || existingAnimal?.owner_user_id || null);

      // Insert NEW impound_records row for re-impounded animal
      const { error: insErr } = await supabaseAdmin
        .from('impound_records')
        .insert({
          animal_id: id,
          dog_cat_no: newDogCatNo,
          cage_no: newCageNo,
          barangay_caught: newBarangay,
          submitted_by: 'Caretaker',
          claimant_name: existingOwnerName,
          claimant_number: existingOwnerNumber,
          claimant_user_id: existingOwnerUserId,
          status: dbStatus,
          intake_at: currentIntakeDate
        });
      if (insErr) console.error('[updateAnimalStatus] Re-impound insert error:', insErr.message);
    } else if (latestRec) {
      // Update latest active impound_records row
      const updatePayload = {
        status: dbStatus,
        resolved_at: resolvedAtTimestamp,
        claimant_name: resolvedClaimantName !== undefined ? resolvedClaimantName : (latestRec.claimant_name || null),
        claimant_number: resolvedClaimantNumber !== undefined ? resolvedClaimantNumber : (latestRec.claimant_number || null),
        claimant_user_id: resolvedClaimantUserId !== undefined ? resolvedClaimantUserId : (latestRec.claimant_user_id || null),
        barangay_caught: newBarangay,
        cage_no: newCageNo,
        dog_cat_no: newDogCatNo
      };
      if (proofUrl) updatePayload.proof_of_adoption_redemption = proofUrl;

      const { error: updErr } = await supabaseAdmin
        .from('impound_records')
        .update(updatePayload)
        .eq('impound_id', latestRec.impound_id);
      if (updErr) console.error('[updateAnimalStatus] Record update error:', updErr.message);

      try {
        const animUpdatePayload = {
          status: dbStatus,
          owner_name: resolvedClaimantName !== undefined ? resolvedClaimantName : (latestRec.claimant_name || null),
          owner_number: resolvedClaimantNumber !== undefined ? resolvedClaimantNumber : (latestRec.claimant_number || null)
        };
        if (resolvedClaimantUserId !== undefined) {
          animUpdatePayload.owner_user_id = resolvedClaimantUserId;
        }
        await supabaseAdmin
          .from('animals')
          .update(animUpdatePayload)
          .eq('animal_id', id);
      } catch (animUpdErr) {
        console.warn('[updateAnimalStatus] animals table update notice:', animUpdErr.message);
      }
    } else {
      // Create new impound record if none existed for this animal
      const updatePayload = {
        animal_id: id,
        status: dbStatus,
        resolved_at: resolvedAtTimestamp,
        claimant_name: resolvedClaimantName !== undefined ? resolvedClaimantName : null,
        claimant_number: resolvedClaimantNumber !== undefined ? resolvedClaimantNumber : null,
        claimant_user_id: resolvedClaimantUserId !== undefined ? resolvedClaimantUserId : null,
        barangay_caught: newBarangay,
        cage_no: newCageNo,
        dog_cat_no: newDogCatNo,
        intake_at: currentIntakeDate
      };
      if (proofUrl) updatePayload.proof_of_adoption_redemption = proofUrl;

      const { error: insNewErr } = await supabaseAdmin
        .from('impound_records')
        .insert(updatePayload);
      if (insNewErr) console.error('[updateAnimalStatus] New record insert error:', insNewErr.message);

      try {
        const animUpdatePayload = {
          status: dbStatus,
          owner_name: resolvedClaimantName !== undefined ? resolvedClaimantName : null,
          owner_number: resolvedClaimantNumber !== undefined ? resolvedClaimantNumber : null
        };
        if (resolvedClaimantUserId !== undefined) {
          animUpdatePayload.owner_user_id = resolvedClaimantUserId;
        }
        await supabaseAdmin
          .from('animals')
          .update(animUpdatePayload)
          .eq('animal_id', id);
      } catch (animUpdErr) {
        console.warn('[updateAnimalStatus] animals table update notice:', animUpdErr.message);
      }
    }

    // Trigger automatic notification for Admins & Resident Claimant
    try {
      const { createNotificationHelper } = require('./notificationController');
      const rawId = String(id || '').trim();
      const prefixId = rawId.includes('-') ? rawId.split('-')[0].trim() : (rawId || '1');
      const animTagLabel = `(#PAW-${prefixId})`;

      const rawDogCatNo = newDogCatNo || latestRec?.dog_cat_no || '1';
      const dogCatDigits = String(rawDogCatNo).replace(/[^0-9]/g, '');
      const dogCatLabel = dogCatDigits ? String(parseInt(dogCatDigits, 10)) : String(rawDogCatNo);

      const rawCageNo = newCageNo || latestRec?.cage_no || '1';
      const cageDigits = String(rawCageNo).replace(/[^0-9]/g, '');
      const cageLabel = cageDigits ? String(parseInt(cageDigits, 10)).padStart(2, '0') : String(rawCageNo);

      // Search impound records for this animal to find strictly the SINGLE MOST RECENT owner
      const { data: animalImpoundRecs } = await supabaseAdmin
        .from('impound_records')
        .select('*')
        .eq('animal_id', id)
        .order('intake_at', { ascending: false });

      let targetResidentIds = [];

      const passedName = claimant_name || owner_name;
      const passedPhone = claimant_number || owner_number;
      const explicitPassedId = claimant_user_id || owner_user_id;

      // Find the LATEST impound record containing claimant / owner details
      const recsList = animalImpoundRecs || [];
      const latestClaimantRec = recsList.find(rec => (
        rec.claimant_user_id ||
        (rec.claimant_name && rec.claimant_name.trim()) ||
        (rec.claimant_number && rec.claimant_number.trim())
      )) || recsList[0];

      const targetUserId = explicitPassedId || latestClaimantRec?.claimant_user_id || (latestClaimantRec?.submitted_by !== 'Caretaker' && latestClaimantRec?.submitted_by !== 'Admin' ? latestClaimantRec?.submitted_by : null);

      if (targetUserId) {
        targetResidentIds.push(targetUserId);
      }

      // If targetUserId is not directly set, query resident users and match ONLY against the latest owner details
      if (targetResidentIds.length === 0) {
        const targetName = passedName || latestClaimantRec?.claimant_name || '';
        const targetPhone = passedPhone || latestClaimantRec?.claimant_number || '';

        if (targetName || targetPhone) {
          const { data: allUsersData } = await supabaseAdmin
            .from('users')
            .select('user_id, given_name, middle_name, last_name, email, phone_number, role');

          const residentUsers = (allUsersData || []).filter(u => {
            const r = (u.role || '').toLowerCase();
            return !r.includes('admin') && !r.includes('caretaker');
          });

          for (const u of residentUsers) {
            if (isNameOrPhoneMatch(targetName, targetPhone, targetUserId, u)) {
              targetResidentIds.push(u.user_id);
              break; // Stop immediately after finding the single most recent matching owner!
            }
          }
        }
      }

      targetResidentIds = [...new Set(targetResidentIds.filter(Boolean))].slice(0, 1);

      if (targetStatus === 'redeemed') {
        // Admin notification
        await createNotificationHelper({
          title: `${animTagLabel} Redemption Complete`,
          body: `The redemption process for ${animTagLabel} has been successfully completed. Please see the updated details in the Animal Profiling.`,
          type: 'Pound Updates',
          targetRoles: ['admin', 'administrator', 'system_admin']
        });

        // Resident notification
        await createNotificationHelper({
          title: `${animTagLabel} Redemption Complete`,
          body: `Congratulations! You have now successfully redeemed your pet ${animTagLabel} at the pound facility after completing the necessary requirements at the MAO office.`,
          type: 'Pound Updates',
          recipientUserIds: targetResidentIds.length > 0 ? targetResidentIds : null
        });
      } else if (targetStatus === 'adopted') {
        // Admin notification
        await createNotificationHelper({
          title: `${animTagLabel} Adoption Complete`,
          body: `The adoption process for ${animTagLabel} has been successfully completed. Please see the updated details in the Animal Profiling.`,
          type: 'Pound Updates',
          targetRoles: ['admin', 'administrator', 'system_admin']
        });

        // Resident notification
        await createNotificationHelper({
          title: `${animTagLabel} Adoption Complete`,
          body: `Congratulations! You have now successfully Adopted ${animTagLabel} at the pound facility after completing the necessary requirements at the MAO office.`,
          type: 'Pound Updates',
          recipientUserIds: targetResidentIds.length > 0 ? targetResidentIds : null
        });
      } else if (targetStatus === 'awaiting_redemption' || targetStatus === 'awaiting redemption') {
        await createNotificationHelper({
          title: `${animTagLabel} is Awaiting Redemption`,
          body: `The redemption application for ${animTagLabel} with Dog/Cat No. ${dogCatLabel} and Cage No. ${cageLabel} is complete. The animal is now awaiting pickup by its owner. Please ensure that the animal is ready for release.`,
          type: 'Caretaker Notifs',
          targetRoles: ['caretaker', 'pound caretaker']
        });
      } else if (targetStatus === 'awaiting_adoption' || targetStatus === 'awaiting adoption') {
        await createNotificationHelper({
          title: `${animTagLabel} is Awaiting Adoption`,
          body: `The adoption application for ${animTagLabel} with Dog/Cat No. ${dogCatLabel} and Cage No. ${cageLabel} is complete. The animal is now awaiting pickup by its foster parent. Please ensure that the animal is ready for release.`,
          type: 'Caretaker Notifs',
          targetRoles: ['caretaker', 'pound caretaker']
        });
      } else if (targetStatus === 'reclaimable' || targetStatus === 'redeemable') {
        // ONLY send notification if the resident owner has an account on the system
        if (targetResidentIds.length > 0) {
          await createNotificationHelper({
            title: `${animTagLabel} Has Been Impounded!`,
            body: `One of your pets, ${animTagLabel}, has been impounded! Please check the pound monitoring for the steps to redeem your animal. If this is not your pet, please give us a call immediately at 09123456789.`,
            type: 'Pound Updates',
            recipientUserIds: targetResidentIds
          });
        }
      }
    } catch (notifErr) {
      console.warn('[updateAnimalStatus] Notification trigger warning:', notifErr.message);
    }

    // Fetch all impound records for this animal to return updated impound_records history
    const { data: allRecs } = await supabaseAdmin
      .from('impound_records')
      .select('*')
      .eq('animal_id', id)
      .order('intake_at', { ascending: true });

    const recs = allRecs || [];
    const historyRecs = recs.slice(0, -1).map((rec, idx) => ({
      id: `#IMPND ${idx + 1}`,
      status: (rec.status || 'REDEEMED').toUpperCase(),
      intakeDate: rec.intake_at ? new Date(rec.intake_at).toLocaleString() : '-',
      resolvedAt: rec.resolved_at ? new Date(rec.resolved_at).toLocaleString() : '-',
      owner: rec.claimant_name || '-',
      ownerNumber: rec.claimant_number || '-',
      proofSrc: rec.proof_of_adoption_redemption || '',
      barangay: rec.barangay_caught || '-',
      cage_no: rec.cage_no || '-',
      dog_cat_no: rec.dog_cat_no || '-'
    }));

    const { data: updatedAnim } = await supabaseAdmin
      .from('animals')
      .select('*')
      .eq('animal_id', id)
      .maybeSingle();

    const activeRec = recs.length > 0 ? recs[recs.length - 1] : null;

    const finalItem = {
      id: String(id),
      animal_id: String(id),
      tag_no: newDogCatNo || activeRec?.dog_cat_no || updatedAnim?.animal_id,
      dog_cat_no: newDogCatNo || activeRec?.dog_cat_no || updatedAnim?.animal_id,
      animal_type: updatedAnim?.type || 'Dog',
      type: updatedAnim?.type || 'Dog',
      breed: updatedAnim?.breed || 'Unknown',
      primary_color: updatedAnim?.primary_color || 'Unknown',
      sex: updatedAnim?.sex || 'Unknown',
      characteristics: updatedAnim?.unique_characteristics || '',
      photo_url: updatedAnim?.picture_of_animal,
      status: targetStatus,
      barangay: newBarangay,
      barangay_caught: newBarangay,
      cage_no: newCageNo,
      intake_date: activeRec?.intake_at || currentIntakeDate,
      created_at: updatedAnim?.created_at,
      owner_name: owner_name || activeRec?.claimant_name || null,
      owner_number: owner_number || activeRec?.claimant_number || null,
      proof_url: proofUrl || activeRec?.proof_of_adoption_redemption || null,
      resolved_at: resolvedAtTimestamp,
      impound_records: historyRecs
    };

    return res.json({ success: true, animal: finalItem });

  } catch (err) {
    console.error('[updateAnimalStatus] error:', err);
    return res.status(500).json({ error: 'Failed to update animal status in database.' });
  }
}

/**
 * GET /api/profiling/my-animals
 * Retrieve list of animals owned/redeemed/registered by the logged-in resident user.
 */
function isNameOrPhoneMatch(claimantName, claimantPhone, claimantUserId, user) {
  if (!user) return false;

  // 1. Explicit User ID / Email match
  const cUser = (claimantUserId || '').trim().toLowerCase();
  const uId = (user.user_id || user.id || '').trim().toLowerCase();
  const uEmail = (user.email || '').trim().toLowerCase();

  if (cUser) {
    // If claimantUserId is explicitly set on the animal or impound record,
    // ownership is STRICTLY bound to this user ID / email.
    // Do NOT fall through to loose name fuzzy matching!
    return (cUser === uId || cUser === uEmail);
  }

  // 2. Phone number match (clean digits, compare last 10+ digits or exact match)
  const cPhoneClean = (claimantPhone || '').replace(/\D/g, '');
  const uPhoneClean = (user.phone_number || '').replace(/\D/g, '');

  if (cPhoneClean.length >= 7 && uPhoneClean.length >= 7) {
    if (cPhoneClean === uPhoneClean || cPhoneClean.endsWith(uPhoneClean.slice(-10)) || uPhoneClean.endsWith(cPhoneClean.slice(-10))) {
      return true;
    }
  }

  // 3. Strict Exact Full Name Matching (ONLY for walk-in records without user_id)
  if (!claimantName) return false;

  const cleanStr = (str) => (str || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, '') // remove dots, commas, dashes
    .replace(/\s+/g, ' ')
    .trim();

  const cNorm = cleanStr(claimantName);
  const uFullName = cleanStr([user.given_name, user.middle_name, user.last_name].filter(Boolean).join(' '));
  const uShortName = cleanStr([user.given_name, user.last_name].filter(Boolean).join(' '));

  if (!cNorm) return false;

  // Strict exact full-name equality (no loose substring / partial token matches)
  if (cNorm === uFullName || cNorm === uShortName) return true;

  return false;
}

function isStrictUserUidMatch(recordOrAnimal, user) {
  if (!user || !recordOrAnimal) return false;

  const uId = (user.user_id || user.id || '').trim().toLowerCase();
  const uEmail = (user.email || '').trim().toLowerCase();

  if (!uId && !uEmail) return false;

  const candidateUids = [
    recordOrAnimal.claimant_user_id,
    recordOrAnimal.claimant_uid,
    recordOrAnimal.owner_user_id,
    recordOrAnimal.user_id,
    recordOrAnimal.submitted_by
  ].filter(Boolean).map(id => String(id).trim().toLowerCase());

  if (candidateUids.length === 0) return false;

  return candidateUids.some(cId => cId === uId || cId === uEmail);
}

async function getMyAnimals(req, res) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: 'User authentication required.' });
    }

    // 1. Fetch all animals from Supabase
    let allAnimals = [];
    try {
      const { data: animalsData } = await supabaseAdmin.from('animals').select('*').order('created_at', { ascending: false });
      const { data: recordsData } = await supabaseAdmin.from('impound_records').select('*').order('intake_at', { ascending: true });

      const recordsByAnimal = {};
      if (recordsData) {
        recordsData.forEach(rec => {
          const key = String(rec.animal_id);
          if (!recordsByAnimal[key]) recordsByAnimal[key] = [];
          recordsByAnimal[key].push(rec);
        });
      }

      if (animalsData && animalsData.length > 0) {
        animalsData.forEach(animal => {
          const animId = String(animal.animal_id || animal.id);
          const allRecs = recordsByAnimal[animId] || [];

          // Find the LATEST completed redemption or adoption record for this animal
          const latestCompletedRec = allRecs.slice().reverse().find(rec => {
            const st = (rec.status || '').toLowerCase();
            return (st === 'redeemed' || st === 'adopted');
          });

          if (latestCompletedRec) {
            // If there is a completed redemption or adoption, ownership belongs EXCLUSIVELY to the latest claimant!
            // Strictly check if claimant_user_id / claimant_uid matches the user's UID
            const isCurrentOwner = isStrictUserUidMatch(latestCompletedRec, user);

            if (!isCurrentOwner) {
              return; // Transferred or walk-in record without matching UID -> remove from Owned Animals
            }
          } else {
            // If no completed impound_record exists yet, check if animal itself strictly belongs to this resident by UID
            const isAnimalOwner = isStrictUserUidMatch(animal, user) || allRecs.some(rec => isStrictUserUidMatch(rec, user));

            if (!isAnimalOwner) {
              return;
            }
          }

          const latestRec = allRecs.length > 0 ? allRecs[allRecs.length - 1] : null;

          const activeRec = latestRec || latestCompletedRec;
          const rawStatus = (activeRec?.status || animal.status || 'redeemed').toLowerCase();

          let effectiveStatus = rawStatus;
          if (['redeemable', 'reclaimable', 'adoptable', 'impounded'].includes(rawStatus)) {
            effectiveStatus = 'impounded';
          }

          const formattedTag = formatTagNo(animal.tag_no || activeRec?.dog_cat_no || animal.dog_cat_no, animId);

          allAnimals.push({
            id: animId,
            animal_id: animId,
            tag_no: formattedTag,
            dog_cat_no: formattedTag,
            animal_type: animal.type || animal.animal_type || 'Dog',
            type: animal.type || animal.animal_type || 'Dog',
            breed: animal.breed || 'Unknown',
            primary_color: animal.primary_color || 'Unknown',
            sex: animal.sex || 'Unknown',
            characteristics: animal.unique_characteristics || animal.characteristics || '',
            photo_url: animal.picture_of_animal || animal.photo_url || null,
            status: effectiveStatus,
            barangay: activeRec?.barangay_caught || animal.barangay || animal.barangay_caught || 'Centro I',
            cage_no: activeRec?.cage_no || animal.cage_no || null,
            intake_date: activeRec?.intake_at || animal.intake_date || animal.created_at,
            resolved_at: activeRec?.resolved_at || animal.resolved_at || null,
            proof_url: activeRec?.proof_of_adoption_redemption || animal.proof_url || null,
            owner_name: activeRec?.claimant_name || animal.owner_name || (user.given_name + ' ' + (user.last_name || '')).trim(),
            owner_number: activeRec?.claimant_number || animal.owner_number || user.phone_number || null,
            submitted_by: activeRec?.submitted_by || animal.submitted_by || null,
            created_at: animal.created_at
          });
        });
      }
    } catch (e) {
      console.warn('[getMyAnimals] Supabase fetch warning:', e.message);
    }

    return res.json({ success: true, animals: allAnimals });
  } catch (err) {
    console.error('[getMyAnimals] error:', err);
    return res.status(500).json({ error: 'Failed to fetch resident animals.' });
  }
}

module.exports = { getAnimals, createAnimal, searchResidents, updateAnimalStatus, getMyAnimals };


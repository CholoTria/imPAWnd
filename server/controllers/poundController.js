const fs = require('fs');
const path = require('path');
const { supabaseAdmin } = require('../config/supabaseAdmin');

const SETTINGS_FILE = path.join(__dirname, '../data/pound_settings.json');

// Default settings
let cachedSettings = {
  manualFreeze: false,
  capacityThreshold: 60,
  updatedAt: new Date().toISOString()
};

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (typeof parsed.manualFreeze === 'boolean') cachedSettings.manualFreeze = parsed.manualFreeze;
      if (typeof parsed.capacityThreshold === 'number' && parsed.capacityThreshold > 0) {
        cachedSettings.capacityThreshold = parsed.capacityThreshold;
      }
    }
  } catch (err) {
    console.warn('[loadSettings] Warning:', err.message);
  }
}

function saveSettings() {
  try {
    const dir = path.dirname(SETTINGS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cachedSettings.updatedAt = new Date().toISOString();
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(cachedSettings, null, 2), 'utf8');
  } catch (err) {
    console.error('[saveSettings] Error:', err.message);
  }
}

loadSettings();

async function getPoundPopulation() {
  try {
    const { data: recordsData, error } = await supabaseAdmin
      .from('impound_records')
      .select('*')
      .order('intake_at', { ascending: false });
      
    if (error || !recordsData) return 0;

    // Group by animal_id to get only the latest active record per animal
    const latestRecsByAnimal = {};
    recordsData.forEach(rec => {
      const aId = String(rec.animal_id);
      if (!latestRecsByAnimal[aId]) {
        latestRecsByAnimal[aId] = rec;
      }
    });

    const activeAnimals = Object.values(latestRecsByAnimal).filter(rec => {
      const st = (rec.status || 'impounded').toLowerCase().trim();
      return !['redeemed', 'adopted', 'deceased', 'euthanized', 'claimed'].includes(st);
    });

    return activeAnimals.length;
  } catch (e) {
    console.warn('[getPoundPopulation] Warning:', e.message);
    return 0;
  }
}

let lastKnownStatus = null;

async function checkAndBroadcastPoundStatusChange(newStatus) {
  try {
    if (!newStatus) return;

    if (!lastKnownStatus) {
      lastKnownStatus = newStatus;
      return;
    }

    const previousStatus = lastKnownStatus;
    // Optimistically update lastKnownStatus immediately to prevent race conditions during async calls
    lastKnownStatus = newStatus;

    const { createNotificationHelper } = require('./notificationController');

    // Scenario 1: Manual Freeze / Close by Admin
    if (newStatus.manualFreeze && !previousStatus.manualFreeze) {
      await createNotificationHelper({
        title: 'Admin has CLOSED Reports Submission!',
        body: 'The administrator has closed the report submission. Please wait for further announcement for the Reports Submission\'s opening.',
        type: 'Pound Updates'
      });
    }
    // Scenario 2: Capacity Limit Threshold Reached (Auto-frozen)
    else if (newStatus.autoFrozen && !previousStatus.autoFrozen && !newStatus.manualFreeze) {
      await createNotificationHelper({
        title: 'Reports Submission CLOSED Because Pound Capacity is Reaching its Max!',
        body: 'The Reports submission has been closed since the pound capacity is near its maximum. For the meantime, please redeem your pet or adopt a new pet to help keep it down. Please wait for further announcement for the Reports Submission\'s opening.',
        type: 'Pound Updates'
      });
    }
    // Scenario 3: Reopened / Open
    else if (previousStatus.isFrozen && !newStatus.isFrozen) {
      await createNotificationHelper({
        title: 'Reports Submission is now OPEN!',
        body: 'The Reports submission is now open. Please feel free to use our system.',
        type: 'Pound Updates'
      });
    }

  } catch (err) {
    console.error('[checkAndBroadcastPoundStatusChange] Error:', err);
  }
}

async function getPoundStatusHelper() {
  const rawPopulation = await getPoundPopulation();
  const currentPopulation = Math.min(rawPopulation, 60);
  const threshold = cachedSettings.capacityThreshold || 60;
  const manualFreeze = Boolean(cachedSettings.manualFreeze);
  const autoFrozen = currentPopulation >= threshold;
  const isFrozen = manualFreeze || autoFrozen;

  let reason = '';
  if (manualFreeze) {
    reason = 'Stray reporting has been manually paused by Animal Control administration.';
  } else if (autoFrozen) {
    reason = `Pound capacity threshold reached (${currentPopulation}/${threshold} active animals). Stray reporting is automatically paused.`;
  }

  const status = {
    isFrozen,
    manualFreeze,
    autoFrozen,
    capacityThreshold: threshold,
    maxCapacity: 60,
    currentPopulation,
    rawPopulation,
    reason,
    updatedAt: cachedSettings.updatedAt
  };

  // Evaluate status transition asynchronously
  checkAndBroadcastPoundStatusChange(status).catch(e => console.warn('[PoundStatusBroadcast] warning:', e.message));

  return status;
}


/**
 * GET /api/pound/settings
 */
async function getPoundSettings(req, res) {
  try {
    const status = await getPoundStatusHelper();
    return res.json({ success: true, ...status });
  } catch (err) {
    console.error('[getPoundSettings] Error:', err);
    return res.status(500).json({ error: 'Failed to fetch pound settings.' });
  }
}

/**
 * PUT /api/pound/settings
 */
async function updatePoundSettings(req, res) {
  try {
    const { manualFreeze, capacityThreshold, thresholdEnabled } = req.body;

    const currentPopulation = await getPoundPopulation();

    if (typeof manualFreeze === 'boolean') {
      cachedSettings.manualFreeze = manualFreeze;
    }

    if (typeof thresholdEnabled === 'boolean') {
      cachedSettings.thresholdEnabled = thresholdEnabled;
    }

    if (capacityThreshold !== undefined) {
      const parsedNum = parseInt(capacityThreshold, 10);
      if (!isNaN(parsedNum) && parsedNum > 0) {
        if (parsedNum > 60) {
          return res.status(400).json({
            error: 'Pound limit threshold cannot exceed maximum capacity of 60.'
          });
        }
        if (parsedNum < currentPopulation) {
          return res.status(400).json({
            error: `Threshold cannot be set lower than current pound population (${currentPopulation}). Minimum allowed threshold is ${currentPopulation}.`
          });
        }
        cachedSettings.capacityThreshold = parsedNum;
      }
    }


    saveSettings();
    const updatedStatus = await getPoundStatusHelper();

    return res.json({
      success: true,
      message: 'Pound capacity & reporting settings updated successfully.',
      ...updatedStatus
    });
  } catch (err) {
    console.error('[updatePoundSettings] Error:', err);
    return res.status(500).json({ error: 'Failed to update pound settings.' });
  }
}


module.exports = {
  getPoundSettings,
  updatePoundSettings,
  getPoundStatusHelper
};

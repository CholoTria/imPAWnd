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
    const { data: recordsData, error } = await supabaseAdmin.from('impound_records').select('*');
    if (error || !recordsData) return 0;

    // Filter active animals currently in pound
    const activeRecords = recordsData.filter(rec => {
      const st = (rec.status || 'impounded').toLowerCase();
      return !['redeemed', 'adopted', 'euthanized', 'claimed'].includes(st);
    });

    return activeRecords.length;
  } catch (e) {
    console.warn('[getPoundPopulation] Warning:', e.message);
    return 0;
  }
}

async function getPoundStatusHelper() {
  const currentPopulation = await getPoundPopulation();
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

  return {
    isFrozen,
    manualFreeze,
    autoFrozen,
    capacityThreshold: threshold,
    currentPopulation,
    reason,
    updatedAt: cachedSettings.updatedAt
  };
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

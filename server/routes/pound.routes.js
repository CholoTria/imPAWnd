const express = require('express');
const { getPoundSettings, updatePoundSettings } = require('../controllers/poundController');

const router = express.Router();

// GET /api/pound/settings - Get freeze status and capacity settings
router.get('/settings', getPoundSettings);

// PUT /api/pound/settings - Update manual freeze toggle & capacity threshold
router.put('/settings', updatePoundSettings);

module.exports = router;

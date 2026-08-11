const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const { getAnalyticsData } = require('../controllers/analyticsController');

const router = express.Router();

// Public/Admin route for report analytics data
// We check auth if token present, or allow fallback for print view
router.get('/analytics', getAnalyticsData);

module.exports = router;

const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const {
  getIncidents,
  getIncidentById,
  updateIncidentStatus,
  linkReportToIncident,
  getPublicIncidents
} = require('../controllers/incidentsController');

const router = express.Router();

// GET /api/incidents/public - Public map markers endpoint for Landing Page
router.get('/public', getPublicIncidents);

// Apply auth and admin/catcher role check on remaining incident routes
router.use(authMiddleware);
router.use(roleMiddleware('Admin', 'Dog Catcher'));


// GET /api/incidents
router.get('/', getIncidents);

// GET /api/incidents/:id
router.get('/:id', getIncidentById);

// PUT /api/incidents/:id/status
router.put('/:id/status', updateIncidentStatus);

// POST /api/incidents/:id/link
router.post('/:id/link', linkReportToIncident);

module.exports = router;

const express = require('express');
const multer = require('multer');
const { submitReport, getMyReports } = require('../controllers/reportsController');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Store uploaded files in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed.'), false);
    }
    cb(null, true);
  },
});

// GET /api/reports/my-reports - Get current user's submitted reports
router.get('/my-reports', authMiddleware, getMyReports);

// POST /api/reports/submit - Submit report (single photo upload under field name 'photo')
router.post('/submit', authMiddleware, upload.single('photo'), submitReport);

module.exports = router;


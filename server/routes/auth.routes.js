const express = require('express');
const multer = require('multer');
const { register, login, logout, heartbeat, getStatus, verifyEmail, resendVerification, getProfile, updateProfile, reapplyVerification, changePassword, forgotPassword, resetPassword, resetRateLimit } = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Store uploaded files in memory as Buffer (no disk writes)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max per file
  fileFilter: (req, file, cb) => {
    // Accept images only
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed.'), false);
    }
    cb(null, true);
  },
});

// POST /api/auth/register
router.post(
  '/register',
  upload.fields([
    { name: 'id_front', maxCount: 1 },
    { name: 'id_back', maxCount: 1 },
  ]),
  register
);

// POST /api/auth/login
router.post('/login', login);

// POST /api/auth/reset-rate-limit
router.post('/reset-rate-limit', resetRateLimit);

// POST /api/auth/logout
router.post('/logout', logout);

// POST /api/auth/heartbeat
router.post('/heartbeat', authMiddleware, heartbeat);

// GET /api/auth/status
router.get('/status', authMiddleware, getStatus);

// GET /api/auth/verify-email
router.get('/verify-email', verifyEmail);

// POST /api/auth/resend-verification
router.post('/resend-verification', authMiddleware, resendVerification);

// GET /api/auth/me - Get full user profile
router.get('/me', authMiddleware, getProfile);

// PATCH /api/auth/me - Update user profile
router.patch('/me', authMiddleware, updateProfile);

// POST /api/auth/reapply-verification - Resubmit ID after rejection
router.post(
  '/reapply-verification',
  authMiddleware,
  upload.fields([
    { name: 'id_front', maxCount: 1 },
    { name: 'id_back', maxCount: 1 },
  ]),
  reapplyVerification
);

// POST /api/auth/change-password - Change user password
router.post('/change-password', authMiddleware, changePassword);

// POST /api/auth/forgot-password - Request password reset email
router.post('/forgot-password', forgotPassword);

// POST /api/auth/reset-password - Reset password using recovery token
router.post('/reset-password', resetPassword);

module.exports = router;

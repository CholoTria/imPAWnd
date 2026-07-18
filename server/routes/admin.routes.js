const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const {
  getUsers,
  getVerificationRequests,
  resolveVerification,
  createUser,
  getStats,
  rejectUserVerification,
  deleteUser
} = require('../controllers/adminController');

const router = express.Router();

// Apply auth and admin role check on all admin routes
router.use(authMiddleware);
router.use(roleMiddleware('Admin'));

// GET /api/admin/stats
router.get('/stats', getStats);

// GET /api/admin/users
router.get('/users', getUsers);

// GET /api/admin/verifications
router.get('/verifications', getVerificationRequests);

// POST /api/admin/verifications/:id/resolve
router.post('/verifications/:id/resolve', resolveVerification);

// POST /api/admin/verifications/user/:userId/reject
router.post('/verifications/user/:userId/reject', rejectUserVerification);

// POST /api/admin/users/create
router.post('/users/create', createUser);

// DELETE /api/admin/users/:userId
router.delete('/users/:userId', deleteUser);

module.exports = router;

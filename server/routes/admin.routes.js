const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const {
  getUsers,
  getTabCounts,
  getVerificationRequests,
  resolveVerification,
  createUser,
  getStats,
  rejectUserVerification,
  verifyUserVerification,
  deleteUser,
  getReports,
  verifyReport,
  rejectReport,
  suspendUser,
  unsuspendUser,
  getUserSuspensionHistory,
} = require('../controllers/adminController');

const router = express.Router();

// Apply auth and admin role check on all admin routes
router.use(authMiddleware);
router.use(roleMiddleware('Admin'));

// GET /api/admin/stats
router.get('/stats', getStats);

// GET /api/admin/tab-counts
router.get('/tab-counts', getTabCounts);

// GET /api/admin/users
router.get('/users', getUsers);

// GET /api/admin/users/:userId/suspension-history
router.get('/users/:userId/suspension-history', getUserSuspensionHistory);

// POST /api/admin/users/:userId/suspend
router.post('/users/:userId/suspend', suspendUser);

// POST /api/admin/users/:userId/unsuspend
router.post('/users/:userId/unsuspend', unsuspendUser);

// GET /api/admin/verifications
router.get('/verifications', getVerificationRequests);

// POST /api/admin/verifications/:id/resolve
router.post('/verifications/:id/resolve', resolveVerification);

// POST /api/admin/verifications/user/:userId/reject
router.post('/verifications/user/:userId/reject', rejectUserVerification);

// POST /api/admin/verifications/user/:userId/verify
router.post('/verifications/user/:userId/verify', verifyUserVerification);

// POST /api/admin/users/create
router.post('/users/create', createUser);

// DELETE /api/admin/users/:userId
router.delete('/users/:userId', deleteUser);

// GET /api/admin/reports
router.get('/reports', getReports);

// POST /api/admin/reports/:id/verify
router.post('/reports/:id/verify', verifyReport);

// POST /api/admin/reports/:id/reject
router.post('/reports/:id/reject', rejectReport);

module.exports = router;

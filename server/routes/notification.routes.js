const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  getAdminNotifications,
  getResidentNotifications,
  markAllRead,
  markNotificationRead,
  sendCustomNotification,
  getSentCustomNotifications
} = require('../controllers/notificationController');

// GET /api/notifications/admin - Admin notifications feed and unread counts
router.get('/admin', authMiddleware, getAdminNotifications);

// GET /api/notifications/resident - Resident notifications feed and unread counts
router.get('/resident', authMiddleware, getResidentNotifications);

// POST /api/notifications/mark-read - Mark all notifications as read for user
router.post('/mark-read', authMiddleware, markAllRead);

// POST /api/notifications/:id/read - Mark single notification as read
router.post('/:id/read', authMiddleware, markNotificationRead);


// POST /api/notifications/send-custom - Admin send custom notification (General Updates or Events)
router.post('/send-custom', authMiddleware, sendCustomNotification);

// GET /api/notifications/sent - Admin view sent custom notifications
router.get('/sent', authMiddleware, getSentCustomNotifications);

module.exports = router;

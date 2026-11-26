const express = require('express');
const router = express.Router();

const {
    getNotifications,
    getUnreadCount,
    createNotification,
    markAsRead,
    markAllAsRead,
    deleteNotification
} = require('../controllers/notificationsController');

const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

// All authenticated staff can view their notifications.
router.get('/', getNotifications);
router.get('/unread-count', getUnreadCount);

// Only administrators and managers can create notifications.
router.post(
    '/',
    authorize('admin', 'manager'),
    createNotification
);

// Notification management
router.patch('/read-all', markAllAsRead);
router.patch('/:id/read', markAsRead);
router.delete('/:id', deleteNotification);

module.exports = router;
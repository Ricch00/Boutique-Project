const express = require('express');
const router = express.Router();

const {
    getSettings,
    updateSettings
} = require('../controllers/systemSettingsController');

const { authenticate, authorize } = require('../middleware/auth');
const { auditWrites } = require('../services/auditLogService');

router.use(authenticate);
router.use(auditWrites('settings'));

// Only administrators can access and modify system settings.
router.use(authorize('admin'));

router.get('/', getSettings);
router.put('/', updateSettings);

module.exports = router;
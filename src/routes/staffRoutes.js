
const express = require('express');
const router = express.Router();

const {
    getStaff,
    createStaff,
    updateStaff,
    updateStaffStatus
} = require('../controllers/staffController');

const { authenticate, authorize } = require('../middleware/auth');
const { resetStaffSecurity } = require('../controllers/securityController');
const { auditWrites } = require('../services/auditLogService');

router.use(authenticate);
router.use(auditWrites('staff'));

// Only administrators manage employee accounts.
router.use(authorize('admin'));

router.get('/', getStaff);
router.post('/', createStaff);
router.put('/:id', updateStaff);
router.patch('/:id/status', updateStaffStatus);
router.patch('/:id/security-reset', resetStaffSecurity);

module.exports = router;

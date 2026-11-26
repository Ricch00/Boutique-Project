const router = require('express').Router();
const { getAuditLogs } = require('../controllers/auditLogsController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));
router.get('/', getAuditLogs);

module.exports = router;

const router = require('express').Router();
const {
  getRolePermissions,
  updateRolePermission
} = require('../controllers/accessControlController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));
router.get('/', getRolePermissions);
router.put('/', updateRolePermission);

module.exports = router;


const router = require('express').Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const controller = require('../controllers/categoryController');

router.use(authenticate);

router.get(
  '/',
  authorize('admin', 'manager', 'inventory'),
  controller.getCategories
);

router.post(
  '/',
  authorize('admin', 'manager', 'inventory'),
  controller.createCategory
);

router.put(
  '/:id',
  authorize('admin', 'manager', 'inventory'),
  controller.updateCategory
);

router.delete(
  '/:id',
  authorize('admin', 'manager'),
  controller.deleteCategory
);

module.exports = router;

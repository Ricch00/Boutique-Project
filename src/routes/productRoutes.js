
const router = require('express').Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const controller = require('../controllers/productController');

router.use(authenticate);

router.get(
  '/',
  authorize('admin', 'manager', 'inventory'),
  controller.getProducts
);
router.get(
  '/barcode/:barcode',
  authorize('admin', 'manager', 'cashier'),
  controller.getProductByBarcode
);
router.get(
  '/:id',
  authorize('admin', 'manager', 'inventory'),
  controller.getProduct
);

router.post(
  '/',
  authorize('admin', 'manager', 'inventory'),
  controller.createProduct
);

router.put(
  '/:id',
  authorize('admin', 'manager', 'inventory'),
  controller.updateProduct
);

router.delete(
  '/:id',
  authorize('admin', 'manager'),
  controller.deleteProduct
);

module.exports = router;

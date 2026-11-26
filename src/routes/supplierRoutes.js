
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const {
  getSuppliers,
  createSupplier,
  getSupplierById,
  updateSupplier,
  deactivateSupplier
} = require('../controllers/supplierController');

router.use(authenticate);

router.get(
  '/',
  authorize('admin', 'manager', 'inventory'),
  getSuppliers
);

router.post(
  '/',
  authorize('admin', 'manager'),
  createSupplier
);

router.get(
  '/:id',
  authorize('admin', 'manager', 'inventory'),
  getSupplierById
);

router.put(
  '/:id',
  authorize('admin', 'manager'),
  updateSupplier
);

router.patch(
  '/:id/deactivate',
  authorize('admin', 'manager'),
  deactivateSupplier
);

module.exports = router;

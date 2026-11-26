
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const {
  getPurchases,
  getPurchaseById,
  createPurchase,
  receivePurchase,
  cancelPurchase
} = require('../controllers/purchaseController');

router.use(authenticate);

router.get(
  '/',
  authorize('admin', 'manager', 'inventory'),
  getPurchases
);

router.post(
  '/',
  authorize('admin', 'manager', 'inventory'),
  createPurchase
);

router.get(
  '/:id',
  authorize('admin', 'manager', 'inventory'),
  getPurchaseById
);

router.post(
  '/:id/receive',
  authorize('admin', 'manager', 'inventory'),
  receivePurchase
);

router.patch(
  '/:id/cancel',
  authorize('admin', 'manager', 'inventory'),
  cancelPurchase
);

module.exports = router;

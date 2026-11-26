
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');
const { auditWrites } = require('../services/auditLogService');

const {
  searchProducts,
  checkout,
  getSales,
  getSaleById
} = require('../controllers/salesControllers');

// All sales endpoints require authentication.
router.use(authenticate);
router.use(auditWrites('sales'));

// Product lookup for the POS screen.
router.get(
  '/products',
  authorize('admin', 'manager', 'cashier'),
  searchProducts
);

// Complete a sale.
router.post(
  '/checkout',
  authorize('admin', 'manager', 'cashier'),
  checkout
);

// Sales history.
router.get(
  '/',
  authorize('admin', 'manager', 'cashier'),
  getSales
);

// Individual sale details.
router.get(
  '/:id',
  authorize('admin', 'manager', 'cashier'),
  getSaleById
);

module.exports = router;

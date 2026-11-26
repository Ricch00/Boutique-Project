
const express = require('express');

const router = express.Router();
const {
  searchSalesForReturn,
  getSaleForReturn,
  getReturns,
  getReturnById,
  createReturn,
  completeRefund
} = require('../controllers/returnsController');

const {
  authenticate,
  authorize
} = require('../middleware/auth');
const { auditWrites } = require('../services/auditLogService');

router.use(auditWrites('sales'));
// View returns
router.get(
  '/',
  authenticate,
  authorize('admin', 'manager', 'cashier'),
  getReturns
);

// Create a return
router.post(
  '/',
  authenticate,
  authorize('admin', 'manager', 'cashier'),
  createReturn
);

// Confirm refund payment
router.post(
  '/:returnId/refund/complete',
  authenticate,
  authorize('admin', 'manager'),
  completeRefund
);
// Search completed sales by receipt number
router.get(
  '/sales/search',
  authenticate,
  authorize('admin', 'manager', 'cashier'),
  searchSalesForReturn
);

// Get a sale and its remaining returnable quantities
router.get(
  '/sales/:saleId',
  authenticate,
  authorize('admin', 'manager', 'cashier'),
  getSaleForReturn
);
// View one return
router.get(
  '/:id',
  authenticate,
  authorize('admin', 'manager', 'cashier'),
  getReturnById
);

module.exports = router;

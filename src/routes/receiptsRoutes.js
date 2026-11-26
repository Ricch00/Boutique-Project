
const express = require('express');
const router = express.Router();

const { getReceipt } = require('../controllers/receiptsController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

router.get(
  '/:saleId',
  authorize('admin', 'manager', 'cashier'),
  getReceipt
);

module.exports = router;

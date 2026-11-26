
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const {
  getCustomers,
  createCustomer,
  getCustomerById,
  updateCustomer,
  getCustomerPurchases
} = require('../controllers/customerController');

router.use(authenticate);

router.get(
  '/',
  authorize('admin', 'manager', 'cashier'),
  getCustomers
);

router.post(
  '/',
  authorize('admin', 'manager', 'cashier'),
  createCustomer
);

router.get(
  '/:id/purchases',
  authorize('admin', 'manager', 'cashier'),
  getCustomerPurchases
);

router.get(
  '/:id',
  authorize('admin', 'manager', 'cashier'),
  getCustomerById
);

router.put(
  '/:id',
  authorize('admin', 'manager', 'cashier'),
  updateCustomer
);

module.exports = router;

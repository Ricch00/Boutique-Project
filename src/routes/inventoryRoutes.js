const express = require('express');
const router = express.Router();

const {
  receiveStock,
  adjustStock,
  transferStock,
  getStock,
  getLowStock,
  getMovements,
  getInventorySummary
} = require('../controllers/inventoryController');

const {
  authenticate,
  authorize
} = require('../middleware/auth');

// All inventory routes require authentication.
router.use(authenticate);

// Read inventory
router.get(
  '/stock',
  authorize('admin', 'manager', 'inventory'),
  getStock
);
router.get(
  '/low-stock',
  authorize('admin', 'manager', 'inventory'),
  getLowStock
);
router.get(
  '/movements',
  authorize('admin', 'manager', 'inventory'),
  getMovements
);
router.get(
  '/summary',
  authorize('admin', 'manager', 'inventory'),
  getInventorySummary
);

// Inventory operations
router.post(
  '/receive',
  authorize('admin', 'manager', 'inventory'),
  receiveStock
);

router.post(
  '/adjust',
  authorize('admin', 'manager', 'inventory'),
  adjustStock
);

router.post(
  '/transfer',
  authorize('admin', 'manager'),
  transferStock
);

module.exports = router;
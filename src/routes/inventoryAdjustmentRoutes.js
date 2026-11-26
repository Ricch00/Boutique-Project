
const express = require('express');
const router = express.Router();

const {
    createAdjustment,
    getAdjustments,
    getAdjustmentById,
    postAdjustment,
    cancelAdjustment
} = require('../controllers/inventoryAdjustmentsController');

const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

// View stocktaking records
router.get(
    '/',
    authorize('admin', 'manager', 'inventory'),
    getAdjustments
);

// Create a stocktaking draft
router.post(
    '/',
    authorize('admin', 'manager', 'inventory'),
    createAdjustment
);

// View one stocktaking record
router.get(
    '/:id',
    authorize('admin', 'manager', 'inventory'),
    getAdjustmentById
);

// Post stock adjustments
router.post(
    '/:id/post',
    authorize('admin', 'manager'),
    postAdjustment
);

// Cancel a draft
router.post(
    '/:id/cancel',
    authorize('admin', 'manager'),
    cancelAdjustment
);

module.exports = router;

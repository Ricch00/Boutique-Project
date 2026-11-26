
const express = require('express');
const router = express.Router();

const { authenticate, authorize } = require('../middleware/auth');
const { getBranches } = require('../controllers/branchController');

router.get('/', authenticate, authorize('admin', 'manager', 'inventory'), getBranches);

module.exports = router;

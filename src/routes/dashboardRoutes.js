
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const {
  getDashboard
} = require('../controllers/dashboardController');

router.use(authenticate);

router.get(
  '/',
  authorize('admin', 'manager'),
  getDashboard
);

module.exports = router;

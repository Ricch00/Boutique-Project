const express = require('express');
const router = express.Router();

const { authenticate, authorize } = require('../middleware/auth');
const {
  getExpenses,
  getExpenseById,
  createExpense,
  updateExpense,
  deleteExpense,
  getExpenseSummary
} = require('../controllers/expenseController');

router.use(authenticate);

router.get(
  '/summary',
  authorize('admin', 'manager'),
  getExpenseSummary
);

router.get(
  '/',
  authorize('admin', 'manager'),
  getExpenses
);

router.get(
  '/:id',
  authorize('admin', 'manager'),
  getExpenseById
);

router.post(
  '/',
  authorize('admin', 'manager'),
  createExpense
);

router.put(
  '/:id',
  authorize('admin', 'manager'),
  updateExpense
);

router.delete(
  '/:id',
  authorize('admin'),
  deleteExpense
);

module.exports = router;

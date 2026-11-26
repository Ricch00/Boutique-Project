
const express = require('express');
const router = express.Router();

const {
    getSalesReport,
    getCashierSalesReport,
    getPaymentMethodsReport,
    getProductSalesReport,
    getInventoryReport,
    getExpensesReport,
    getSalesTrendReport,
    getProfitLossReport
} = require('../controllers/reportsController');

const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);
router.use(authorize('admin', 'manager'));

router.get('/sales', getSalesReport);
router.get('/sales/trend', getSalesTrendReport);
router.get('/cashiers', getCashierSalesReport);
router.get('/payment-methods', getPaymentMethodsReport);
router.get('/products', getProductSalesReport);
router.get('/inventory', getInventoryReport);
router.get('/expenses', getExpensesReport);
router.get('/profit-loss', getProfitLossReport);

module.exports = router;

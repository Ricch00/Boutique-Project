import api from './api';

const reportsService = {
    getSales: async (params) =>
        (await api.get('/reports/sales', { params })).data,

    getSalesTrend: async (params) =>
        (await api.get('/reports/sales/trend', { params })).data,

    getCashiers: async (params) =>
        (await api.get('/reports/cashiers', { params })).data,

    getPaymentMethods: async (params) =>
        (await api.get('/reports/payment-methods', { params })).data,

    getProducts: async (params) =>
        (await api.get('/reports/products', { params })).data,

    getInventory: async () =>
        (await api.get('/reports/inventory')).data,

    getExpenses: async (params) =>
        (await api.get('/reports/expenses', { params })).data,

    getProfitLoss: async (params) =>
        (await api.get('/reports/profit-loss', { params })).data
};

export default reportsService;
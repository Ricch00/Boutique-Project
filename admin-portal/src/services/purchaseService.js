
import api from './api';

const purchaseService = {
  getPurchases: (params = {}) =>
    api.get('/purchases', { params }),

  getPurchaseById: (id) =>
    api.get(`/purchases/${id}`),

  createPurchase: (data) =>
    api.post('/purchases', data),

  receivePurchase: (id) =>
    api.post(`/purchases/${id}/receive`),

  cancelPurchase: (id) =>
    api.patch(`/purchases/${id}/cancel`)
};

export default purchaseService;

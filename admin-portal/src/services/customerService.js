
import api from './api';

const customerService = {
  getCustomers: (params = {}) =>
    api.get('/customers', { params }),

  getCustomerById: (id) =>
    api.get(`/customers/${id}`),

  createCustomer: (data) =>
    api.post('/customers', data),

  updateCustomer: (id, data) =>
    api.put(`/customers/${id}`, data),

  getCustomerPurchases: (id) =>
    api.get(`/customers/${id}/purchases`)
};

export default customerService;

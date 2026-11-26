
import api from './api';

const inventoryService = {
  getStock: (params = {}) =>
    api.get('/inventory/stock', { params }),

  getLowStock: () =>
    api.get('/inventory/low-stock'),

  getMovements: (params = {}) =>
    api.get('/inventory/movements', { params }),

  getSummary: () =>
    api.get('/inventory/summary'),

  receiveStock: (data) =>
    api.post('/inventory/receive', data),

  adjustStock: (data) =>
    api.post('/inventory/adjust', data),

  transferStock: (data) =>
    api.post('/inventory/transfer', data)
};

export default inventoryService;

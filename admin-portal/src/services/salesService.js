
import api from './api';

const salesService = {
  searchProducts: (search = '') =>
    api.get('/sales/products', {
      params: { search }
    }),

  // Look up a product using its exact barcode
  getProductByBarcode: (barcode) =>
    api.get(`/products/barcode/${encodeURIComponent(barcode)}`),

  checkout: (data) =>
    api.post('/sales/checkout', data),

  getSales: (params = {}) =>
    api.get('/sales', { params }),

  getSaleById: (id) =>
    api.get(`/sales/${id}`)
};

export default salesService;

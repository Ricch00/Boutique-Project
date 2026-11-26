
import api from './api';

const productService = {
  getProducts: (params = {}) =>
    api.get('/products', { params }),

  getProduct: (id) =>
    api.get(`/products/${id}`),

  createProduct: (data) =>
    api.post('/products', data),

  updateProduct: (id, data) =>
    api.put(`/products/${id}`, data),

  getCategories: () =>
    api.get('/categories'),

  createCategory: (data) =>
    api.post('/categories', data)
};

export default productService;

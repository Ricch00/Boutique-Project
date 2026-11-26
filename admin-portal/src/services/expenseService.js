
import api from './api';

const expenseService = {
  getExpenses: (params = {}) =>
    api.get('/expenses', { params }),

  getExpenseById: (id) =>
    api.get(`/expenses/${id}`),

  createExpense: (data) =>
    api.post('/expenses', data),

  updateExpense: (id, data) =>
    api.put(`/expenses/${id}`, data),

  deleteExpense: (id) =>
    api.delete(`/expenses/${id}`),

  getSummary: () =>
    api.get('/expenses/summary')
};

export default expenseService;
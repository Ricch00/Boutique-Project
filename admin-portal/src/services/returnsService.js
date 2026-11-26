import api from './api';

const returnsService = {
  getReturns: async () => {
    const response = await api.get('/returns');
    return response.data;
  },
  searchSales: async (receiptNo) => {
  const response = await api.get('/returns/sales/search', {
    params: { receiptNo }
  });

  return response.data;
},

getSaleForReturn: async (saleId) => {
  const response = await api.get(`/returns/sales/${saleId}`);
  return response.data;
},

  getReturnById: async (id) => {
    const response = await api.get(`/returns/${id}`);
    return response.data;
  },

  createReturn: async (returnData) => {
    const response = await api.post('/returns', returnData);
    return response.data;
  },

  completeRefund: async (returnId, refundData = {}) => {
    const response = await api.post(
      `/returns/${returnId}/refund/complete`,
      refundData
    );
    return response.data;
  }
};

export default returnsService;
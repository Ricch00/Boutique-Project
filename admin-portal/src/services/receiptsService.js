
import api from './api';

const receiptsService = {
  getReceipt: async (saleId) => {
    const response = await api.get(`/receipts/${saleId}`);
    return response.data;
  },
};

export default receiptsService;

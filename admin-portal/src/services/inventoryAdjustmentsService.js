
import api from './api';

const inventoryAdjustmentsService = {
    getAll: async () => {
        const response = await api.get('/inventory-adjustments');
        return response.data;
    },

    getById: async (id) => {
        const response = await api.get(`/inventory-adjustments/${id}`);
        return response.data;
    },

    create: async (data) => {
        const response = await api.post('/inventory-adjustments', data);
        return response.data;
    },

    post: async (id) => {
        const response = await api.post(
            `/inventory-adjustments/${id}/post`
        );
        return response.data;
    },

    cancel: async (id) => {
        const response = await api.post(
            `/inventory-adjustments/${id}/cancel`
        );
        return response.data;
    }
};

export default inventoryAdjustmentsService;

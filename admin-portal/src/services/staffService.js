import api from './api';

const staffService = {
    getAll: async () => {
        const response = await api.get('/staff');
        return response.data;
    },

    create: async (data) => {
        const response = await api.post('/staff', data);
        return response.data;
    },

    update: async (id, data) => {
        const response = await api.put(`/staff/${id}`, data);
        return response.data;
    },

    updateStatus: async (id, isActive) => {
        const response = await api.patch(`/staff/${id}/status`, {
            isActive
        });
        return response.data;
    }
};

export default staffService;
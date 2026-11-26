import api from './api';

const systemSettingsService = {
  getSettings: async () => {
    const response = await api.get('/settings');
    return response.data;
  },

  updateSettings: async (settings) => {
    const response = await api.put('/settings', { settings });
    return response.data;
  },
};

export default systemSettingsService;
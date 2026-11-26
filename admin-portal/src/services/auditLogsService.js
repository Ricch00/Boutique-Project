import api from './api';

const auditLogsService = {
  getLogs: async (params) => {
    const response = await api.get('/audit-logs', { params });
    return response.data;
  }
};

export default auditLogsService;

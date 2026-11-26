import api from './api';

const securityService = {
  changePassword: (data) => api.put('/auth/password', data),
  startMfaSetup: () => api.post('/auth/mfa/setup'),
  enableMfa: (code) => api.post('/auth/mfa/enable', { code }),
  disableMfa: (data) => api.post('/auth/mfa/disable', data),
  resetStaffSecurity: (id) => api.patch(`/staff/${id}/security-reset`)
};

export default securityService;

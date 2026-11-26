import api from './api';

const accessControlService = {
  getRolePermissions: async () => {
    const response = await api.get('/access-control');
    return response.data;
  },
  updateRolePermission: (roleId, permissionKey, granted) =>
    api.put('/access-control', { roleId, permissionKey, granted })
};

export default accessControlService;


import api from './api';

const branchService = {
  getBranches: () => api.get('/branches')
};

export default branchService;


import axios from 'axios';

const apiHost = import.meta.env.VITE_API_HOST;

const api = axios.create({
  baseURL: apiHost ? `https://${apiHost}/api` : '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

export default api;

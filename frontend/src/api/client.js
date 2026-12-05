import axios from 'axios';

// Android emulator reaches host PC on 10.0.2.2 (use local Wi-Fi IPv4 for a physical device).
export const API_URL = 'http://10.0.2.2:5000/api';
export const api = axios.create({ baseURL: API_URL, timeout: 10000 });

let unauthorizedHandler = null;

export function setAuthToken(token) {
  api.defaults.headers.common.Authorization = token ? `Bearer ${token}` : '';
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && unauthorizedHandler) {
      unauthorizedHandler(error);
    }
    return Promise.reject(error);
  },
);

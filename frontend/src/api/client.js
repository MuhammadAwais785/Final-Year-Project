import axios from 'axios';

export const API_URL = 'https://final-year-project-bpzf.onrender.com/api';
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

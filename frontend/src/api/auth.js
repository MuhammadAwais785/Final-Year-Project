import { api } from './client';

export const login = (data) => api.post('/auth/login', data);
export const register = (data) => api.post('/auth/register', data);
export const verifyEmail = (data) => api.post('/auth/verify-email', data);
export const logout = () => api.post('/auth/logout');
export const refreshSession = () => api.post('/auth/refresh');
export const forgotPassword = (email) => api.post('/auth/forgot-password', { email });
export const resetPassword = (data) => api.post('/auth/reset-password', data);
export const getMe = () => api.get('/auth/me');
export const updateMe = (data) => api.patch('/auth/me', data);
export const changePassword = (data) => api.post('/auth/change-password', data);
export const deleteMe = (password) => api.delete('/auth/me', { data: { password } });
export const saveAccountPin = (data) => api.put('/auth/pin', data);
export const syncAccountPin = (data) => api.put('/auth/pin/sync', data);
export const verifyAccountPin = (pin) => api.post('/auth/pin/verify', { pin });

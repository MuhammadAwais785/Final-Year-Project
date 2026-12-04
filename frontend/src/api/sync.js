import { api } from './client';

export const syncData = (payload) => api.post('/sync', payload);
export const syncSessions = syncData;
export const getSyncStatus = (childId) =>
  api.get('/sync/status', { params: childId ? { childId } : undefined });

import { api } from './client';

export const getGameActivities = () => api.get('/games/activities');
export const getGameContent = (params) => api.get('/games/content', { params });
export const getBaselineChecklist = () => api.get('/games/baseline-checklist');
export const getChildGameLevels = (childId) => api.get(`/games/levels/${childId}`);
export const getChildGameProgress = (childId, params) =>
  api.get(`/games/progress/${childId}`, { params });
export const getChildGameSessions = (childId, params) =>
  api.get(`/games/sessions/${childId}`, { params });
export const submitGameSession = (payload) => api.post('/games/sessions', payload);

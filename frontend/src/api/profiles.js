import { api } from './client';

// Child profiles of the logged-in guardian (backend: routes/profileRoutes.js).
export const listProfiles = () => api.get('/profiles');
export const createProfile = (profile) => api.post('/profiles', profile);
export const updateProfile = (id, updates) => api.patch(`/profiles/${id}`, updates);
export const deleteProfile = (id, pin, expectedUpdatedAt) =>
  api.delete(`/profiles/${id}/confirmed`, { data: { pin, expectedUpdatedAt } });

export const getChildAvatar = (id) => api.get(`/profiles/${id}/avatar`);
export const saveChildAvatar = (id, avatar) => api.put(`/profiles/${id}/avatar`, avatar);

export const getChildConsent = (id) => api.get(`/profiles/${id}/consent`);
export const saveChildConsent = (id, consent) => api.post(`/profiles/${id}/consent`, consent);
export const purgeChildDerivedData = (id, { withdrawConsent = false } = {}) =>
  api.delete(`/profiles/${id}/consent/derived-data`, {
    params: withdrawConsent ? { withdrawConsent: 'true' } : undefined,
  });

export const getChildGoals = (id) => api.get(`/profiles/${id}/goals`);
export const saveChildGoals = (id, goals) => api.put(`/profiles/${id}/goals`, { goals });

export const getChildBaselines = (id) => api.get(`/profiles/${id}/baselines`);
// An older API rejects this marker instead of silently dropping clarity and timing data.
export const saveChildBaseline = (id, baseline) => api.post(`/profiles/${id}/baselines`,
  baseline.checklistVersion?.startsWith('speech-v2-') ? { ...baseline, speechSchema: 2 } : baseline);

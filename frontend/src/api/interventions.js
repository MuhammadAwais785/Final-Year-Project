import { api } from './client';

export const listInterventions = ({ childId, unacknowledgedOnly } = {}) =>
  api.get('/interventions', {
    params: {
      ...(childId ? { childId } : {}),
      ...(unacknowledgedOnly !== undefined ? { unacknowledgedOnly: String(Boolean(unacknowledgedOnly)) } : {}),
    },
  });

export const logBreakEvent = (payload) => api.post('/interventions/breaks', payload);

export const dismissIntervention = (breakEventId) =>
  api.patch(`/interventions/breaks/${breakEventId}/dismiss`);

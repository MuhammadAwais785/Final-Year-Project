import { api } from './client';

export const listInterventions = ({ childId, unacknowledgedOnly, inbox, openAlertId } = {}) =>
  api.get('/interventions', {
    params: {
      ...(inbox ? { inbox: 'true' } : {}),
      ...(openAlertId ? { openAlertId } : {}),
      ...(childId ? { childId } : {}),
      ...(unacknowledgedOnly !== undefined ? { unacknowledgedOnly: String(Boolean(unacknowledgedOnly)) } : {}),
    },
  });

export const readChannel = (platform) => api.get('/interventions/channel/' + platform);
export const registerChannel = (device) => api.put('/interventions/channel', device);

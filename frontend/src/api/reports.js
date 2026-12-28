import { api } from './client';

export const fetchReports = (childId, { attention, insights, reporting } = {}) =>
  api.get('/reports', { params: childId ? { childId, ...(insights ? { insights: 'true' } : {}),
    ...(reporting ? { report: 'true' } : {}),
    ...(attention === true ? { attention: 'true' } : {}) } : undefined });

export const fetchDashboardAnalytics = (childId, params = {}) =>
  api.get(`/reports/dashboard/${childId}`, { params });

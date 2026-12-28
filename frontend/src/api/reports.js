import { api } from './client';

export const fetchReports = (childId, { attention, insights } = {}) =>
  api.get('/reports', { params: childId ? { childId, ...(insights ? { insights: 'true' } : {}),
    ...(attention === true ? { attention: 'true' } : {}) } : undefined });

export const fetchDashboardAnalytics = (childId, params = {}) =>
  api.get(`/reports/dashboard/${childId}`, { params });

export const fetchReportSummary = (childId, params = {}) =>
  api.get(`/reports/summary/${childId}`, { params });

export const exportReport = (childId, { period = '7d', from, to, format = 'pdf', lang = 'en', preview = false, tzOffsetMinutes } = {}) =>
  api.get(`/reports/export/${childId}`, {
    params: {
      period,
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
      format,
      lang,
      ...(preview ? { preview: 'true' } : {}),
      ...(tzOffsetMinutes !== undefined ? { tzOffsetMinutes } : {}),
    },
    ...(format === 'pdf' ? { responseType: 'arraybuffer' } : {}),
  });

import { api } from './client';

export async function syncData(payload) {
  const records = Object.values(payload).flat();
  const childId = records.find((row) => row.childId)?.childId;
  if (!childId || records.some((row) => row.childId && row.childId !== childId)) throw new Error('Invalid sync batch');
  const response = await api.post('/sync', payload, { headers: { 'X-Sync-Receipt': '1' } });
  const receipt = response.data?.receipt;
  if (receipt?.childId !== childId || receipt.count !== records.length) throw new Error('Missing batch receipt');
  return response;
}

export const getSyncChanges = () => api.get('/sync/changes');
export const getSyncStatus = (childId) =>
  api.get('/sync/status', { params: childId ? { childId } : undefined });

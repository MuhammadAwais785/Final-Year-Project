export function isNetworkError(error) {
  return !error?.response && (error?.code === 'ERR_NETWORK' || error?.message === 'Network Error');
}

export function syncPhase(result) {
  if (result?.battery) return 'battery';
  if ((result?.failed || result?.cancelled) && result.confirmed > 0) return 'partial';
  if (result?.offline) return 'offline';
  if (result?.failed || result?.unauthorized || result?.cancelled || !Number.isInteger(result?.synced)) {
    return 'failed';
  }
  return 'done';
}

export function checkActive(isActive) {
  if (isActive && !isActive()) throw new Error('Sync no longer active');
}

// Recheck after awaits so logout or an account change stops subsequent requests.
export function guardedApi(api, isActive, checkPower) {
  if (!isActive && !checkPower) return api;
  return Object.fromEntries(Object.entries(api).map(([name, call]) => [name, async (...args) => {
    await checkPower?.();
    checkActive(isActive);
    const response = await call(...args);
    checkActive(isActive);
    return response;
  }]));
}

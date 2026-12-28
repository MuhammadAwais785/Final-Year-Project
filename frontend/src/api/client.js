import axios from 'axios';

export const API_URL = 'https://final-year-project-bpzf.onrender.com/api';
export const api = axios.create({ baseURL: API_URL, timeout: 10000 });

let unauthorizedHandler = null;
let tokenRevision = 0;

export function setAuthToken(token) {
  tokenRevision++;
  api.defaults.headers.common.Authorization = token ? `Bearer ${token}` : '';
}

export function acquireBackgroundToken(token) {
  if (!token || unauthorizedHandler || api.defaults.headers.common.Authorization) return null;
  setAuthToken(token);
  const revision = tokenRevision;
  const current = () => tokenRevision === revision && !unauthorizedHandler;
  return {
    current,
    release() { if (tokenRevision === revision) setAuthToken(null); },
  };
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

// Older Render deployments returned these credential failures without an error code.
const legacyCredentialErrors = new Set([
  'Incorrect PIN',
  'Current PIN or account password is required to change your PIN',
  'Current password is incorrect',
  'Incorrect password',
  'Invalid email or password',
]);

export function isCredentialError(error) {
  const { status, data } = error?.response || {};
  return status === 401 && (data?.code === 'INVALID_CREDENTIALS' ||
    (!data?.code && legacyCredentialErrors.has(data?.message)));
}

function shouldEndSession(error) {
  if (error?.response?.status !== 401 || isCredentialError(error)) return false;
  const current = api.defaults.headers.common.Authorization;
  const headers = error.config?.headers ?? error.response.config?.headers;
  const sent = headers?.get?.('Authorization') ?? headers?.Authorization ?? headers?.authorization;
  // A late response for a previous login or a replaced token must not clear a new session.
  return Boolean(current) && sent === current;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (unauthorizedHandler && shouldEndSession(error)) {
      unauthorizedHandler(error);
    }
    return Promise.reject(error);
  },
);

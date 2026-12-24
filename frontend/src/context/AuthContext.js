import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  deleteMe,
  getMe,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
  updateMe,
} from '../api/auth';
import { setAuthToken, setUnauthorizedHandler } from '../api/client';
import { listProfiles } from '../api/profiles';
import {
  clearAuthStorage,
  loadAuthSession,
  loadCachedProfiles,
  saveAuthSession,
  saveCachedProfiles,
} from '../modules/m01_onboarding/authStore';
import { clearLocalPin, migrateLocalPin } from '../modules/m01_onboarding/pinStore';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [guardian, setGuardian] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [initializing, setInitializing] = useState(true);
  const tokenRef = useRef(null);
  const guardianIdRef = useRef(null);

  const refreshProfiles = useCallback(async () => {
    const requestToken = tokenRef.current;
    const response = await listProfiles();
    if (requestToken !== tokenRef.current) return [];
    const list = Array.isArray(response?.data) ? response.data : [];
    setProfiles(list);
    await saveCachedProfiles(list).catch(() => {});
    return list;
  }, []);

  const markPinConfigured = useCallback((id, version) => {
    setGuardian((prev) => {
      if (!prev || prev.id !== id || (prev.hasPin && prev.pinVersion === version)) return prev;
      const updated = { ...prev, hasPin: true, pinVersion: version };
      if (tokenRef.current) {
        saveAuthSession({ token: tokenRef.current, guardian: updated }).catch(() => {});
      }
      return updated;
    });
  }, []);

  const refreshToken = useCallback((nextToken) => {
    if (!nextToken) return;
    tokenRef.current = nextToken;
    setAuthToken(nextToken);
    setGuardian((prev) => {
      if (prev) {
        saveAuthSession({ token: nextToken, guardian: prev }).catch(() => {});
      }
      return prev;
    });
  }, []);

  const logout = useCallback(({ remote = true, deleted = false } = {}) => {
    const activeToken = tokenRef.current;
    const id = guardianIdRef.current;
    guardianIdRef.current = null;
    if (remote && activeToken) {
      logoutRequest().catch(() => {});
    }
    tokenRef.current = null;
    setAuthToken(null);
    setGuardian(null);
    setProfiles([]);
    clearAuthStorage().catch(() => {});
    if (id) clearLocalPin(id, deleted).catch(() => {});
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => logout({ remote: false }));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Restore the saved session on launch. Offline errors keep the cached session.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await loadAuthSession();
        if (!active || !saved) return;

        await migrateLocalPin(saved.guardian);
        if (!active) return;
        guardianIdRef.current = saved.guardian.id;
        tokenRef.current = saved.token;
        setAuthToken(saved.token);
        setGuardian(saved.guardian);
        const cached = await loadCachedProfiles();
        if (!active || tokenRef.current !== saved.token) return;
        if (cached.length > 0) setProfiles(cached);

        if (active) setInitializing(false);

        try {
          const meRes = await getMe();
          if (!active || tokenRef.current !== saved.token) return;
          if (meRes?.data?.guardian) {
            setGuardian(meRes.data.guardian);
            await saveAuthSession({ token: saved.token, guardian: meRes.data.guardian }).catch(() => {});
          }
          await refreshProfiles();
        } catch {
          // The API client handles an invalid session for the active token.
        }
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => { active = false; };
  }, [refreshProfiles]);

  const authenticate = useCallback(async (requestFn, data) => {
    const response = await requestFn(data);
    const { token, guardian: nextGuardian } = response.data;
    await clearLocalPin().catch(() => {}); // Never assign unowned legacy records to a new login.
    guardianIdRef.current = nextGuardian.id;
    tokenRef.current = token;
    setAuthToken(token);
    setGuardian(nextGuardian);
    await saveAuthSession({ token, guardian: nextGuardian }).catch(() => {});
    try {
      await refreshProfiles();
    } catch {
      // Login succeeded even if profile prefetch failed; Parent Portal can retry.
    }
    return response.data;
  }, [refreshProfiles]);

  const login = useCallback((data) => authenticate(loginRequest, data), [authenticate]);
  const register = useCallback(async (data) => {
    const response = await registerRequest(data);
    if (!response?.data?.verificationRequired || !response.data.registrationId) {
      throw new Error('Expected an email verification request');
    }
    return response.data;
  }, []);

  const updateProfile = useCallback(async (updates) => {
    const response = await updateMe(updates);
    const nextGuardian = response?.data?.guardian;
    if (nextGuardian) {
      setGuardian(nextGuardian);
      if (tokenRef.current) {
        await saveAuthSession({ token: tokenRef.current, guardian: nextGuardian }).catch(() => {});
      }
    }
    return nextGuardian;
  }, []);

  const deleteAccount = useCallback(async (password) => {
    await deleteMe(password);
    logout({ remote: false, deleted: true });
  }, [logout]);

  return (
    <AuthContext.Provider
      value={{
        guardian,
        profiles,
        initializing,
        setProfiles,
        refreshProfiles,
        refreshToken,
        markPinConfigured,
        updateProfile,
        deleteAccount,
        login,
        register,
        logout,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

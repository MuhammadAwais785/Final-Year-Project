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
import { removeChildData, retryChildCleanup } from '../modules/m01_onboarding/childDataStore';
import {
  clearAuthStorage,
  loadAuthSession,
  loadCachedProfiles,
  saveAuthSession,
  saveCachedProfiles,
} from '../modules/m01_onboarding/authStore';
import { clearLocalPin, migrateLocalPin } from '../modules/m01_onboarding/pinStore';
import { StorageError } from '../storage/StorageGate';
import { expireReports, watchReportExpiry } from '../modules/m10_reports/reportCache';
import { stopBackgroundSync } from '../modules/m08_sync/backgroundSync';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [guardian, setGuardian] = useState(null);
  const [profiles, publishProfiles] = useState([]);
  const profilesRef = useRef([]);
  // A failed or pending list request must never be treated as a new account.
  const [profilesReady, setProfilesReady] = useState(false);
  const profileRevision = useRef(0);
  const [initializing, setInitializing] = useState(true);
  const [storageFailed, setStorageFailed] = useState(false);
  const tokenRef = useRef(null);
  const guardianIdRef = useRef(null);

  const setProfiles = useCallback((list) => {
    profilesRef.current = list;
    publishProfiles(list);
  }, []);

  const refreshProfiles = useCallback(async () => {
    const requestToken = tokenRef.current;
    const revision = ++profileRevision.current;
    const response = await listProfiles();
    if (requestToken !== tokenRef.current || revision !== profileRevision.current) return [];
    const list = response?.data;
    if (!Array.isArray(list) || list.some((p) => !p?._id || (p.guardian && p.guardian !== guardianIdRef.current))) {
      throw new Error('Invalid profile list');
    }
    const removed = profilesRef.current.filter((old) => !list.some((p) => p._id === old._id));
    setProfiles(list);
    setProfilesReady(true);
    await saveCachedProfiles(list).catch(() => {});
    await Promise.all(removed.map((profile) => removeChildData(profile._id).catch(() => {})));
    return list;
  }, [setProfiles]);

  // The create response is authoritative even if the connection drops immediately afterwards.
  const rememberProfile = useCallback(async (profile, { existing = false } = {}) => {
    if (!guardian?.id || guardianIdRef.current !== guardian.id || !profile?._id ||
        (profile.guardian && profile.guardian !== guardian.id)) return false;
    const current = profilesRef.current;
    const found = current.some((p) => p._id === profile._id);
    if (existing && !found) return false;
    profileRevision.current++;
    const next = found ? current.map((p) => p._id === profile._id ? profile : p) : [...current, profile];
    setProfiles(next);
    await saveCachedProfiles(next);
    return true;
  }, [guardian?.id, setProfiles]);

  const forgetProfile = useCallback(async (id) => {
    const jobs = [];
    if (guardian?.id && guardianIdRef.current === guardian.id) {
      profileRevision.current++;
      const next = profilesRef.current.filter((p) => p._id !== id);
      setProfiles(next);
      jobs.push(saveCachedProfiles(next));
    }
    jobs.push(removeChildData(id));
    await Promise.all(jobs);
  }, [guardian?.id, setProfiles]);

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

  useEffect(watchReportExpiry, []);

  const logout = useCallback(({ remote = true, deleted = false } = {}) => {
    const activeToken = tokenRef.current;
    const id = guardianIdRef.current;
    guardianIdRef.current = null;
    if (remote && activeToken) {
      logoutRequest().catch(() => {});
    }
    tokenRef.current = null;
    setAuthToken(null);
    stopBackgroundSync();
    expireReports(true).catch(() => {});
    setGuardian(null);
    setProfiles([]);
    setProfilesReady(false);
    clearAuthStorage().catch(() => {});
    if (id) clearLocalPin(id, deleted).catch(() => {});
  }, [setProfiles]);

  useEffect(() => {
    setUnauthorizedHandler(() => logout({ remote: false }));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Publish the owner only after the encrypted profile cache and PIN are available.
  useEffect(() => {
    if (storageFailed) return undefined;
    let active = true;
    (async () => {
      try {
        await retryChildCleanup().catch(() => {});
        const saved = await loadAuthSession();
        if (!active || !saved) return;

        await migrateLocalPin(saved.guardian);
        const cached = await loadCachedProfiles();
        if (!active) return;
        guardianIdRef.current = saved.guardian.id;
        tokenRef.current = saved.token;
        setAuthToken(saved.token);
        setGuardian(saved.guardian);
        const owned = cached.filter((p) => p?._id && (!p.guardian || p.guardian === saved.guardian.id));
        if (owned.length > 0) setProfiles(owned);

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
      } catch {
        if (active) setStorageFailed(true);
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => { active = false; };
  }, [refreshProfiles, setProfiles, storageFailed]);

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
    const owner = guardianIdRef.current;
    const profilesToRemove = profilesRef.current;
    await deleteMe(password);
    if (!owner || guardianIdRef.current !== owner) return;
    logout({ remote: false, deleted: true });
    await Promise.all(profilesToRemove.map((profile) => removeChildData(profile._id).catch(() => {})));
  }, [logout]);

  if (storageFailed) return <StorageError retry={() => {
    setInitializing(true);
    setStorageFailed(false);
  }} />;

  return (
    <AuthContext.Provider
      value={{
        guardian,
        profiles,
        profilesReady,
        rememberProfile,
        forgetProfile,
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

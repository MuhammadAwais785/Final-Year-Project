import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteProfile, updateProfile } from '../../api/profiles';
import { useAuth } from '../../context/AuthContext';
import { getPendingCount } from '../m08_sync/pendingSync';

// Keep the identity and original values fixed for the whole edit, including PIN entry.
export default function useManageChild({ childId, pinStore, offline, onDone }) {
  const { profiles, rememberProfile, forgetProfile, refreshProfiles } = useAuth();
  const current = profiles.find((p) => p._id === childId);
  const [profile] = useState(current);
  const [step, setStep] = useState('edit');
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const working = useRef(false);
  const mounted = useRef(true);
  const done = useRef(onDone);

  useEffect(() => { done.current = onDone; }, [onDone]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (step !== 'review') return undefined;
    let active = true;
    setPending(null);
    getPendingCount(childId).then((n) => { if (active) setPending(n); }).catch(() => {});
    return () => { active = false; };
  }, [childId, step]);

  useEffect(() => {
    if (offline && !busy && step === 'pin') setStep('review');
  }, [offline, busy, step]);

  const conflict = !profile || !current ? 'gone' :
    profile.updatedAt !== current.updatedAt ? 'changed' : null;
  const begin = useCallback(() => {
    if (working.current || !mounted.current || offline || conflict) return false;
    working.current = true;
    setBusy(true);
    setMessage(null);
    return true;
  }, [offline, conflict]);
  const finish = useCallback(() => {
    working.current = false;
    if (mounted.current) setBusy(false);
  }, []);

  const save = async (values) => {
    const changes = Object.fromEntries(Object.entries(values).filter(([field, value]) => profile[field] !== value));
    if (!Object.keys(changes).length) return setMessage('unchanged');
    if (!begin()) return;
    try {
      const { data } = await updateProfile(childId, { ...changes, expectedUpdatedAt: profile.updatedAt });
      if (data?._id !== childId || Object.keys(changes).some((key) => changes[key] !== data[key])) {
        throw new Error('Profile change not confirmed');
      }
      const saved = await rememberProfile(data, { existing: true }).catch(() => 'cache');
      if (mounted.current && saved) done.current(saved === 'cache' ? 'cache' : 'profile');
      else if (mounted.current) setMessage('gone');
    } catch (error) {
      const status = error.response?.status;
      if (status === 409 || status === 404) await refreshProfiles().catch(() => {});
      if (mounted.current) setMessage(status === 409 ? 'changed' : status === 404 ? 'gone' : 'retry');
    } finally {
      finish();
    }
  };

  const refresh = async () => {
    if (!begin()) return;
    try {
      await refreshProfiles();
    } catch {
      if (mounted.current) setMessage('refreshFailed');
    } finally {
      finish();
    }
  };

  // The PIN is passed straight through to the protected request, never kept in navigation or storage.
  const confirmation = useMemo(() => ({
    ...pinStore,
    checkPin: async (pin, onAttemptsLeft) => {
      if (!begin()) throw new Error('Profile unavailable');
      try {
        return await pinStore.checkPin(pin, onAttemptsLeft, async (entered) => {
          if (!mounted.current) throw new Error('Profile closed');
          const { data } = await deleteProfile(childId, entered, profile.updatedAt);
          if (!data?.deleted || data.id !== childId) throw new Error('Deletion not confirmed');
          const result = await forgetProfile(childId).then(() => 'removed', () => 'cleanup');
          if (mounted.current) done.current(result);
        });
      } catch (error) {
        // PIN failures and lockouts are handled by the shared PIN store and screen.
        const status = error.response?.status;
        if (mounted.current && status !== 429 && status !== 401) {
          setStep('review');
          setMessage(status === 404 ? 'serverUpdate' : status === 409 ? 'changed' : 'removeFailed');
        }
        throw error;
      } finally {
        finish();
      }
    },
  }), [pinStore, childId, profile, forgetProfile, begin, finish]);

  const move = (next) => {
    if (working.current) return;
    setMessage(null);
    setStep(next);
  };

  return {
    profile, step, move, pending, busy, confirmation, save, refresh, conflict,
    message: conflict || (offline ? 'online' : message),
    clearMessage: () => setMessage(null),
  };
}

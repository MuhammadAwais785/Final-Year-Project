import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { beginSetup, finishSetup, readSetup, skipScreening } from './setupStore';

// Screen transitions are local to the PIN-protected route. Only confirmed records survive a lock.
export default function useGuidedSetup(resumeId, syncChild) {
  const { rememberProfile } = useAuth();
  const [id, setId] = useState(resumeId);
  const [view, setView] = useState({ step: resumeId ? 'loading' : 'welcome' });
  const activeRequest = useRef(null);
  const retry = useRef(null);

  const run = useCallback(async (operation) => {
    const request = {};
    activeRequest.current = request;
    setView({ step: 'loading' });
    try {
      const next = await operation();
      if (request === activeRequest.current) {
        retry.current = null;
        setView(next);
      }
    } catch {
      if (request !== activeRequest.current) return;
      retry.current = operation;
      setView({ step: 'error' });
    }
  }, []);

  useEffect(() => {
    if (resumeId) run(() => readSetup(resumeId));
    return () => { activeRequest.current = null; };
  }, [resumeId, run]);

  // A PIN lock may unmount the form before the server confirms the new profile.
  const cacheProfile = async (profile) => {
    await beginSetup(profile._id);
    if (!await rememberProfile(profile)) throw new Error('The account changed');
    return { step: 'permissions' };
  };

  const profileSaved = (profile) => {
    setId(profile._id);
    // Never repeat the server POST when a local write fails.
    run(() => cacheProfile(profile));
  };

  const sync = () => syncChild(id, true);
  const resume = () => run(() => readSetup(id));
  const skip = () => run(async () => {
    await skipScreening(id);
    return { step: 'goals', skipped: true };
  });

  return {
    id, view, sync, resume, skip, profileSaved, cacheProfile,
    retry: () => run(retry.current),
    start: () => setView({ step: 'profile' }),
    screen: () => setView({ step: 'baseline' }),
    goalsSaved: () => { sync(); run(() => finishSetup(id)); },
  };
}

import { useEffect, useState } from 'react';
import { hasSeenWelcome, rememberWelcome } from './welcomeStore';

export default function useWelcomeFlow(signedIn) {
  const [entry, setEntry] = useState(null);

  useEffect(() => {
    if (signedIn) {
      // Existing installations with a saved session skip the introduction after logout too.
      if (entry === null || entry === 'welcome') rememberWelcome();
      if (entry !== 'login') setEntry('login');
      return undefined;
    }
    if (entry !== null) return undefined;
    let current = true;
    hasSeenWelcome().then((seen) => {
      if (current) setEntry(seen ? 'login' : 'welcome');
    });
    return () => { current = false; };
  }, [signedIn, entry]);

  function finishWelcome(mode) {
    setEntry(mode);
    rememberWelcome();
  }

  return { entry, finishWelcome, replayWelcome: () => setEntry('welcome') };
}

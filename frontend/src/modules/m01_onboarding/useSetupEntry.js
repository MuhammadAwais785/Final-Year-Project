import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useChildProfile } from '../../context/ChildProfileContext';
import { needsSetup } from './setupStore';

// Offer once per screen visit. Back and "Continue later" must never reopen the guide in a loop.
// With siblings, let the parent select which child's setup to resume.
export default function useSetupEntry(navigation, destination, autoOpen = true) {
  const { profiles, profilesReady } = useAuth();
  const { child } = useChildProfile();
  const id = child?._id;
  // Deleting the last profile is a deliberate empty state. Let the parent choose Add child.
  const hadProfiles = useRef(false);
  useEffect(() => { if (profiles.length) hadProfiles.current = true; }, [profiles.length]);
  const first = profilesReady && profiles.length === 0 && !id;
  const single = profiles.length === 1 && profiles[0]._id === id;
  const offered = useRef(false);
  const [pendingId, setPendingId] = useState(null);

  useFocusEffect(useCallback(() => {
    let current = true;
    const check = async () => {
      if (!first && !id) return;
      const pending = id && await needsSetup(id).catch(() => null);
      if (!current || !navigation.isFocused()) return;
      // On read failure offer a manual retry without taking over a returning family's home.
      if (destination === 'GuidedSetup') setPendingId(pending !== false ? id : null);
      const show = (first && !hadProfiles.current) || (single && pending);
      if (autoOpen && !offered.current && show) {
        offered.current = true;
        navigation.navigate(destination, destination === 'GuidedSetup' && id ? { resumeId: id } : undefined);
      }
    };
    check();
    return () => { current = false; };
  }, [destination, first, id, navigation, single, autoOpen]));

  return !!id && pendingId === id;
}

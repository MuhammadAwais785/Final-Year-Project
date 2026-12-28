import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { useChildProfile } from '../../../context/ChildProfileContext';
import { useAuth } from '../../../context/AuthContext';
import { subscribeConsent } from '../../m01_onboarding/consentStore';
import { createSpeechCheck } from './speechCheck';
import { SpeechCheckContext } from './SpeechCheckContext';

// Mounted only in development. Changing the account, selected profile or
// practice language drops the entire check without remounting navigation.
export default function SpeechCheckProvider({ children }) {
  const { guardian } = useAuth();
  const { child } = useChildProfile();
  const childId = child?._id;
  const owner = guardian?.id;
  const language = child?.language;
  const check = useMemo(() => owner && childId && language ? createSpeechCheck() : null, [owner, childId, language]);
  useEffect(() => {
    if (!check) return undefined;
    const unsubscribe = subscribeConsent(childId, (consent) => {
      if (!consent.audioLocalAllowed) check.clear();
    });
    return () => {
      unsubscribe();
      check.clear();
    };
  }, [check, childId]);

  return <SpeechCheckContext.Provider value={check}>
    {check && <CheckWindow check={check} />}
    {children}
  </SpeechCheckContext.Provider>;
}

function CheckWindow({ check }) {
  const expires = useSyncExternalStore(check.subscribe, () => check.snapshot().expires);
  useEffect(() => {
    if (!expires) return undefined;
    const timer = setTimeout(() => check.finish(true), Math.max(0, expires - Date.now()));
    const unsubscribe = NetInfo.addEventListener(check.network);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [check, expires]);

  return null;
}

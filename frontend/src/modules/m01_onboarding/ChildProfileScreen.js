import React, { useEffect, useRef, useState } from 'react';
import { createProfile } from '../../api/profiles';
import { FieldError } from '../../components/FieldText';
import ParentPage, { ParentCard, ParentIntro } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useAuth } from '../../context/AuthContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import ChildProfileForm from './ChildProfileForm';
import { CHILD_PROFILE_TEXT } from './childProfileText';

/**
 * UI-02 / FR-1 (design: add_a_child): add a child profile and save it to the guardian's account.
 * On success the new child becomes the active child and onSaved(profile) is called.
 */
export default function ChildProfileScreen({ onBack, onSaved, onSavedWhileAway, language, progress }) {
  const lang = useScreenLanguage(language);
  const t = CHILD_PROFILE_TEXT[lang];
  const { addOrSelectChild } = useChildProfile();
  const { refreshProfiles } = useAuth() || {};
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const savingRef = useRef(false); // blocks a second tap before React re-renders

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const save = async (profile) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const { data } = await createProfile(profile);
      if (!mounted.current) {
        await onSavedWhileAway?.(data);
        return;
      }
      addOrSelectChild(data);
      onSaved?.(data);
    } catch (e) {
      const status = e.response?.status;
      if (status === 409) refreshProfiles?.().catch(() => {});
      if (mounted.current) setError(status === 409 ? 'full' : status === 401 ? 'sessionEnded' : 'saveFailed');
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return <ParentPage title={t.title} language={lang} onBack={onBack}>
    {progress}
    <ParentIntro title={t.intro} description={t.hint} language={lang}
      image={require('../../assets/welcome/play.png')} />
    <ParentCard>
      <ChildProfileForm onSubmit={save} language={lang} disabled={saving || error === 'full'} submitTitle={saving ? t.saving : t.save} />
      <FieldError language={lang}>{error && t[error]}</FieldError>
    </ParentCard>
  </ParentPage>;
}

import React, { useEffect, useRef, useState } from 'react';
import { createProfile } from '../../api/profiles';
import { FieldError } from '../../components/FieldText';
import ParentPage, { ParentCard, ParentIntro } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import ChildProfileForm from './ChildProfileForm';
import { CHILD_PROFILE_TEXT } from './childProfileText';

/**
 * UI-02 / FR-1 (design: add_a_child): add a child profile and save it to the guardian's account.
 * On success the new child becomes the active child and onSaved(profile) is called.
 */
export default function ChildProfileScreen({ onBack, onSaved, language }) {
  const lang = useScreenLanguage(language);
  const t = CHILD_PROFILE_TEXT[lang];
  const { setChild } = useChildProfile();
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
      if (!mounted.current) return;
      setChild(data);
      onSaved?.(data);
    } catch (e) {
      if (mounted.current) setError(e.response?.status === 401 ? 'session' : 'network');
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return <ParentPage title={t.title} language={lang} onBack={onBack}>
    <ParentIntro title={t.intro} description={t.hint} language={lang}
      image={require('../../assets/welcome/play.png')} />
    <ParentCard>
      <ChildProfileForm onSubmit={save} language={lang} disabled={saving} submitTitle={saving ? t.saving : t.save} />
      <FieldError language={lang}>{error && (error === 'session' ? t.sessionEnded : t.saveFailed)}</FieldError>
    </ParentCard>
  </ParentPage>;
}

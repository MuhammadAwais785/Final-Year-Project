import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import ParentPage, { ParentIntro, ParentLoading, ProfileName } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, spacing, textStyle } from '../../theme';
import { GOALS } from '../../utils/constants';
import { loadLastCompleted } from './baselineStore';
import GoalCard from './GoalCard';
import { GOAL_TYPES, addableGoals, suggestGoals, validateGoals } from './goals';
import { GOALS_TEXT } from './goalsText';
import { getGoals, saveGoals } from './goalsStore';

/**
 * Goals (UI-05, FR-3, BR-7; design: goals). Shows the saved goals, or goals suggested from the baseline,
 * and lets the parent edit, add (up to the limit) and remove them. Parent screen: neutral style.
 * `language` ('en' or 'ur') wins when given, otherwise the shared parent language (UI-8).
 */
export default function GoalsScreen({ childId, language: languageProp, onSaved, onBack }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile();
  const id = childId ?? child?._id;
  return <GoalEditor key={id} id={id} child={id === child?._id ? child : null}
    language={language} onSaved={onSaved} onBack={onBack} />;
}

function GoalEditor({ id, child, language, onSaved, onBack }) {
  const t = GOALS_TEXT[language];
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [goals, setGoals] = useState(null);
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setLoadError(false);
    (async () => {
      const saved = id ? await getGoals(id, { strict: true }) : null;
      const baseline = saved || !id ? null : await loadLastCompleted(id);
      if (active) setGoals(saved || suggestGoals(baseline, child?.age));
    })().catch(() => { if (active) setLoadError(true); });
    return () => { active = false; mounted.current = false; };
  }, [id, child?.age, reload]);

  const edit = (setter) => { setter(); setErrors([]); setSaveError(false); };
  const change = (goalId, fields) => edit(() => setGoals((list) => list.map((g) => (g.id === goalId ? { ...g, ...fields } : g))));
  const remove = (goalId) => edit(() => setGoals((list) => list.filter((g) => g.id !== goalId)));
  const add = (goal) => edit(() => setGoals((list) => [...list, goal]));

  const save = async () => {
    if (busy.current) return; // a second tap before React re-renders
    const result = validateGoals(goals);
    if (!result.valid) { setErrors(result.errors); return; }
    busy.current = true;
    setSaveError(false);
    setSaving(true);
    try {
      await saveGoals(id, goals);
      if (mounted.current) onSaved?.(goals);
    } catch {
      if (mounted.current) setSaveError(true);
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const page = { title: t.title, onBack, language };
  if (!goals) return <ParentPage {...page}>
    <ParentLoading language={language} error={loadError && t.loadFailed} onRetry={() => setReload((n) => n + 1)} />
  </ParentPage>;

  const options = addableGoals(goals);
  const listError = errors.find((e) => e.index === null)?.code;
  return <ParentPage {...page}>
    <ParentIntro icon="child" language={language}>
      <ProfileName language={language}>{child?.name}</ProfileName>
      <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.muted]}>
        {goals.length ? t.intro(goals.length) : t.empty}
      </Text>
    </ParentIntro>
    {goals.map((goal, index) => <GoalCard key={goal.id} goal={goal} index={index} language={language}
      disabled={saving} error={errors.find((e) => e.index === index)?.code} onChange={change} onRemove={remove} />)}
    <FieldError language={language}>{listError && t.errors[listError]}</FieldError>
    {options.length > 0 ? <View style={styles.adds}>
      <Text style={[textStyle('label', language), styles.muted]}>{t.add}</Text>
      {options.map((goal) => <ActionButton key={goal.type} testID={`add-${goal.type}`} variant="soft"
        language={language} leading={<ParentIcon name="add" />} disabled={saving}
        title={goal.type === GOAL_TYPES.SKILL ? t.skills[goal.skill] : t[goal.type]} onPress={() => add(goal)} />)}
    </View> : goals.length >= GOALS.MAX &&
      <Text testID="goals-full" style={[textStyle('label', language), styles.muted]}>{t.full}</Text>}
    <FieldError language={language}>{saveError && t.saveFailed}</FieldError>
    <ActionButton testID="save-goals" language={language} variant="brand"
      title={saving ? t.saving : t.save} disabled={saving} onPress={save} />
  </ParentPage>;
}

const styles = StyleSheet.create({
  muted: { color: colors.welcomeBody },
  adds: { gap: spacing.sm },
});

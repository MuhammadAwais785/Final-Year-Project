import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentPage, { ParentIntro, ParentLoading, ProfileName } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, textStyle } from '../../theme';
import GoalCard from './GoalCard';
import { GOAL_TYPES, hasSetupGoals, toggleSkill, validateGoals } from './goals';
import PracticeSkillPicker from './PracticeSkillPicker';
import { GOALS_TEXT } from './goalsText';
import { loadGoalPlan, saveGoals } from './goalsStore';

/**
 * Both onboarding and the Parent Portal edit the same three parts of the child's plan (FR-3, BR-7).
 * `language` ('en' or 'ur') wins when given, otherwise the shared parent language (UI-8).
 */
export default function GoalsScreen({ childId, language: languageProp, onSaved, onBack, progress }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile();
  const id = childId ?? child?._id;
  return <GoalEditor key={id} id={id} child={id === child?._id ? child : null}
    language={language} onSaved={onSaved} onBack={onBack} progress={progress} />;
}

function GoalEditor({ id, child, language, onSaved, onBack, progress }) {
  const t = GOALS_TEXT[language];
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [plan, setPlan] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setLoadError(false);
    loadGoalPlan(id, child?.age, child?.language)
      .then((loaded) => { if (active) setPlan(loaded); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; mounted.current = false; };
  }, [id, child?.age, child?.language, reload]);

  const edit = (update) => {
    setPlan((prev) => ({ ...prev, goals: update(prev.goals) }));
    setSaveError(false);
  };
  const change = (goalId, target) => edit((list) => list.map((g) => g.id === goalId ? { ...g, target } : g));

  const page = { title: t.title, onBack, language };
  if (!plan) return <ParentPage {...page}>
    <ParentLoading language={language} error={loadError && t.loadFailed} onRetry={() => setReload((n) => n + 1)} />
  </ParentPage>;

  const { goals } = plan;
  const skills = goals.filter((goal) => goal.type === GOAL_TYPES.SKILL).map((goal) => goal.skill);
  const { errors } = validateGoals(goals);
  const problem = hasSetupGoals(goals) ? errors[0]?.code : 'needed';
  const save = async () => {
    if (busy.current || problem) return;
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

  return <ParentPage {...page}>
    {progress}
    <ParentIntro icon="child" language={language}>
      <ProfileName language={language}>{child?.name}</ProfileName>
      <Text style={[textStyle('label', language), styles.muted]}>{t[plan.intro]}</Text>
    </ParentIntro>
    {goals.map((goal, index) => goal.type !== GOAL_TYPES.SKILL &&
      <GoalCard key={goal.id} goal={goal} index={index} language={language}
        disabled={saving} error={errors.find((e) => e.index === index)?.code} onChange={change} />)}
    <PracticeSkillPicker skills={skills} suggestions={plan.suggestions} language={language} disabled={saving}
      onToggle={(skill) => edit((list) => toggleSkill(list, skill))} />
    <FieldError language={language}>{saveError && t.saveFailed}</FieldError>
    <FieldError language={language}>{problem && t.errors[problem]}</FieldError>
    <ActionButton testID="save-goals" language={language} variant="brand"
      title={saving ? t.saving : t.save} disabled={saving || !!problem} onPress={save} />
  </ParentPage>;
}

const styles = StyleSheet.create({
  muted: { color: colors.welcomeBody },
});

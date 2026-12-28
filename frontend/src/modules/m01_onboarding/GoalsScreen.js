import React from 'react';
import { StyleSheet, Text } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentPage, { ParentCard, ParentIntro, ParentLoading, ProfileName } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, textStyle } from '../../theme';
import GoalCard from './GoalCard';
import { GOAL_TYPES } from './goals';
import PracticeSkillPicker from './PracticeSkillPicker';
import { GOALS_TEXT } from './goalsText';
import { SCHEDULE_TEXT } from './goalScheduleText';
import useGoalEditor from './useGoalEditor';

/**
 * Both onboarding and the Parent Portal edit the same three parts of the child's plan (FR-3, BR-7).
 * `language` ('en' or 'ur') wins when given, otherwise the shared parent language (UI-8).
 */
export default function GoalsScreen({ childId, language: languageProp, onSaved, onBack, progress, reviewSkill }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile();
  const id = childId ?? child?._id;
  return <GoalEditor key={id} id={id} child={id === child?._id ? child : null}
    language={language} onSaved={onSaved} onBack={onBack} progress={progress} reviewSkill={reviewSkill} />;
}

function ScreeningReview({ draft, language, disabled, onReview }) {
  const t = SCHEDULE_TEXT[language];
  const label = [textStyle('label', language), styles.muted];
  if (!draft.recommendations.length) return null;
  const [words, minutes] = draft.recommendations;
  return <ParentCard icon="bulb" title={t.review} language={language}>
    <Text style={label}>{t.compare(words.target, minutes.target)}</Text>
    {draft.review ? <>
      <ActionButton variant="soft" language={language} title={t.apply} disabled={disabled} onPress={() => onReview(true)} />
      <ActionButton variant="quiet" language={language} title={t.keep} disabled={disabled} onPress={() => onReview(false)} />
    </> : <Text style={label} accessibilityLiveRegion="polite">{t.reviewed}</Text>}
  </ParentCard>;
}

function GoalEditor({ id, child, language, onSaved, onBack, progress, reviewSkill }) {
  const t = GOALS_TEXT[language];
  const copy = SCHEDULE_TEXT[language];
  const editor = useGoalEditor(id, child?.age, child?.language, onSaved);
  const { draft, blocked, errors, saveError, saving } = editor;
  const page = { title: t.title, onBack, language };
  if (!draft) return <ParentPage {...page}>
    <ParentLoading language={language} error={editor.loadError && t.loadFailed} onRetry={editor.reload} />
  </ParentPage>;

  const skills = draft.goals.filter((goal) => goal.type === GOAL_TYPES.SKILL).map((goal) => goal.skill);
  const cards = (topic) => draft.goals.map((goal, index) => {
    if ((goal.type === GOAL_TYPES.SKILL) !== topic) return null;
    return <GoalCard key={goal.id} goal={goal} index={index} language={language}
      previous={draft.previous.get(goal.id)} disabled={blocked} error={errors.find((e) => e.index === index)?.code}
      onChange={editor.replace} onAction={(action) => editor.lifecycle(goal.id, action)} />;
  });
  const issue = errors[0]?.code;
  return <ParentPage {...page}>
    {progress}
    <ParentIntro icon="child" language={language}>
      <ProfileName language={language}>{child?.name}</ProfileName>
      <Text style={[textStyle('label', language), styles.muted]}>{t[draft.intro]}</Text>
      {draft.adjusted && <Text style={[textStyle('label', language), styles.muted]}>{copy.adjusted}</Text>}
    </ParentIntro>
    <ScreeningReview draft={draft} language={language} disabled={blocked} onReview={editor.review} />
    {cards(false)}
    <PracticeSkillPicker skills={skills} suggestions={draft.suggestions} language={language} disabled={blocked}
      reviewSkill={reviewSkill} onToggle={editor.toggle} />
    {cards(true)}
    <FieldError language={language}>{saveError === 'stale' ? copy.stale : saveError && t.saveFailed}</FieldError>
    {saveError === 'stale' && <ActionButton variant="soft" title={copy.reload} language={language} onPress={editor.reload} />}
    <FieldError language={language}>{draft.review ? copy.review : issue && t.errors[issue]}</FieldError>
    <ActionButton testID="save-goals" language={language} variant="brand"
      title={saving ? t.saving : t.save} disabled={blocked || !!issue || draft.review} onPress={editor.save} />
  </ParentPage>;
}

const styles = StyleSheet.create({
  muted: { color: colors.welcomeBody },
});

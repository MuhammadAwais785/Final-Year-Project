import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, textStyle } from '../../theme';
import { getPracticeHistory } from '../m03_games/sessionStore';
import { needsGoalReview } from './goalPlan';
import { deadline, evaluateGoalsProgress } from './goalRules';
import { SCHEDULE_TEXT } from './goalScheduleText';
import { GOALS_TEXT } from './goalsText';
import { getGoals, goalBaseline } from './goalsStore';

async function reviewReason(childId, childLanguage) {
  const goals = await getGoals(childId);
  if (!goals?.length) return null;
  const baseline = await goalBaseline(childId, childLanguage).catch(() => null);
  if (needsGoalReview(goals, baseline)) return 'review';
  const now = Date.now();
  const due = goals.filter(({ plan }) => plan && !plan.closedAt && now >= deadline(plan));
  if (!due.length) return null;
  const history = await getPracticeHistory(childId);
  const items = evaluateGoalsProgress({ childId, goals: due, ...history, now });
  return items.some((item) => item.status === 'expired') ? 'reminder' : null;
}

export default function GoalReviewNotice({ childId, childLanguage, language, onReview, syncing }) {
  const [reason, setReason] = useState(null);
  const t = SCHEDULE_TEXT[language];
  useEffect(() => {
    let active = true;
    reviewReason(childId, childLanguage).then((notice) => {
      if (active) setReason(notice);
    }).catch(() => { if (active) setReason(null); });
    return () => { active = false; };
  }, [childId, childLanguage, syncing]);

  if (!reason) return null;
  return <ParentCard icon="target" language={language} title={GOALS_TEXT[language].title}>
    <Text style={[textStyle('label', language), { color: colors.welcomeBody }]}>{t[reason]}</Text>
    <ActionButton variant="soft" title={t.reviewGoals} language={language} onPress={onReview} />
  </ParentCard>;
}

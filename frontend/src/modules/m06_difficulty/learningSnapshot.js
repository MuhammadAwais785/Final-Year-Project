import { difficultyReport, summarizeActivityLevels } from '../../../../backend/src/shared/levelProgress';
import { getGoals, goalBaseline } from '../m01_onboarding/goalsStore';
import { summariseBaseline } from '../m01_onboarding/baselineAnalysis';
import { practiceFocus } from '../m03_games/practiceFocus';
import { loadPreferences } from './difficultyStore';
import { buildLearningPath } from './learningPath';

// Keep history scoped to one child for goals, level replay and word review.
// Optional goals and screening must not block practice if storage is unavailable.
export async function learningSnapshot({ _id: childId, age, language }, history, { withLog = false } = {}) {
  const [goals, record, preferences] = await Promise.all([
    getGoals(childId).catch(() => null),
    goalBaseline(childId, language).catch(() => null),
    loadPreferences(childId),
  ]);
  const sessions = (history.sessions ?? []).filter((s) => s.childId === childId);
  const input = { ...history, sessions, childId, age };
  const baseline = summariseBaseline(record);
  const focus = practiceFocus(goals, input);
  const { levels, evaluations } = withLog ? difficultyReport(input) : { levels: summarizeActivityLevels(input) };
  const path = buildLearningPath({ levels, baseline, focus, sessions, age, preferences });
  return { path, sessions, baseline, evaluations };
}

// Only the parent editor needs the full journal and an editable selection.
export async function difficultySettings(child, history) {
  const { path, evaluations } = await learningSnapshot(child, history, { withLog: true });
  const preferences = {};
  for (const plan of Object.values(path.plans)) {
    if (plan.manualLevel) preferences[plan.activity] = plan.level;
  }
  return { ...path, evaluations, preferences };
}

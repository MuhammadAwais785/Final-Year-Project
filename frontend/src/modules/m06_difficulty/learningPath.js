import { ACTIVITIES, practiceIds } from '../../../../backend/src/shared/practiceCatalog';
import { RULES } from '../../../../backend/src/shared/levelProgress';
import { paceFor, RECENT_ROUNDS } from '../../../../backend/src/shared/difficultyPolicy';
import { isSoundFocus } from '../../../../backend/src/shared/soundSessions';
import { isScored } from '../../../../backend/src/shared/baselinePolicy';
import { activityOf, pictureArea } from '../m01_onboarding/goalRules';
import { SKILLS } from '../m01_onboarding/goals';

const activities = Object.values(ACTIVITIES);
const GOAL_BONUS = 20;
const REVIEW_BONUS = 15;
const BASE_WEIGHT = 25;

export const repeatedMiss = (target) => target.misses >= 2;

// Until a skill has enough new answers, its own screening is a small prior.
// A missing area has no score. It must never be presented as a failure.
function skillEvidence(skill, entry, baseline, focus) {
  const { activity, targets } = entry;
  const initial = baseline?.areas?.find((area) => area.skill === skill);
  let scored = 0;
  let correct = 0;
  let missed = false;
  let repeated = false;
  for (const target of targets) {
    if (activity === ACTIVITIES.OBJECT_NAMING && pictureArea[target.id] !== skill) continue;
    scored += target.scored;
    correct += target.correct;
    if (target.misses) missed = true;
    if (repeatedMiss(target)) repeated = true;
  }
  const weight = Math.min(initial?.attempted || 0, Math.max(0, RULES.MIN_SCORED - scored));
  const prior = weight ? weight * initial.named / initial.attempted : 0;
  const accuracy = scored + weight ? Math.round(100 * (correct + prior) / (scored + weight)) : null;
  const goal = focus[activity]?.includes(skill);
  const weak = accuracy !== null && accuracy < RULES.ACCURACY * 100;
  const review = repeated || (weak && scored >= RULES.MIN_SCORED) ||
    (entry.lastEvaluation?.reason === 'review' && missed);
  const priority = (weak ? 100 - accuracy : 0) + (goal ? GOAL_BONUS : 0) + (repeated ? REVIEW_BONUS : 0);
  return { skill, activity, accuracy, weak, review, priority };
}

// Recommend a game, never force one. Compare each game's share of recent
// practice with its weight so strong activities also come back into rotation.
function recommend(skills, sessions) {
  if (!skills[0]?.priority) return null;
  const plays = new Map();
  let count = 0;
  for (const session of sessions) {
    const { activity } = session;
    if (!session.practiced || session.partial || isSoundFocus(session) || !activities.includes(activity)) continue;
    plays.set(activity, (plays.get(activity) ?? 0) + 1);
    count++;
    if (count === RECENT_ROUNDS) break;
  }
  const weights = activities.map((activity) => {
    const best = skills.find((s) => s.activity === activity);
    return { activity, weight: BASE_WEIGHT + best.priority };
  });
  const total = weights.reduce((sum, item) => sum + item.weight, 0);
  const deficit = ({ activity, weight }) => weight / total * (count + 1) - (plays.get(activity) ?? 0);
  return weights.sort((a, b) => deficit(b) - deficit(a))[0].activity;
}

export function buildLearningPath({ levels, baseline, focus = {}, sessions = [], age, preferences = {} }) {
  const byActivity = new Map(levels.map((entry) => [entry.activity, entry]));
  const skills = SKILLS.map((skill) => skillEvidence(skill, byActivity.get(activityOf(skill)), baseline, focus))
    .sort((a, b) => b.priority - a.priority);
  const plans = {};
  const timed = baseline?.responses?.filter((r) => isScored(r) && Number.isFinite(r.responseMs)).length ?? 0;
  const startingPace = paceFor(baseline?.responseMs, timed);
  for (const entry of levels) {
    const { activity, recent, unlocked, lastEvaluation } = entry;
    const selection = preferences[activity];
    const manualLevel = unlocked.includes(selection);
    const level = manualLevel ? selection : entry.level;
    const weak = skills.find((s) => s.activity === activity && (s.weak || s.review));
    // The parent sees recent missed targets even after practice moves down a level.
    // The launcher separately restricts the next prompt to the selected pool.
    const difficult = entry.targets.filter((t) => t.misses)
      .sort((a, b) => b.misses - a.misses || b.lastMiss - a.lastMiss);
    const progress = level === entry.level
      ? { priority: entry.priority, pending: entry.pending, total: entry.total, mastered: entry.mastered }
      : { total: practiceIds(activity, level, age).length, mastered: null };
    plans[activity] = {
      activity, level, automaticLevel: entry.level, manualLevel, unlocked, lastEvaluation, ...progress,
      recent, pace: recent.pace ?? startingPace, difficult, focusSkill: weak?.skill, goalSkills: focus[activity],
    };
  }
  return { plans, skills, recommended: recommend(skills, sessions) };
}

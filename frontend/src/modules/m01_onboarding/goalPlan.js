import { GOALS } from '../../utils/constants';
import { GOAL_TYPES, editableGoals, suggestGoals, suggestedAreas, toggleSkill } from './goals';
import { PLAN, evaluateGoalsProgress } from './goalRules';

function startDate(now) {
  return { start: now, offset: -new Date(now).getTimezoneOffset() };
}

function schedule(goal, now) {
  if (goal.plan) return goal;
  const target = goal.type === GOAL_TYPES.SKILL ? 2 : Math.min(goal.target,
    goal.type === GOAL_TYPES.WEEKLY_WORDS ? GOALS.WORDS_MAX : GOALS.MINUTES_MAX);
  return { ...goal, target, plan: { ...startDate(now), frequency: PLAN.frequency, weeks: PLAN.weeks } };
}

export function needsGoalReview(saved, baseline) {
  const reviewId = baseline?.baselineScore != null && baseline.baselineId;
  return !!(reviewId && saved?.length && !saved.some((g) => g.plan?.reviewed === reviewId));
}

// Saving a draft marks this specific screening as reviewed. Leaving without saving
// preserves both the existing plan and the review prompt.
export function createDraft(saved, baseline, age, history, now = Date.now()) {
  const goals = editableGoals(saved, baseline, age).map((goal) => schedule(goal, now));
  const reviewId = baseline?.baselineScore != null ? baseline.baselineId : null;
  const review = needsGoalReview(saved, baseline);
  const progress = evaluateGoalsProgress({ ...history, goals, now });
  return {
    saved, goals, reviewId, review, suggestions: suggestedAreas(baseline),
    recommendations: review ? suggestGoals(baseline, age) : [],
    previous: new Map(progress.filter(({ goal }) => saved?.some((g) => g.id === goal.id && g.plan))
      .map((item) => [item.goal.id, item])),
    adjusted: saved?.some((g) => g.type === GOAL_TYPES.WEEKLY_WORDS && g.target > GOALS.WORDS_MAX),
  };
}

export function toggleTopic(draft, skill, now) {
  // Rechecking a saved topic while editing should restore its schedule and progress.
  return toggleSkill(draft.goals, skill).map((goal) => {
    if (goal.plan) return goal;
    const previous = draft.saved?.find((g) => g.skill === skill);
    return schedule(previous || goal, now);
  });
}

export function changeLifecycle(goal, action, now) {
  const plan = { ...goal.plan };
  if (action === 'close') plan.closedAt = Math.max(now, plan.start);
  if (action === 'renew') {
    delete plan.closedAt;
    Object.assign(plan, startDate(now));
  }
  return { ...goal, plan };
}

// The target fields and schedule actions must always agree about the saved period.
export function goalEditState(goal, previous) {
  const { plan } = goal;
  const saved = previous?.goal;
  const renewed = !!saved && plan.start !== saved.plan.start;
  const closing = !!saved && !!plan.closedAt && !saved.plan.closedAt;
  const item = renewed || closing ? null : previous;
  const editable = !previous || renewed || (!closing && previous.status === 'active');
  const changed = editable && !!item && (saved.target !== goal.target ||
    saved.plan.frequency !== plan.frequency || saved.plan.weeks !== plan.weeks);
  return { item, editable, changed, renewed, closing };
}

function originalProgress(draft, goal) {
  const item = draft.previous.get(goal.id);
  return item?.goal.plan.start === goal.plan.start ? item : null;
}

export function applyNumbers(draft) {
  return draft.goals.map((goal) => {
    const previous = originalProgress(draft, goal);
    if (goal.skill || goal.plan.closedAt || (previous && previous.status !== 'active')) return goal;
    const recommendation = draft.recommendations.find((g) => g.type === goal.type);
    return recommendation ? { ...goal, target: recommendation.target } : goal;
  });
}

export function finalizeGoals(draft, now = Date.now()) {
  return draft.goals.map((goal) => {
    const plan = { ...goal.plan };
    if (!originalProgress(draft, goal)) Object.assign(plan, startDate(now));
    if (plan.title?.trim()) plan.title = plan.title.trim();
    else delete plan.title;
    if (draft.reviewId) plan.reviewed = draft.reviewId;
    return { ...goal, plan };
  });
}

// JSONB may reorder fields and the API can return goals in a different order.
export function sameGoals(left, right) {
  if (left === right) return true;
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  return left.every((g) => {
    const item = right.find((r) => r?.id === g.id);
    if (!item || item.type !== g.type || item.target !== g.target || item.skill !== g.skill) return false;
    if (!g.plan || !item.plan) return g.plan === item.plan;
    return Object.keys(g.plan).length === Object.keys(item.plan).length &&
      Object.keys(g.plan).every((key) => item.plan[key] === g.plan[key]);
  });
}

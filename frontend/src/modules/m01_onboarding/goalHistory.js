import { DAY_MS, compactRounds, deadline } from './goalRules';
import { getGoals } from './goalsStore';

export function historyStart(goals, now = Date.now()) {
  return Math.min(...(goals || []).map((g) => g.plan?.start ?? now - 7 * DAY_MS));
}

// Full attempts stay in the normal game store. When a synced round would be
// evicted, retain just its time and prompt outcomes while a saved goal uses it.
export async function retainGoalHistory(childId, earlier, dropped, attempts, kept) {
  if (!dropped.length) return earlier;
  const goals = await getGoals(childId, { strict: true });
  const now = Date.now();
  const windows = (goals || []).map(({ plan }) => plan
    ? [plan.start, Math.min(plan.closedAt ?? Infinity, deadline(plan) - 1)]
    : [now - 7 * DAY_MS, now]);
  const used = (at) => windows.some(([from, to]) => at >= from && at <= to);
  const byId = new Map();
  for (const entry of earlier) {
    if (Array.isArray(entry) && !kept.has(entry[0]) && used(entry[1])) byId.set(entry[0], entry);
  }
  for (const entry of compactRounds(dropped.filter((s) => used(s.endedAt)), attempts)) {
    byId.set(entry[0], entry);
  }
  return Array.from(byId.values());
}

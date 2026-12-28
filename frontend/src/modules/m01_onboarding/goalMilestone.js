import { getPracticeHistory } from '../m03_games/sessionStore';
import { getGoals } from './goalsStore';
import { evaluateGoalsProgress } from './goalRules';

// Compare the same instant with and without this completed session. No extra
// counters to upload, reset at midnight, or repair after an interrupted sync.
export async function goalReachedBy(session) {
  if (!session?.childId || session.partial) return false;
  const goals = (await getGoals(session.childId))?.filter((goal) => goal.plan && !goal.plan.closedAt);
  if (!goals?.length) return false;
  const { sessions, attempts, earlier } = await getPracticeHistory(session.childId);
  const input = { goals, sessions, attempts, earlier, childId: session.childId, now: session.endedAt };
  const completed = evaluateGoalsProgress(input).filter((item) => item.status === 'completed');
  if (!completed.length) return false;
  const before = evaluateGoalsProgress({
    ...input, goals: completed.map((item) => item.goal),
    sessions: sessions.filter((s) => s.clientId !== session.clientId),
    earlier: earlier?.filter((entry) => entry?.[0] !== session.clientId),
  });
  return before.some((item) => item.status !== 'completed');
}

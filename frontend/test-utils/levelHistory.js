import { ACTIVITIES, ROUND_SIZE, practiceIds } from '../../backend/src/shared/practiceCatalog';

// Two full rounds in each mode cover every sound in the age 5+ pool.
export function soundHistory(modes = ['nature', 'nature', 'speech', 'speech'], childId = 'c-1') {
  const sessions = [];
  const attempts = [];
  const activity = ACTIVITIES.SOUND_IMITATION;
  for (const [index, mode] of modes.entries()) {
    const level = Math.floor(index / 4) + 1;
    const ids = practiceIds(activity, level, 5).filter((id) => id.startsWith('nature_') === (mode === 'nature'));
    const clientId = 'sound-' + index;
    const startedAt = 1000 * (index + 1);
    sessions.push({ clientId, childId, activity, level, contentBand: 5, partial: false,
      practiced: ROUND_SIZE, correct: ROUND_SIZE, startedAt, endedAt: startedAt + 500 });
    ids.forEach((promptId, i) => attempts.push({ sessionClientId: clientId, promptId, at: startedAt + i,
      status: 'recognized', hintLevel: 0, score: 100 }));
  }
  return { sessions, attempts, childId, age: 5 };
}

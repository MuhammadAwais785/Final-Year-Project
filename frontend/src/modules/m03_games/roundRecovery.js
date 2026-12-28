import { contentBand } from '../../../../backend/src/shared/practiceCatalog';
import { recordedSession, saveRecordedSession } from './sessionStore';
import { recoveryState, finishCheckpoint } from './rewardStore';
import { savePlayReward } from './playRewardStore';
import storage, { prepareStorage } from '../../storage/protectedStorage';

export function speechRecord(state, { child, content, plan, level, startedAt, pausedAt, pausedMs }, at) {
  const playedLevel = plan?.level ?? level;
  return {
    activity: content.activity,
    practiceLanguage: child.language === 'ur' ? 'ur' : 'en',
    ...(content.focused ? { focused: true } : {}),
    ...(playedLevel !== undefined ? { level: playedLevel } : {}),
    ...(plan ? { contentBand: state.policy?.band ?? contentBand(child.age) } : {}),
    ...(plan?.manualLevel ? { manualLevel: true } : {}),
    startedAt: startedAt.current,
    endedAt: pausedAt.current ?? at,
    ...(pausedMs?.current ? { pausedMs: pausedMs.current } : {}),
    partial: !state.finished,
    round: state,
  };
}

// Only prompt IDs and scored attempts are persisted. Audio, transcript and the view model stay out.
export function speechCheckpoint(state, options, at) {
  if (!options.child?._id || !state.attemptLog.length) return undefined;
  const payload = speechRecord(state, options, at);
  const speech = recordedSession(options.child._id, payload);
  const remaining = options.fixed || options.content.focused ? [] : state.promptIds.slice(state.index);
  return {
    id: state.clientId, turn: state.attemptLog.length, stars: speech.session.stars, speech, remaining,
    language: options.child.language, task: options.content.speechTask,
  };
}

const resumed = new Map();
const scope = (id, activity, task) => [id, activity, task].join('/');
export function resumePrompts(child, content, level) {
  const key = scope(child?._id, content.activity, content.speechTask);
  const saved = resumed.get(key);
  if (!saved || saved.language !== child?.language || saved.level !== level) return null;
  const ids = content.itemIds(level, child.age);
  return saved.remaining.every((id) => ids.includes(id)) ? saved.remaining : null;
}

export function clearResume(id, content) {
  resumed.delete(scope(id, content.activity, content.speechTask));
}

let recovery;
// Run once before mounting a game or starting a cold background upload. The
// original round ID makes a crash between saving and clearing safe to replay.
export function recoverSavedGames() {
  if (!recovery) recovery = recover().catch((error) => { recovery = null; throw error; });
  return recovery;
}

async function recover() {
  await prepareStorage();
  const prefix = '@silent_screen/rewards/';
  const keys = await storage.getAllKeys();
  for (const key of keys.filter((item) => item.startsWith(prefix))) {
    const childId = key.slice(prefix.length);
    const { drafts, continuations } = await recoveryState(childId);
    for (const item of continuations) resumed.set(scope(childId, item.activity, item.task), item);
    for (const draft of drafts) {
      let resume;
      if (draft.play?.childId === childId && draft.play.clientId === draft.id) {
        await savePlayReward(draft.play);
      } else if (draft.speech?.session?.childId === childId && draft.speech.session.clientId === draft.id) {
        const saved = await saveRecordedSession(childId, draft.speech);
        if (saved.partial && draft.remaining?.length) {
          const { remaining, language, task } = draft;
          resume = { remaining, language, task, activity: saved.activity, level: saved.level };
          resumed.set(scope(childId, saved.activity, task), resume);
        }
      } else {
        throw new Error('Unrecognized practice checkpoint');
      }
      await finishCheckpoint(childId, draft.id, resume);
    }
  }
}

import { DeviceEventEmitter, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { acquireBackgroundToken } from '../../api/client';
import { loadAuthSession, loadCachedProfiles } from '../m01_onboarding/authStore';
import { recoverSavedGames } from '../m03_games/roundRecovery';
import { createAccountSync, lowBattery } from './syncRunner';

const runtime = NativeModules.SyncRuntime;
let foreground;
let running;

export function bindForegroundSync(scheduler) {
  foreground = scheduler;
  runtime?.schedule(true).catch(() => {});
  return () => { if (foreground === scheduler) foreground = null; };
}

export function stopBackgroundSync() {
  foreground?.stop();
  foreground = null;
  running = null;
  runtime?.schedule(false).catch(() => {});
}

// Cold wake-ups have no React providers. Never adopt an unowned profile or
// overwrite a token supplied by a foreground login while storage is opening.
async function runJob(current) {
  if (await lowBattery() || !current()) return [];
  if (foreground) return foreground.poll(current);
  await recoverSavedGames();
  const [saved, profiles] = await Promise.all([loadAuthSession(), loadCachedProfiles()]);
  if (!saved || !current()) return [];
  if (foreground) return foreground.poll(current);
  const ids = profiles.filter((p) => p?._id && p.guardian === saved.guardian.id).map((p) => p._id);
  const token = acquireBackgroundToken(saved.token);
  if (!token) return [];
  const isActive = () => current() && !foreground && token.current();
  try {
    const sync = createAccountSync();
    return await Promise.all([...new Set(ids)].map((id) =>
      sync([id], { isActive, background: true, periodic: true })));
  } finally {
    token.release();
  }
}

async function wake() {
  const id = await runtime.pendingJob();
  if (!id || running === id) return;
  running = id;
  const current = () => running === id;
  let success = false;
  try {
    const results = await runJob(current);
    success = results.every((result) => !result.failed && !result.unauthorized && !result.cancelled);
  } finally {
    if (current()) {
      running = null;
      runtime.finishJob(id, success);
    }
  }
}

// These listeners live for the lifetime of the React Native runtime.
export function startBackgroundSync() {
  if (!runtime) return;
  const events = Platform.OS === 'ios' ? new NativeEventEmitter(runtime) : DeviceEventEmitter;
  const start = () => wake().catch(() => {});
  events.addListener('silentSyncStop', (id) => { if (running === id) running = null; });
  events.addListener('silentSyncWake', start);
  start();
}

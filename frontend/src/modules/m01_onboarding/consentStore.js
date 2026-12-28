import AsyncStorage from '../../storage/protectedStorage';
import { attentionMode, commonMode } from '../../../../backend/src/shared/attentionPolicy';

/**
 * Per-child consent (Table 4.2 ConsentPreference), saved on the phone and versioned,
 * so every change can be traced. Camera monitoring is off unless the parent turns it on (BR-24).
 * Only the form uses the defaults. Access requires a saved record for the selected child.
 */
const key = (childId) => `@silent_screen/consent/${childId}`;

export const DEFAULT_CONSENT = { audioLocalAllowed: true, cameraAllowed: false, derivedSyncAllowed: false };

const listeners = new Set();
let writes = Promise.resolve();

// Serialize each short read/modify/write on this phone. Network calls never hold the queue.
function updateConsent(operation) {
  const result = writes.then(operation);
  writes = result.catch(() => {});
  return result;
}

export function subscribeConsent(childId, listener) {
  const notify = (record) => {
    if (record.childId === childId) listener(record);
  };
  listeners.add(notify);
  return () => listeners.delete(notify);
}

function validRecord(childId, record) {
  return Boolean(childId) && record?.childId === childId &&
    typeof record.audioLocalAllowed === 'boolean' && typeof record.cameraAllowed === 'boolean' &&
    typeof record.derivedSyncAllowed === 'boolean' && Number.isInteger(record.version) && record.version > 0 &&
    typeof record.updatedAt === 'string' && Number.isFinite(Date.parse(record.updatedAt));
}

export async function loadConsent(childId) {
  if (!childId) return null;
  const raw = await AsyncStorage.getItem(key(childId));
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    return validRecord(childId, record) ? record : null;
  } catch {
    return null;
  }
}

async function writeConsent(choices) {
  // Preserve compatibility with older records when history is disabled.
  const { attentionMode: mode, ...base } = choices;
  const record = attentionMode(choices) === 'off' ? base : { ...base, attentionMode: mode };
  await AsyncStorage.setItem(key(record.childId), JSON.stringify(record));
  listeners.forEach((notify) => notify(record));
  return record;
}

// A delayed download must not overwrite changes made while the request was in flight.
export function restoreConsent(childId, remote, previous) {
  return updateConsent(async () => {
    if (!validRecord(childId, remote) || (previous && remote.version <= previous.version)) return false;
    const current = await loadConsent(childId);
    if (current?.version !== previous?.version || current?.updatedAt !== previous?.updatedAt) return false;
    const { audioLocalAllowed, cameraAllowed, derivedSyncAllowed, version, updatedAt } = remote;
    await writeConsent({ childId, audioLocalAllowed, cameraAllowed, derivedSyncAllowed,
      attentionMode: attentionMode(remote), version, updatedAt });
    return true;
  });
}

// Two offline phones can save the same version. Preserve any denial and retry as a new version.
export function resolveConsentConflict(childId, local, remote, priorVersion = local.version) {
  return updateConsent(async () => {
    if (!validRecord(childId, remote) || remote.version < priorVersion) return null;
    const current = await loadConsent(childId);
    if (current?.version !== local.version || current.updatedAt !== local.updatedAt) return null;
    const audioLocalAllowed = local.audioLocalAllowed && remote.audioLocalAllowed;
    const cameraAllowed = audioLocalAllowed && local.cameraAllowed && remote.cameraAllowed;
    return writeConsent({
      childId,
      audioLocalAllowed,
      cameraAllowed,
      derivedSyncAllowed: cameraAllowed && local.derivedSyncAllowed && remote.derivedSyncAllowed,
      attentionMode: commonMode(local, remote),
      version: Math.max(remote.version, local.version) + 1,
      updatedAt: new Date().toISOString(),
    });
  });
}

export function saveConsent(childId, choices, now = Date.now) {
  return updateConsent(async () => {
    if (!childId) throw new Error('Select a child before saving permissions.');
    const previous = await loadConsent(childId);
    const audioLocalAllowed = choices.audioLocalAllowed === true;
    const cameraAllowed = audioLocalAllowed && choices.cameraAllowed === true;
    return writeConsent({
      childId,
      audioLocalAllowed,
      cameraAllowed,
      derivedSyncAllowed: cameraAllowed && choices.derivedSyncAllowed === true,
      attentionMode: attentionMode(choices),
      version: (previous?.version || 0) + 1,
      updatedAt: new Date(now()).toISOString(),
    });
  });
}

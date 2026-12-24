import AsyncStorage from '@react-native-async-storage/async-storage';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { getMe, saveAccountPin, syncAccountPin, verifyAccountPin } from '../../api/auth';
import { isCredentialError } from '../../api/client';
import { PIN } from '../../utils/constants';
import { initialLockState, isLocked, isPinComplete } from './pinLock';

/**
 * Parent PIN storage for PinScreen (BR-34: the PIN is stored only in hashed form).
 * The PIN is hashed with PBKDF2-SHA256 and a per-PIN salt, so the plain PIN is never saved.
 * Account-synced wrapper (`createAccountPinStore`) keeps the phone cache and backend account PIN in sync.
 */
const PIN_KEY = '@silent_screen/parent_pin';
const LOCK_KEY = '@silent_screen/pin_lock';
const scoped = (key, id) => id ? `${key}/${id}` : key;
const isOffline = (error) => !error?.response && (
  ['ERR_NETWORK', 'ETIMEDOUT', 'ECONNABORTED'].includes(error?.code) || error?.message === 'Network Error'
);

// The salt only has to be unique, not secret, so a time + random value is enough.
const makeSalt = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const hashPin = (pin, salt, c = PIN.HASH_ITERATIONS) => bytesToHex(pbkdf2(sha256, pin, salt, { c, dkLen: 32 }));

async function readJson(key) {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null; // damaged record: treated as not saved
  }
}

export async function hasPin(key = PIN_KEY) {
  return (await readJson(key)) !== null;
}

export async function savePin(pin, key = PIN_KEY, metadata = {}) {
  if (!isPinComplete(pin)) throw new Error('Expected a four-digit PIN');
  const salt = makeSalt();
  await AsyncStorage.setItem(key, JSON.stringify({ ...metadata, salt, hash: hashPin(pin, salt), c: PIN.HASH_ITERATIONS }));
}

export async function checkPin(pin, key = PIN_KEY) {
  const stored = await readJson(key);
  if (stored === null) return false;
  const c = stored.c ?? PIN.LEGACY_ITERATIONS; // records saved before the count was stored used 10000
  if (hashPin(pin, stored.salt, c) !== stored.hash) return false;
  if (c !== PIN.HASH_ITERATIONS) await savePin(pin, key, stored).catch(() => {});
  return true;
}

export async function loadLockState(key = LOCK_KEY) {
  return (await readJson(key)) || { ...initialLockState };
}

export async function saveLockState(state, key = LOCK_KEY) {
  await AsyncStorage.setItem(key, JSON.stringify(state));
}

// Only the session restored from this phone can claim the old, unscoped cache.
export async function migrateLocalPin(guardian) {
  const record = await readJson(PIN_KEY);
  const lock = await readJson(LOCK_KEY);
  const key = scoped(PIN_KEY, guardian.id);
  if (record?.hash && record.salt && !(await hasPin(key))) {
    await AsyncStorage.setItem(key, JSON.stringify({ ...record, pending: !guardian.hasPin }));
  }
  if (lock) await saveLockState(lock, scoped(LOCK_KEY, guardian.id));
  if (record || lock) await clearLocalPin();
}

export async function clearLocalPin(id, deleted = false) {
  const key = scoped(PIN_KEY, id);
  if (id && !deleted && (await readJson(key))?.pending) return;
  await AsyncStorage.removeItem(key);
  if (!id || deleted) await AsyncStorage.removeItem(scoped(LOCK_KEY, id));
}

/**
 * PinScreen store backed by both local offline PBKDF2 hash and guardian account PIN endpoints.
 */
export function createAccountPinStore({
  guardianId,
  hasAccountPin = false,
  pinVersion,
  onPinSynced,
  onStatus,
  saveRemotePin = saveAccountPin,
  verifyRemotePin = verifyAccountPin,
  syncRemotePin = syncAccountPin,
  readRemoteAccount = getMe,
} = {}) {
  const key = scoped(PIN_KEY, guardianId);
  const lockKey = scoped(LOCK_KEY, guardianId);
  let configured = hasAccountPin;
  let version = pinVersion;
  let syncing;

  function configuredOnServer(nextVersion, status = 'synced') {
    configured = true;
    version = nextVersion;
    onPinSynced?.(guardianId, version);
    onStatus?.(status);
  }

  async function remember(pin, nextVersion) {
    await savePin(pin, key, { version: nextVersion });
    configuredOnServer(nextVersion);
  }

  async function syncPendingRecord() {
    const record = await readJson(key);
    if (!record?.pending || !guardianId) return;
    onStatus?.('pending');
    let remote;
    try {
      const { salt, hash, c = PIN.LEGACY_ITERATIONS } = record;
      const res = await syncRemotePin({ guardianId, salt, hash, c });
      remote = res?.data?.guardian;
      if (!remote?.hasPin || remote.id !== guardianId) throw new Error('Invalid PIN sync response');
    } catch (error) {
      if (error?.response?.data?.code !== 'PIN_CHANGED') throw error;
    }
    // A password reset on this phone may have replaced the pending PIN in flight.
    const current = await readJson(key);
    if (!current?.pending || current.hash !== record.hash) return;
    if (!remote) {
      await AsyncStorage.removeItem(key);
      configuredOnServer(undefined, 'changed');
      return;
    }
    await AsyncStorage.setItem(key, JSON.stringify({ ...record, pending: false, version: remote.pinVersion }));
    configuredOnServer(remote.pinVersion);
  }

  function syncPending() {
    if (!syncing) syncing = syncPendingRecord().finally(() => { syncing = null; });
    return syncing;
  }

  async function refresh(fetchAccount = false) {
    const record = await readJson(key);
    if (record?.pending) return syncPending();
    if (fetchAccount) {
      const remote = (await readRemoteAccount()).data?.guardian;
      if (!remote?.hasPin || remote.id !== guardianId) return;
      if ((await readJson(key))?.hash !== record?.hash) return;
      configured = true;
      version = remote.pinVersion;
    }
    if (record && version && record.version !== version) {
      await AsyncStorage.removeItem(key);
      configuredOnServer(version, 'changed');
    } else if (fetchAccount) {
      configuredOnServer(version);
    }
  }

  return {
    refresh,
    syncPending,
    async hasPin() {
      return configured || await hasPin(key);
    },

    async savePin(pin) {
      if (!isPinComplete(pin) || configured || await hasPin(key)) throw new Error('PIN setup is unavailable');
      let res;
      try {
        res = await saveRemotePin({ pin });
      } catch (error) {
        if (isCredentialError(error) || error?.response?.data?.code === 'PIN_CHANGED') {
          configuredOnServer(undefined, 'changed');
        }
        if (!isOffline(error)) throw error;
        await savePin(pin, key, { pending: true });
        onStatus?.('pending');
        return;
      }
      await remember(pin, res?.data?.guardian?.pinVersion);
    },

    async checkPin(pin) {
      if (!isPinComplete(pin) || isLocked(await loadLockState(lockKey), Date.now())) return false;
      if (!configured && !(await hasPin(key))) return false;
      // Online checks always reach the account, even when this phone has a cached PIN.
      let res;
      try {
        await syncPending();
        res = await verifyRemotePin(pin);
      } catch (error) {
        const status = error?.response?.status;
        if (isOffline(error) && await hasPin(key)) return checkPin(pin, key);
        if (isCredentialError(error)) {
          // If the server refused the cached PIN, it must stop working offline too.
          if (await checkPin(pin, key)) await AsyncStorage.removeItem(key);
          return false;
        }
        if (status === 429) {
          const untilRaw = error?.response?.data?.lockedUntil;
          const lockedUntil = untilRaw ? Date.parse(untilRaw) : Date.now() + PIN.LOCK_MS;
          if (Number.isFinite(lockedUntil)) {
            await saveLockState({ failedAttempts: 0, lockedUntil }, lockKey);
          }
          return false;
        }
        throw error;
      }
      if (!res?.data?.valid) return false;
      await remember(pin, res.data.pinVersion);
      return true;
    },

    loadLockState: () => loadLockState(lockKey),
    saveLockState: (state) => saveLockState(state, lockKey),

    async resetWithPassword({ password, newPin }) {
      const res = await saveRemotePin({ pin: newPin, password });
      await remember(newPin, res?.data?.guardian?.pinVersion);
      await saveLockState({ ...initialLockState }, lockKey);
    },
  };
}

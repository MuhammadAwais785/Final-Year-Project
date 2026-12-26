import AsyncStorage from '@react-native-async-storage/async-storage';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { getMe, saveAccountPin, verifyAccountPin } from '../../api/auth';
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
export const isOffline = (error) => !error?.response && (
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

// A previous release could queue first-time setup without server confirmation.
// Those records must never unlock the portal or be sent on reconnect.
async function readConfirmedPin(key) {
  const record = await readJson(key);
  if (!record?.pending) return record;
  await AsyncStorage.removeItem(key);
  return null;
}

export async function hasPin(key = PIN_KEY) {
  return (await readConfirmedPin(key)) !== null;
}

export async function savePin(pin, key = PIN_KEY, metadata = {}) {
  if (!isPinComplete(pin)) throw new Error('Expected a four-digit PIN');
  const salt = makeSalt();
  await AsyncStorage.setItem(key, JSON.stringify({ ...metadata, salt, hash: hashPin(pin, salt), c: PIN.HASH_ITERATIONS }));
}

export async function checkPin(pin, key = PIN_KEY) {
  const stored = await readConfirmedPin(key);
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
  const record = await readConfirmedPin(PIN_KEY);
  const lock = await readJson(LOCK_KEY);
  const key = scoped(PIN_KEY, guardian.id);
  if (guardian.hasPin && record?.hash && record.salt && !(await hasPin(key))) {
    await AsyncStorage.setItem(key, JSON.stringify(record));
  }
  if (lock) await saveLockState(lock, scoped(LOCK_KEY, guardian.id));
  if (record || lock) await clearLocalPin();
}

export async function clearLocalPin(id, deleted = false) {
  const key = scoped(PIN_KEY, id);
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
  readRemoteAccount = getMe,
} = {}) {
  const key = scoped(PIN_KEY, guardianId);
  const lockKey = scoped(LOCK_KEY, guardianId);
  let configured = hasAccountPin;
  let version = pinVersion;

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

  async function saveConfirmedPin(payload) {
    const { data } = await saveRemotePin(payload);
    const guardian = data?.guardian;
    if (guardian?.hasPin !== true || guardian.id !== guardianId) {
      throw new Error('The account PIN was not confirmed');
    }
    await remember(payload.pin, guardian.pinVersion);
  }

  async function refresh(fetchAccount = false) {
    const record = await readConfirmedPin(key);
    if (fetchAccount) {
      const remote = (await readRemoteAccount()).data?.guardian;
      if (typeof remote?.hasPin !== 'boolean' || remote.id !== guardianId) {
        throw new Error('Could not confirm the account PIN status');
      }
      if (!remote.hasPin || (await readConfirmedPin(key))?.hash !== record?.hash) return;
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
    async hasPin() {
      if (configured || await hasPin(key)) return true;
      // Only offer setup once the signed-in account confirms it has no PIN.
      await refresh(true);
      return configured;
    },

    async savePin(pin) {
      if (!isPinComplete(pin) || configured || await hasPin(key)) throw new Error('PIN setup is unavailable');
      try {
        await saveConfirmedPin({ pin });
      } catch (error) {
        if (isCredentialError(error) || error?.response?.data?.code === 'PIN_CHANGED') {
          configuredOnServer(undefined, 'changed');
        }
        throw error;
      }
    },

    async checkPin(pin, onAttemptsLeft, onlineAction) {
      if (!isPinComplete(pin) || isLocked(await loadLockState(lockKey), Date.now())) return false;
      if (!configured && !(await hasPin(key))) return false;
      // Online checks always reach the account, even when this phone has a cached PIN.
      let res;
      try {
        // The server authorizes and performs a protected action in one request.
        // A local PIN can open the portal offline but cannot authorize deletion.
        if (onlineAction) {
          await onlineAction(pin);
          return true;
        }
        res = await verifyRemotePin(pin);
      } catch (error) {
        const status = error?.response?.status;
        if (!onlineAction && isOffline(error) && await hasPin(key)) return checkPin(pin, key);
        if (isCredentialError(error)) {
          onAttemptsLeft?.(error.response.data?.attemptsLeft);
          // If the server refused the cached PIN, it must stop working offline too.
          if (await checkPin(pin, key)) await AsyncStorage.removeItem(key);
          return false;
        }
        if (status === 429 && (error.response.data?.locked || error.response.data?.lockedUntil)) {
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
      await saveConfirmedPin({ pin: newPin, password });
      await saveLockState({ ...initialLockState }, lockKey);
    },
  };
}

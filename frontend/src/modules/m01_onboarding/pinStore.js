import AsyncStorage from '@react-native-async-storage/async-storage';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { saveAccountPin, verifyAccountPin } from '../../api/auth';
import { isCredentialError } from '../../api/client';
import { PIN } from '../../utils/constants';
import { initialLockState } from './pinLock';

/**
 * Parent PIN storage for PinScreen (BR-34: the PIN is stored only in hashed form).
 * The PIN is hashed with PBKDF2-SHA256 and a per-PIN salt, so the plain PIN is never saved.
 * Account-synced wrapper (`createAccountPinStore`) keeps the phone cache and backend account PIN in sync.
 */
const PIN_KEY = '@silent_screen/parent_pin';
const LOCK_KEY = '@silent_screen/pin_lock';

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

export async function hasPin() {
  return (await readJson(PIN_KEY)) !== null;
}

export async function savePin(pin) {
  const salt = makeSalt();
  await AsyncStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: hashPin(pin, salt), c: PIN.HASH_ITERATIONS }));
}

export async function checkPin(pin) {
  const stored = await readJson(PIN_KEY);
  if (stored === null) return false;
  const c = stored.c ?? PIN.LEGACY_ITERATIONS; // records saved before the count was stored used 10000
  if (hashPin(pin, stored.salt, c) !== stored.hash) return false;
  if (c !== PIN.HASH_ITERATIONS) await savePin(pin).catch(() => {}); // upgrade once; a failed upgrade must never block the right PIN
  return true;
}

export async function loadLockState() {
  return (await readJson(LOCK_KEY)) || { ...initialLockState };
}

export async function saveLockState(state) {
  await AsyncStorage.setItem(LOCK_KEY, JSON.stringify(state));
}

export async function clearLocalPin() {
  await Promise.all([
    AsyncStorage.removeItem(PIN_KEY),
    AsyncStorage.removeItem(LOCK_KEY),
  ]);
}

/**
 * PinScreen store backed by both local offline PBKDF2 hash and guardian account PIN endpoints.
 */
export function createAccountPinStore({
  hasAccountPin = false,
  onPinSynced,
  saveRemotePin = saveAccountPin,
  verifyRemotePin = verifyAccountPin,
} = {}) {
  return {
    async hasPin() {
      if (await hasPin()) return true;
      return Boolean(hasAccountPin);
    },

    async savePin(pin) {
      try {
        await saveRemotePin({ pin });
      } catch (error) {
        // A server refusal must not unlock the portal or replace the local PIN.
        if (error?.response) throw error;
        // Keep the offline-first setup when the server could not be reached.
        return savePin(pin);
      }
      await savePin(pin);
      onPinSynced?.();
    },

    async checkPin(pin) {
      if (await hasPin()) {
        return checkPin(pin);
      }
      if (!hasAccountPin) return false;
      try {
        const res = await verifyRemotePin(pin);
        if (res?.data?.valid) {
          await savePin(pin);
          return true;
        }
        return false;
      } catch (error) {
        const status = error?.response?.status;
        if (isCredentialError(error)) return false;
        if (status === 429) {
          const untilRaw = error?.response?.data?.lockedUntil;
          const lockedUntil = untilRaw ? Date.parse(untilRaw) : Date.now() + PIN.LOCK_MS;
          if (Number.isFinite(lockedUntil)) {
            await saveLockState({ failedAttempts: 0, lockedUntil }).catch(() => {});
          }
          return false;
        }
        throw error;
      }
    },

    loadLockState,
    saveLockState,

    async resetWithPassword({ password, newPin }) {
      await saveRemotePin({ pin: newPin, password });
      await savePin(newPin);
      await saveLockState({ ...initialLockState });
      onPinSynced?.();
    },
  };
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';
import createKeyedQueue from '../utils/createKeyedQueue';

const prefix = '@silent_screen/';
const marker = prefix + 'vault_version';
const envelope = 'vault:1:';

// Encrypt the value against its storage key, so copying ciphertext across profiles fails.
export function createProtectedStorage(disk, native) {
  const enqueue = createKeyedQueue();
  let ready;
  async function seal(key, plain, provision = false) {
    const encoded = await native.transform(key, plain, true, provision);
    if (!encoded) throw new Error('Encryption failed');
    return envelope + encoded;
  }
  async function open(key, raw) {
    if (!raw.startsWith(envelope)) throw new Error('Unprotected record');
    return native.transform(key, raw.slice(envelope.length), false, false);
  }
  async function migrate() {
    if (!native?.transform) throw new Error('Native storage update required');
    const saved = await disk.getItem(marker);
    if (saved != null) {
      if (await open(marker, saved) !== '1') throw new Error('Storage version unsupported');
      return;
    }
    // The commit marker is last. A restart can safely continue a partly converted store.
    const keys = (await disk.getAllKeys()).filter((key) => key.startsWith(prefix));
    for (const key of keys) {
      const raw = await disk.getItem(key);
      if (raw?.startsWith(envelope)) await open(key, raw);
    }
    const version = await seal(marker, '1', true);
    for (const key of keys) {
      const raw = await disk.getItem(key);
      if (raw == null || raw.startsWith(envelope)) continue;
      const encoded = await seal(key, raw);
      if (await open(key, encoded) !== raw) throw new Error('Could not protect local data');
      await disk.setItem(key, encoded);
    }
    await disk.setItem(marker, version);
  }
  function prepare() {
    if (!ready) ready = migrate().catch((error) => { ready = null; throw error; });
    return ready;
  }
  function run(key, operation) {
    if (!key?.startsWith(prefix) || key === marker) throw new Error('Invalid storage key');
    return enqueue(key, async () => { await prepare(); return operation(); });
  }
  const removeItem = (key) => run(key, () => disk.removeItem(key));
  return {
    prepare,
    getItem: (key) => run(key, async () => {
      const raw = await disk.getItem(key);
      return raw == null ? null : open(key, raw);
    }),
    setItem: (key, value) => run(key, async () => disk.setItem(key, await seal(key, value))),
    removeItem,
    removeMany: (keys) => Promise.all(keys.map(removeItem)),
    async getAllKeys() {
      await prepare();
      return (await disk.getAllKeys()).filter((key) => key.startsWith(prefix) && key !== marker);
    },
  };
}

const storage = createProtectedStorage(AsyncStorage, NativeModules.LocalVault);
export const prepareStorage = storage.prepare;
export default storage;

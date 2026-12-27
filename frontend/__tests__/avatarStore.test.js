import { clearAvatarCache, DEFAULT_AVATAR, getAvatar, peekAvatar, saveAvatar } from '../src/modules/m02_avatar/avatarStore';

jest.mock('@react-native-async-storage/async-storage', () => {
  let data = {};
  return {
    getItem: jest.fn(async (k) => (k in data ? data[k] : null)),
    setItem: jest.fn(async (k, v) => { data[k] = v; }),
    removeItem: jest.fn(async (k) => { delete data[k]; }),
    clear: async () => { data = {}; },
  };
});
const AsyncStorage = require('@react-native-async-storage/async-storage');

beforeEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); });
afterEach(() => clearAvatarCache());

describe('avatarStore (UC-6, BR-9)', () => {
  test('a restore arriving during Save cannot replace an outfit chosen offline', async () => {
    const local = { name: 'Sky', background: 'mint',
      appearance: { outfit: 'blue', glasses: false, cap: true, stethoscope: false } };
    const saving = saveAvatar('one', local);
    const restoring = saveAvatar('one', { name: 'Sunny', background: 'sky' }, { expected: null });
    await Promise.all([saving, restoring]);
    clearAvatarCache();
    expect(await getAvatar('one')).toEqual(local);
    expect(await getAvatar('two')).toEqual(DEFAULT_AVATAR);
  });

  test('default is no name and no backdrop', async () => {
    expect(DEFAULT_AVATAR).toEqual({ name: null, background: 'none' });
    expect(await getAvatar('one')).toEqual(DEFAULT_AVATAR);
  });

  test('peekAvatar returns what was read or saved this session, until the cache is cleared', async () => {
    expect(peekAvatar('one')).toBeUndefined();
    await saveAvatar('one', { name: 'Sunny', background: 'mint' });
    expect(peekAvatar('one')).toEqual({ name: 'Sunny', background: 'mint' });
    await getAvatar('two');
    expect(peekAvatar('two')).toEqual(DEFAULT_AVATAR);
    clearAvatarCache();
    expect(peekAvatar('one')).toBeUndefined();
  });

  test('saves and reads per child under its own key', async () => {
    await saveAvatar('one', { name: 'Sunny', background: 'mint' });
    await saveAvatar('two', { name: 'ننھا', background: 'peach' });
    expect(await getAvatar('one')).toEqual({ name: 'Sunny', background: 'mint' });
    expect(await getAvatar('two')).toEqual({ name: 'ننھا', background: 'peach' });
    expect(await getAvatar('three')).toEqual(DEFAULT_AVATAR);
    expect(AsyncStorage.setItem.mock.calls[0][0]).toBe('@silent_screen/avatar/one');
  });

  test('saves the trimmed, validated value', async () => {
    expect(await saveAvatar('one', { name: '  Sunny ', background: 'sky' })).toEqual({ name: 'Sunny', background: 'sky' });
    expect(JSON.parse(AsyncStorage.setItem.mock.calls[0][1]).name).toBe('Sunny');
  });

  test('damaged or invalid stored data reads as the default', async () => {
    for (const bad of ['{nope', 'null', '[]', '"x"', JSON.stringify({ name: 'stupid', background: 'sky' }), JSON.stringify({ name: 'Ok', background: 'red' })]) {
      AsyncStorage.getItem.mockResolvedValueOnce(bad);
      expect(await getAvatar('one')).toEqual(DEFAULT_AVATAR);
    }
  });

  test('a storage failure reads as the default', async () => {
    AsyncStorage.getItem.mockRejectedValueOnce(new Error('disk'));
    expect(await getAvatar('one')).toEqual(DEFAULT_AVATAR);
  });

  test('rejects a missing child id', async () => {
    await expect(saveAvatar(undefined, { name: 'Sunny', background: 'sky' })).rejects.toThrow();
    expect(await getAvatar(undefined)).toEqual(DEFAULT_AVATAR);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  test('never saves an invalid avatar', async () => {
    await expect(saveAvatar('one', { name: 'x', background: 'sky' })).rejects.toMatchObject({ errors: { name: expect.any(String) } });
    await expect(saveAvatar('one', { name: 'Sunny', background: 'red' })).rejects.toMatchObject({ errors: { background: expect.any(String) } });
    await expect(saveAvatar('one', { name: 'idiot', background: 'sky' })).rejects.toThrow();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
});

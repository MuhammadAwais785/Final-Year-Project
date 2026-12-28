const { createProtectedStorage } = jest.requireActual('../src/storage/protectedStorage');

const profile = '@silent_screen/auth_profiles';
const token = '@silent_screen/auth_session';

// Opaque handles model the native boundary. These cases exercise migration
// ordering, interruption and profile binding, not platform cryptography.
function storage() {
  const data = new Map([[profile, 'profile'], [token, 'token'], ['other', 'untouched']]);
  const records = new Map();
  const disk = {
    getAllKeys: async () => [...data.keys()],
    getItem: async (key) => data.get(key) ?? null,
    setItem: jest.fn(async (key, value) => { data.set(key, value); }),
  };
  const native = {
    async transform(key, value, seal) {
      if (seal) {
        const handle = String(records.size + 1);
        records.set(handle, { key, value });
        return handle;
      }
      const item = records.get(value);
      if (item?.key !== key) throw new Error('Wrong key');
      return item.value;
    },
  };
  return { data, disk, open: () => createProtectedStorage(disk, native) };
}

test('migration can restart after a failed write without double wrapping or leaking plaintext', async () => {
  const { data, disk, open } = storage();
  disk.setItem.mockImplementationOnce(async (key, value) => { data.set(key, value); })
    .mockRejectedValueOnce(new Error('Full disk'));
  await expect(open().prepare()).rejects.toThrow('Full disk');
  expect(data.get(profile)).toMatch(/^vault:1:/);
  expect(data.has('@silent_screen/vault_version')).toBe(false);
  const saved = open();
  await expect(saved.getItem(profile)).resolves.toBe('profile');
  await expect(saved.getItem(token)).resolves.toBe('token');
  expect(data.get(token)).toMatch(/^vault:1:/);
  expect(data.get('other')).toBe('untouched');
  expect(disk.setItem.mock.calls.at(-1)[0]).toBe('@silent_screen/vault_version');
});

test('swapped values and plaintext after migration fail closed', async () => {
  const { data, open } = storage();
  const saved = open();
  await saved.prepare();
  data.set(profile, data.get(token));
  await expect(saved.getItem(profile)).rejects.toThrow('Wrong key');
  data.set(token, 'unprotected');
  await expect(open().getItem(token)).rejects.toThrow('Unprotected record');
});

test('an old binary cannot fall back to saving unprotected credentials', async () => {
  const { disk } = storage();
  await expect(createProtectedStorage(disk).setItem(token, 'new')).rejects.toThrow('Native storage update required');
  expect(disk.setItem).not.toHaveBeenCalled();
});

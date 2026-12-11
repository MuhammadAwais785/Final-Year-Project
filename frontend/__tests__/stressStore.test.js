import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getStressSummaries,
  getUnsyncedStressSummaries,
  markStressSynced,
  saveStressSummary,
} from '../src/modules/m05_vision_ai/stressStore';

describe('M-05 stressStore (BR-24, BR-25)', () => {
  const storage = {};

  beforeEach(() => {
    Object.keys(storage).forEach((k) => delete storage[k]);
    AsyncStorage.getItem.mockImplementation(async (k) => (k in storage ? storage[k] : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => { storage[k] = v; });
  });

  const sample = {
    clientId: 'st-1',
    childId: 'c1',
    activity: 'object_naming',
    avgStress: 0.7,
    peakStress: 0.85,
    sampleCount: 4,
    at: 1700000000000,
  };

  test('saves numeric stress summary and marks synced without deleting', async () => {
    await saveStressSummary('c1', sample);
    expect(await getUnsyncedStressSummaries('c1')).toHaveLength(1);

    await markStressSynced('c1', ['st-1']);
    expect(await getUnsyncedStressSummaries('c1')).toHaveLength(0);
    expect(await getStressSummaries('c1')).toHaveLength(1);
  });

  test('rejects frame, image, or audio fields per BR-25', async () => {
    await expect(saveStressSummary('c1', { ...sample, frame: 'raw' })).rejects.toThrow(/BR-25/);
    expect(await getStressSummaries('c1')).toEqual([]);
  });
});

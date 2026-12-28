import { createRecoveryCheck } from '../src/modules/m07_intervention/recovery';
import { activeEpisodes } from '../../backend/src/shared/interventionPolicy';

describe('Guided break recovery', () => {
  function setup() {
    let time = 10000;
    const onPersistent = jest.fn();
    const check = createRecoveryCheck(time, onPersistent, () => time);
    const sample = (stress, { confidence = 1, gap = 250, canShare = true } = {}) => {
      time += gap;
      check.observe({ quality: 'single', at: time }, { expression: { at: time, stress, confidence }, canShare });
    };
    return { check, onPersistent, sample };
  }

  it('requires a new full window after a gap or uncertain sample and only alerts once', () => {
    const { check, onPersistent, sample } = setup();
    for (let n = 0; n < 32; n++) sample(0.9);
    expect(check.result().recovery).toBe('high');
    sample(0.9, { confidence: 0.3 });
    expect(check.result().recovery).toBe('unknown');
    sample(0.9);
    sample(0.9, { gap: 1000 });
    for (let n = 0; n < 31; n++) sample(0.9);
    expect(onPersistent).not.toHaveBeenCalled();
    sample(0.9);
    sample(0.9);
    expect(check.result().recovery).toBe('persistent');
    expect(onPersistent).toHaveBeenCalledTimes(1);
  });

  it('keeps a private observation private and never treats a missing signal as recovery', () => {
    const { check, sample, onPersistent } = setup();
    sample(0.2, { canShare: false });
    expect(check.result()).toEqual({ recovery: 'lower', shareable: false });
    check.observe({ quality: 'single', yaw: 45, at: 10250 });
    expect(check.result()).toEqual({ recovery: 'unknown', shareable: false });
    expect(onPersistent).not.toHaveBeenCalled();
  });

  it('groups only sustained episodes from one child within five minutes', () => {
    const row = { childId: 'a', startedAt: 0, endedAt: 10000, triggerType: 'sustained_stress', recovery: 'persistent' };
    const groups = activeEpisodes([
      row, { ...row, endedAt: 11000 }, { ...row, childId: 'b' }, { ...row, endedAt: 500000 },
      { ...row, triggerType: 'manual' }, { ...row, recovery: null }, { ...row, recovery: 'high' },
      { ...row, acknowledgedAt: 12000 }, { ...row, endedAt: 200 },
    ]);
    expect(groups.map((g) => g.items.length)).toEqual([1, 2, 1]);
  });
});

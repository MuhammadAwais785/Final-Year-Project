import { ATTENTION, createAttentionController, invitation } from '../src/modules/m02_avatar/attentionController';

const samples = (controller, yaw, start, end, safe = true) => {
  const results = [];
  for (let at = start; at <= end; at += 250) results.push(controller.observe(yaw, at, safe));
  return results;
};

describe('Doctor attention (FR-4, UC-9)', () => {
  test('ignores a glance, missing faces, stale samples and ambiguous directions', () => {
    for (const invalid of [null, undefined, NaN, 91, 22, 0]) {
      const c = createAttentionController(900);
      expect(samples(c, 35, 0, 2250)).not.toContain('wave');
      c.observe(invalid, 2500);
      expect(samples(c, 35, 2750, 4750)).not.toContain('wave');
      expect(samples(c, 35, 8000, 9750)).not.toContain('wave');
    }
  });

  test('waves once and waits for sustained forward samples before a happy nod', () => {
    const c = createAttentionController(900);
    const away = samples(c, -37, 0, 7000);
    expect(away.indexOf('wave') * 250).toBe(ATTENTION.awayMs);
    expect(away.filter((event) => event === 'wave')).toHaveLength(1);
    expect(samples(c, 0, 7250, 8000)).toEqual(['forward', 'forward', 'return', 'forward']);
    expect(samples(c, 35, 8250, 12000)).not.toContain('wave');
    expect(samples(c, 35, 12250, 18000)).toContain('wave');
  });

  test('pause waits until the recorder is safe and cannot repeat on the same turn', () => {
    const c = createAttentionController(900);
    expect(samples(c, 40, 0, 12500, false)).not.toContain('pause');
    expect(c.observe(40, 12750, true)).toBe('pause');
    expect(samples(c, 40, 13000, 20000)).not.toContain('pause');
  });

  test('a missing face cannot trigger a pause, even after a wave', () => {
    const c = createAttentionController(900);
    samples(c, 42, 0, 11750);
    expect(c.observe(undefined, 12000)).toBe('unknown');
    expect(c.observe(42, 12250)).toBe('away');
    c.interrupt();
    expect(c.observe(1, 12500)).toBe('forward');
  });

  test('the invitation follows the child language with an optional name', () => {
    expect(invitation('en', ' Ali ')).toBe("Hey Ali! Let's play together!");
    expect(invitation('ur', 'علی')).toBe('علی، آؤ، مل کر کھیلتے ہیں۔');
    expect(invitation('en')).toBe("Let's play together!");
  });
});

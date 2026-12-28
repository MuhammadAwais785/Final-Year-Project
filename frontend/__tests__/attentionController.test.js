import { ATTENTION, createAttentionController, invitation } from '../src/modules/m02_avatar/attentionController';

const samples = (controller, yaw, start, end, safe = true) => {
  const results = [];
  for (let at = start; at <= end; at += 250) results.push(controller.observe(yaw, at, { pauseAllowed: safe }));
  return results;
};

describe('Doctor attention (FR-4, UC-9)', () => {
  test('a turn must stay on the same side before a wave or pause', () => {
    const c = createAttentionController(900);
    samples(c, 35, 0, 2250);
    expect(c.observe(-35, 2500)).toBe('away');
    expect(samples(c, -35, 2750, 5000)).toContain('wave');
    expect(samples(c, 35, 5250, 14500)).not.toContain('pause');
  });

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
    const second = samples(c, 35, 8250, 18000);
    expect(second.indexOf('wave') * 250).toBe(ATTENTION.awayMs);
    expect(second.filter((event) => event === 'wave')).toHaveLength(1);
  });

  test('a quick second turn gets its own wave while only the voice waits 15 seconds', () => {
    const c = createAttentionController(900);
    expect(samples(c, 35, 0, 2500)).toContain('wave');
    expect(c.takeInvitation(2500)).toBe(true);
    expect(c.takeInvitation(2750)).toBe(false);
    expect(samples(c, 0, 2750, 3250)).toContain('return');
    expect(samples(c, -35, 3500, 6000)).toContain('wave');
    expect(c.takeInvitation(6000)).toBe(false);
    // No delayed speech for the muted turn, even after the interval ends.
    expect(samples(c, -35, 6250, 17750)).not.toContain('wave');
    expect(c.takeInvitation(17750)).toBe(false);
    samples(c, 0, 18000, 18500);
    expect(samples(c, 35, 18750, 21250)).toContain('wave');
    expect(c.takeInvitation(21250)).toBe(true);
  });

  test('a wave during recording uses no voice allowance if the child already returned', () => {
    const c = createAttentionController(900);
    samples(c, 35, 0, 2500, false);
    samples(c, 0, 2750, 3250, false);
    expect(c.takeInvitation(3250)).toBe(false);
    expect(samples(c, 35, 3500, 6000)).toContain('wave');
    expect(c.takeInvitation(6000)).toBe(true);
  });

  test('the voice interval starts at the safe request, including across a camera restart', () => {
    const c = createAttentionController(900);
    samples(c, 38, 0, 6000, false);
    expect(c.takeInvitation(6250)).toBe(true);
    c.interrupt();
    samples(c, 0, 6250, 6750);
    samples(c, 35, 15250, 17750);
    expect(c.takeInvitation(17750)).toBe(false);
    samples(c, 0, 18000, 18500);
    samples(c, 35, 18750, 21250);
    expect(c.takeInvitation(21250)).toBe(true);
  });

  test('a brief glance back, lost frame or replay cannot repeat the same wave', () => {
    const c = createAttentionController(900);
    samples(c, 35, 0, 2500);
    c.cancelInvitation();
    expect(c.takeInvitation(2500)).toBe(false);
    samples(c, 0, 2750, 3000);
    expect(samples(c, 37, 3250, 6250)).not.toContain('wave');
    expect(c.observe(undefined, 6500)).toBe('unknown');
    expect(samples(c, 33, 6750, 10250)).not.toContain('wave');
    expect(samples(c, 33, 11750, 16000)).not.toContain('wave');
    expect(c.takeInvitation(16000)).toBe(false);
  });

  test('notices a return during reward feedback without starting a new wave behind it', () => {
    const c = createAttentionController(900);
    samples(c, 35, 0, 2500);
    for (let at = 2750; at <= 3250; at += 250) c.observe(0, at, { pauseAllowed: false, receptive: false });
    for (let at = 3500; at <= 6500; at += 250) expect(c.observe(35, at, { pauseAllowed: false, receptive: false })).not.toBe('wave');
    expect(samples(c, 35, 6750, 9000)).not.toContain('wave');
    expect(c.observe(35, 9250)).toBe('wave');
  });

  test('a second turn can pause at 12 seconds even if its voice is suppressed', () => {
    const c = createAttentionController(900);
    samples(c, 35, 0, 2500);
    c.takeInvitation(2500);
    samples(c, 0, 2750, 3250);
    samples(c, 35, 3500, 6000);
    expect(c.takeInvitation(6000)).toBe(false);
    expect(samples(c, 35, 6250, 15250)).not.toContain('pause');
    expect(c.observe(35, 15500)).toBe('pause');
  });

  test('pause waits until the recorder is safe and cannot repeat on the same turn', () => {
    const c = createAttentionController(900);
    expect(samples(c, 40, 0, 12500, false)).not.toContain('pause');
    expect(c.observe(40, 12750, { pauseAllowed: true })).toBe('pause');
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

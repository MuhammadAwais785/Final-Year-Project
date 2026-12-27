// FR-4. A head turn is an approximation, never an assessment of the child.
// Only fresh observations advance these timers. Silence cannot trigger a cue.
export const ATTENTION = Object.freeze({
  awayDegrees: 30, forwardDegrees: 16, awayMs: 2500, forwardMs: 500,
  pauseMs: 12000, cooldownMs: 15000,
});

export function invitation(language, childName) {
  const name = childName?.trim();
  if (language === 'ur') return (name ? name + '، ' : '') + 'آؤ، مل کر کھیلتے ہیں۔';
  return (name ? 'Hey ' + name + '! ' : '') + "Let's play together!";
}

export function createAttentionController(maxGap) {
  let lastAt;
  let awayFrom;
  let forwardFrom;
  let lastCue = -Infinity;
  let cued = false;
  let paused = false;

  // A gap cancels the current sequence but preserves the cooldown.
  function interrupt() {
    awayFrom = forwardFrom = lastAt = undefined;
    cued = paused = false;
  }

  function observe(yaw, at, pauseAllowed = true) {
    if (!Number.isFinite(yaw) || Math.abs(yaw) > 90 || !Number.isFinite(at)) {
      interrupt();
      return 'unknown';
    }
    if (lastAt !== undefined && (at <= lastAt || at - lastAt > maxGap)) interrupt();
    lastAt = at;
    const angle = Math.abs(yaw);
    if (angle <= ATTENTION.forwardDegrees) {
      awayFrom = undefined;
      if (forwardFrom === undefined) forwardFrom = at;
      if (cued && at - forwardFrom >= ATTENTION.forwardMs) {
        cued = paused = false;
        return 'return';
      }
      return 'forward';
    }
    forwardFrom = undefined;
    if (angle < ATTENTION.awayDegrees) {
      awayFrom = undefined;
      return 'uncertain';
    }
    if (awayFrom === undefined) awayFrom = at;
    if (!cued && at - awayFrom >= ATTENTION.awayMs && at - lastCue >= ATTENTION.cooldownMs) {
      cued = true;
      lastCue = at;
      return 'wave';
    }
    if (cued && !paused && pauseAllowed && at - awayFrom >= ATTENTION.pauseMs &&
        at - lastCue >= ATTENTION.pauseMs - ATTENTION.awayMs) {
      paused = true;
      return 'pause';
    }
    return 'away';
  }

  return { observe, interrupt };
}


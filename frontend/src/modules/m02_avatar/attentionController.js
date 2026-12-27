// FR-4. A head turn is an approximation, never an assessment of the child.
// Only fresh observations advance these timers. Silence cannot trigger a cue.
export const ATTENTION = Object.freeze({
  awayDegrees: 30, forwardDegrees: 16, awayMs: 2500, forwardMs: 500,
  pauseMs: 12000, voiceCooldownMs: 15000,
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
  let lastInvitationAt = -Infinity;
  let invitationPending = false;
  let waved = false;
  let paused = false;

  function cancelInvitation() {
    invitationPending = false;
  }

  // Only the first safe opportunity after a wave can request speech.
  // A silent wave during recording does not start the voice cooldown.
  function takeInvitation(requestAt) {
    if (!invitationPending) return false;
    cancelInvitation();
    if (!Number.isFinite(requestAt) || requestAt - lastInvitationAt < ATTENTION.voiceCooldownMs) return false;
    lastInvitationAt = requestAt;
    return true;
  }

  // A missing face breaks the timing evidence. It does not prove that the
  // child looked back, so it cannot unlock another wave for the same turn.
  function interrupt() {
    awayFrom = forwardFrom = lastAt = undefined;
    cancelInvitation();
  }

  function observe(yaw, at, { pauseAllowed = true, receptive = true } = {}) {
    if (!Number.isFinite(yaw) || Math.abs(yaw) > 90 || !Number.isFinite(at)) {
      interrupt();
      return 'unknown';
    }
    if (lastAt !== undefined && at <= lastAt) {
      interrupt();
      return 'unknown';
    }
    if (lastAt !== undefined && at - lastAt > maxGap) interrupt();
    lastAt = at;
    const angle = Math.abs(yaw);
    if (angle <= ATTENTION.forwardDegrees) {
      cancelInvitation();
      awayFrom = undefined;
      if (forwardFrom === undefined) forwardFrom = at;
      if (waved && at - forwardFrom >= ATTENTION.forwardMs) {
        waved = paused = false;
        return 'return';
      }
      return 'forward';
    }
    forwardFrom = undefined;
    // A return during a reward still counts. Do not start a new turn
    // until the game can show the Doctor again.
    if (!receptive || angle < ATTENTION.awayDegrees) {
      cancelInvitation();
      awayFrom = undefined;
      return 'uncertain';
    }
    if (awayFrom === undefined) awayFrom = at;
    const elapsed = at - awayFrom;
    if (!waved && elapsed >= ATTENTION.awayMs) {
      waved = true;
      invitationPending = true;
      return 'wave';
    }
    if (waved && !paused && pauseAllowed && elapsed >= ATTENTION.pauseMs) {
      cancelInvitation();
      paused = true;
      return 'pause';
    }
    return 'away';
  }

  return { observe, interrupt, takeInvitation, cancelInvitation };
}


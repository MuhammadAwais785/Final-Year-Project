// FR-4. A head turn is an approximation, never an assessment of the child.
// Only fresh observations advance these timers. Silence cannot trigger a cue.
import { ATTENTION, headDirection } from '../m05_vision_ai/attentionRules';
export { ATTENTION };

export function invitation(language, childName) {
  const name = childName?.trim();
  if (language === 'ur') return (name ? name + '، ' : '') + 'آؤ، مل کر کھیلتے ہیں۔';
  return (name ? 'Hey ' + name + '! ' : '') + "Let's play together!";
}

export function createAttentionController(maxGap) {
  let lastAt;
  let awayFrom;
  let awaySide;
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
    awayFrom = awaySide = forwardFrom = lastAt = undefined;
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
    if (lastAt !== undefined && at - lastAt >= maxGap) interrupt();
    lastAt = at;
    const side = headDirection(yaw);
    if (side === 0) {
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
    if (!receptive || side === undefined) {
      cancelInvitation();
      awayFrom = undefined;
      return 'uncertain';
    }
    // Alternating left/right detections do not establish one sustained turn.
    if (awayFrom === undefined || awaySide !== side) {
      cancelInvitation();
      awaySide = side;
      awayFrom = at;
    }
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


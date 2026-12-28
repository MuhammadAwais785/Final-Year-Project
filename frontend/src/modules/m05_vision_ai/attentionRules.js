export const ATTENTION = Object.freeze({
  awayDegrees: 30, forwardDegrees: 16, awayMs: 2500, forwardMs: 500,
  pauseMs: 12000, voiceCooldownMs: 15000, turnMs: 500,
});

// The live cue and the optional history must agree on the same neutral band.
export function headDirection(yaw) {
  if (Math.abs(yaw) <= ATTENTION.forwardDegrees) return 0;
  if (Math.abs(yaw) >= ATTENTION.awayDegrees) return Math.sign(yaw);
  return undefined;
}

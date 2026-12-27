// One pass per cue. Tracks are evenly spaced keyframes in degrees, design
// units or scale factors. The final pose holds until the activity changes.
export const POSES = {
  idle: { arm: 'relaxed' },
  wave: {
    arm: 'palm', ms: 1470,
    wrist: [0, -10, 2, -10, 2, -6, 0],
    tilt: [0, -4, -3, 0],
  },
  listen: { arm: 'listen', ms: 500, tilt: [0, 3, 5, 4] },
  think: { arm: 'think', ms: 720, tilt: [0, -4, -5, -3] },
  point: { arm: 'point', ms: 960, wrist: [0, -8, -2, -7, -3] },
  encourage: { arm: 'encourage', ms: 880, tilt: [0, 4, 3, 1], nod: [0, 6, 0] },
  nod: {
    arm: 'relaxed', happy: true, ms: 810, nod: [0, 11, 0, 8, 0],
    closeEyes: [0, 0, 1, 1, 0, 0, 0, 0, 0],
  },
  highFive: {
    arm: 'palm', happy: true, ms: 920,
    wrist: [0, -8, -5, -4, 0],
    reach: [1, 1.13, 1.18, 1.06, 1],
    nod: [0, 7, 0, 4, 0],
  },
  attention: {
    arm: 'palm', ms: 1360,
    wrist: [0, -9, 2, 0, -9, 2, 0],
    tilt: [0, 5, 0, 5, 0],
  },
};

// Both screening and the games use the recorder's actual capture phases.
export function captureGesture(phase) {
  if (phase === 'listening') return 'listen';
  if (phase === 'processing') return 'think';
  return 'idle';
}

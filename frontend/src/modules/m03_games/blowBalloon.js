// Pure balloon logic for the blow game. No React, no audio.
import { BLOW } from '../../utils/constants';

const MAX_STEP_MS = 300; // a long gap between chunks (mic start-up) must not jump the balloon

/** New fill (0-1) after `dtMs` of the given mic level: grows while blowing, shrinks slowly otherwise. */
export function nextFill(fill, level, dtMs, cfg = BLOW) {
  const step = Math.min(Math.max(dtMs, 0), MAX_STEP_MS) / cfg.FILL_MS;
  const next = level >= cfg.THRESHOLD_RMS ? fill + step : fill - step * cfg.SHRINK_RATE;
  return Math.min(1, Math.max(0, next));
}

/** Balloon image scale: starts small, full size when full. */
export const balloonScale = (fill) => 0.4 + 0.6 * fill;

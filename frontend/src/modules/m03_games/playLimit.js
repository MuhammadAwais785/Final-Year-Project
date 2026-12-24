import { PLAY_LIMIT } from '../../utils/constants';
import { dayOf } from '../../utils/helpers';

// Daily play time from the saved rounds. The app should not add to a child's screen time, so it asks for a rest.
const MINUTE = 60 * 1000;

/** Minutes of speech games started today (the phone's own calendar day). One round counts at most MAX_ROUND_MINUTES, in case the phone was left open. */
export function minutesPlayedToday(sessions, now = Date.now()) {
  const today = dayOf(now);
  const ms = (sessions ?? [])
    .filter((s) => dayOf(s.startedAt) === today)
    .reduce((sum, s) => sum + Math.min(Math.max(0, s.endedAt - s.startedAt) || 0, PLAY_LIMIT.MAX_ROUND_MINUTES * MINUTE), 0);
  return ms / MINUTE;
}

/** True when today's play has reached the limit. `allowed` is the limit after a grown-up added time. */
export const needsRest = (minutes, allowed = PLAY_LIMIT.DAILY_MINUTES) => minutes >= allowed;

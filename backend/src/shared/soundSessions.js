// A one-sound drill earns practice credit but cannot measure a whole level.
// Namespace new drill IDs so sessions and attempts keep their existing sync
// contract across offline restores. The ID carries no prompt or child data.
const FOCUS_PREFIX = 'sound-focus-';

function focusSessionId(id) {
  return FOCUS_PREFIX + id;
}

function isSoundFocus(session) {
  return session?.activity === 'sound_imitation' && typeof session.clientId === 'string' &&
    session.clientId.startsWith(FOCUS_PREFIX);
}

module.exports = { focusSessionId, isSoundFocus };

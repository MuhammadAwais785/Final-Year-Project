import { attentionMode, attentionPayload, validAttention } from '../../../../backend/src/shared/attentionPolicy';
import { hasCameraPermission } from '../../utils/permissions';
import { loadConsent } from '../m01_onboarding/consentStore';
import { getAttentionHistory } from '../m05_vision_ai/attentionStore';
import { canUseMood } from '../../../../backend/src/shared/moodPolicy';

export async function readAttention(childId) {
  const consent = await loadConsent(childId);
  const mode = attentionMode(consent);
  const camera = consent?.cameraAllowed !== true ? 'off'
    : await hasCameraPermission() ? 'allowed' : 'blocked';
  const rows = mode === 'off' ? [] : await getAttentionHistory(childId);
  return { mode, camera, rows, moodAllowed: canUseMood(consent) };
}

// The same segment can be cached on this phone and already exist in the
// report. Accept only this child's totals. The local copy wins on a retry.
export function mergeAttention(childId, local, remote) {
  if (!local?.rows || local.mode === 'off') return local;
  const rows = new Map();
  function add(list) {
    for (const row of list) {
      if (row?.childId === childId && validAttention(row)) {
        rows.set(row.clientId, attentionPayload(row));
      }
    }
  }
  if (local.mode === 'sync' && Array.isArray(remote)) add(remote);
  add(local.rows);
  return { ...local, rows: Array.from(rows.values()) };
}

const keys = ['monitoredMs', 'reliableMs', 'turns', 'waves', 'pauses'];
const empty = () => ({ monitoredMs: 0, reliableMs: 0, turns: 0, waves: 0, pauses: 0 });

// Local calendar boundaries keep a daylight-saving change inside its day.
// The newest week always ends today. Each segment belongs to its last sample.
export function attentionPeriod(rows, weekly, now = Date.now()) {
  const span = weekly ? 7 : 1;
  const count = weekly ? 4 : 7;
  const today = new Date(now);
  function offset(days) {
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days).getTime();
  }
  const points = Array.from({ length: count }, (_, index) => {
    const end = (index + 1 - count) * span;
    return { start: offset(end - span + 1), end: offset(end), ...empty() };
  });
  const totals = empty();
  for (const row of rows) {
    if (!validAttention(row) || row.at > now) continue;
    const point = points.find((entry, i) => row.at >= entry.start && (!points[i + 1] || row.at < points[i + 1].start));
    if (!point) continue;
    for (const key of keys) {
      point[key] += row[key];
      totals[key] += row[key];
    }
  }
  return { points, totals };
}

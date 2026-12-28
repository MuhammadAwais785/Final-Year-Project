const HISTORY_MS = 35 * 86400000;
const ATTENTION_BATCH_LIMIT = 250;

// Legacy camera and mood permissions do not opt a family into attention history.
function attentionMode(record) {
  if (record?.audioLocalAllowed !== true || record.cameraAllowed !== true) return 'off';
  return ['local', 'sync'].includes(record.attentionMode) ? record.attentionMode : 'off';
}

function commonMode(a, b) {
  const modes = [attentionMode(a), attentionMode(b)];
  if (modes.includes('off')) return 'off';
  return modes.includes('local') ? 'local' : 'sync';
}

function maySyncAttention(consent, version) {
  return attentionMode(consent) === 'sync' && consent.version === version;
}

const fields = ['childId', 'clientId', 'at', 'monitoredMs', 'reliableMs', 'turns', 'waves', 'pauses', 'consentVersion'];
const count = (n, limit) => Number.isSafeInteger(n) && n >= 0 && n <= limit;

function validAttention(row) {
  return !!row && typeof row.childId === 'string' && !!row.childId.trim() &&
    typeof row.clientId === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(row.clientId) &&
    count(row.at, 8640000000000000) && row.at > 0 &&
    count(row.consentVersion, 2147483647) && row.consentVersion > 0 &&
    count(row.monitoredMs, 86400000) && row.monitoredMs > 0 &&
    count(row.reliableMs, row.monitoredMs) && count(row.turns, 172800) &&
    count(row.waves, 172800) && count(row.pauses, 1);
}

function attentionPayload(row) {
  return Object.fromEntries(fields.map((name) => [name, row[name]]));
}

module.exports = {
  attentionMode, commonMode, maySyncAttention, validAttention, attentionPayload, fields,
  HISTORY_MS, ATTENTION_BATCH_LIMIT
};

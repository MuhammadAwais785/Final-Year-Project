const { attemptScore } = require('./speechScoring');
const { colourIds } = require('./colourCatalog');
const { namingItems } = require('./namingCatalog');
const { soundIds } = require('./practiceCatalog');

const known = new Set([...colourIds, ...soundIds, ...namingItems.map((item) => item.id)]);

// Restore pages can overlap. Keep the first copy of each session or receipt.
// Speech sessions and play receipts have separate client ID spaces.
function childRounds(rows, childId) {
  const seen = new Set();
  return rows.filter((row) => {
    if (!row || (childId && row.childId !== childId)) return false;
    if (!row.clientId) return true;
    if (seen.has(row.clientId)) return false;
    seen.add(row.clientId);
    return true;
  });
}

// The server de-duplicates on these three fields within the account.
function attemptKey({ sessionClientId, promptId, at }) {
  return JSON.stringify([sessionClientId, promptId, at]);
}

// Parents can inspect individual scored tries, including retries. Project
// only trusted catalog IDs and numeric metadata into reports and PDFs.
function clarityAttempts(sessions, attempts) {
  const ids = new Set(sessions.map((s) => s.clientId).filter(Boolean));
  const seen = new Set();
  const rows = [];
  for (const a of attempts) {
    if (!ids.has(a?.sessionClientId) || !a.promptId || !Number.isSafeInteger(a.at) ||
        Math.abs(a.at) > 8640000000000000) continue;
    const key = attemptKey(a);
    if (seen.has(key)) continue;
    seen.add(key);
    const score = attemptScore(a);
    if (score === null) continue;
    rows.push({ at: a.at, promptId: known.has(a.promptId) ? a.promptId : null, status: a.status, score });
  }
  return rows.sort((a, b) => b.at - a.at);
}

// Use the same active time in goals, local reports and cloud analytics.
// Attempt timestamps still refer to the original, unshifted session clock.
function sessionDurationMs(session) {
  if (session?.startedAt == null || session.endedAt == null) return 0;
  const elapsed = Number(session.endedAt) - Number(session.startedAt);
  const paused = Number.isSafeInteger(session.pausedMs) ? Math.max(0, session.pausedMs) : 0;
  return Number.isFinite(elapsed) ? Math.max(0, elapsed - paused) : 0;
}

module.exports = { childRounds, attemptKey, clarityAttempts, sessionDurationMs };

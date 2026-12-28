const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { badRequest } = require('../utils/httpError');
const { applyLimitAndOffset, fetchAllPaged } = require('../utils/pagination');
const { validPlayReward } = require('../shared/trophyPolicy');

// A tap or balloon game is never a speech session. Derive stickers from
// the round rather than trusting client-supplied badges or completion flags.
const allowed = new Set(['childId', 'clientId', 'mode', 'turns', 'stars', 'endedAt', 'durationMs']);

function prepare(guardianId, records = []) {
  if (!Array.isArray(records)) throw badRequest('playRewards must be an array');
  const unique = new Map();
  for (const r of records) {
    if (!validPlayReward(r) || typeof r.childId !== 'string' || !r.childId.trim() ||
        Object.keys(r).some((key) => !allowed.has(key))) throw badRequest('Invalid play reward');
    const key = JSON.stringify([r.childId, r.clientId]);
    if (!unique.has(key)) unique.set(key, {
      guardian_id: guardianId, child_id: r.childId, client_id: r.clientId,
      ...(r.durationMs !== undefined ? { duration_ms: r.durationMs } : {}),
      mode: r.mode, turns: r.turns, stars: r.stars, ended_at: new Date(r.endedAt).toISOString()
    });
  }
  return [...unique.values()];
}

async function upsertMissing(rows) {
  if (!rows.length) return 0;
  const { data, error } = await getSupabase().from('play_rewards')
    .upsert(rows, { onConflict: 'guardian_id,child_id,client_id', ignoreDuplicates: true }).select('id');
  throwIfSupabaseError(error);
  return data?.length || 0;
}

function findForChild(guardianId, childId) {
  if (!childId) return [];
  return fetchAllPaged(async (offset, limit) => {
    const query = getSupabase().from('play_rewards').select('*')
      .eq('guardian_id', guardianId).eq('child_id', childId)
      .order('ended_at', { ascending: false }).order('id', { ascending: false });
    const { data, error } = await applyLimitAndOffset(query, limit, offset);
    throwIfSupabaseError(error);
    return (data || []).map((row) => ({
      childId: row.child_id, clientId: row.client_id, mode: row.mode,
      ...(row.duration_ms != null ? { durationMs: Number(row.duration_ms) } : {}),
      turns: row.turns, stars: row.stars, endedAt: Date.parse(row.ended_at)
    }));
  });
}

module.exports = { prepare, upsertMissing, findForChild };

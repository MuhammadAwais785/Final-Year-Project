const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { badRequest } = require('../utils/httpError');
const { applyLimitAndOffset, fetchAllPaged } = require('../utils/pagination');
const { attentionMode, validAttention, fields, HISTORY_MS } = require('../shared/attentionPolicy');
const ConsentRecord = require('./ConsentRecord');

function prepare(guardianId, records = []) {
  if (!Array.isArray(records)) throw badRequest('attentionSummaries must be an array');
  const seen = new Set();
  return records.map((record) => {
    if (!validAttention(record) || Object.keys(record).some((key) => !fields.includes(key))) {
      throw badRequest('Invalid attention summary');
    }
    const key = JSON.stringify([record.childId, record.clientId]);
    if (seen.has(key)) throw badRequest('Duplicate attention summary');
    seen.add(key);
    return {
      child_id: record.childId, guardian_id: guardianId, client_id: record.clientId,
      monitored_ms: record.monitoredMs, reliable_ms: record.reliableMs, consent_version: record.consentVersion,
      turns: record.turns, waves: record.waves, pauses: record.pauses, at: new Date(record.at).toISOString()
    };
  });
}

async function upsertMissing(rows) {
  const { data, error } = await getSupabase().from('attention_summaries')
    .upsert(rows, { onConflict: 'guardian_id,child_id,client_id', ignoreDuplicates: true }).select('id');
  throwIfSupabaseError(error);
  return data?.length || 0;
}

async function findRecent(guardianId, childId) {
  if (!childId || attentionMode(await ConsentRecord.findLatestByChild(guardianId, childId)) !== 'sync') return [];
  const cutoff = new Date(Date.now() - HISTORY_MS).toISOString();
  return fetchAllPaged(async (offset, limit) => {
    const query = getSupabase().from('attention_summaries').select('*')
      .eq('guardian_id', guardianId).eq('child_id', childId).gte('at', cutoff)
      .order('at', { ascending: false }).order('id', { ascending: false });
    const { data, error } = await applyLimitAndOffset(query, limit, offset);
    throwIfSupabaseError(error);
    return (data || []).map((row) => ({
      childId: row.child_id, clientId: row.client_id, at: Date.parse(row.at),
      monitoredMs: row.monitored_ms, reliableMs: row.reliable_ms, consentVersion: row.consent_version,
      turns: row.turns, waves: row.waves, pauses: row.pauses
    }));
  });
}

async function removeByChild(guardianId, childId) {
  const { count, error } = await getSupabase().from('attention_summaries').delete({ count: 'exact' })
    .eq('guardian_id', guardianId).eq('child_id', childId);
  throwIfSupabaseError(error);
  return count || 0;
}

module.exports = { prepare, upsertMissing, findRecent, removeByChild };

const { getSupabase, throwIfSupabaseError, isMissingRpcError } = require('../config/db');
const { badRequest, httpError } = require('../utils/httpError');
const { validatePlan } = require('../shared/goalPolicy');
const catalog = require('./skillPrompts');
const { applyLimitAndOffset, fetchAllPaged } = require('../utils/pagination');

function validateGoals(goals) {
  const result = validatePlan(goals, catalog);
  if (!result.valid) throw badRequest(`Invalid goal plan (${result.errors[0].code})`);
  return goals.map(({ id, type, target, skill, plan }) => ({
    client_goal_id: id, type, target: target ?? null, skill: skill ?? null, ...(plan ? { plan } : {})
  }));
}

function toResponse(row) {
  const base = { id: row.client_goal_id, type: row.type };
  if (row.target != null) base.target = row.target;
  if (row.skill) base.skill = row.skill;
  if (row.plan) base.plan = row.plan;
  return base;
}

async function findByChild(guardianId, childId) {
  const { data, error } = await getSupabase()
    .from('child_goals')
    .select('*')
    .eq('guardian_id', guardianId)
    .eq('child_id', childId)
    .order('created_at', { ascending: true });
  throwIfSupabaseError(error);
  return (data || []).map(toResponse);
}

// Keep offline changes pending if the database cannot apply the entire plan atomically.
async function replaceForChild(guardianId, childId, goals, revision) {
  const prepared = validateGoals(goals);
  if (revision !== undefined && (typeof revision !== 'string' || !revision || revision.length > 240)) {
    throw badRequest('Invalid goal version');
  }
  const method = prepared.some((row) => row.plan) ? 'replace_child_goals_v9' : 'replace_child_goals';
  const { data, error } = await getSupabase().rpc(revision === undefined ? method : 'replace_child_goals_checked', {
    ...(revision === undefined ? {} : { p_revision: revision }),
    p_guardian_id: guardianId, p_child_id: childId, p_goals: prepared
  });
  if (error?.message === 'goal_revision_changed') throw httpError(409, 'Goals changed on another device');
  if (isMissingRpcError(error)) throw httpError(503, 'Goal storage requires a database update');
  if (error?.code === 'PT409') throw httpError(409, 'Update the app before editing scheduled goals');
  throwIfSupabaseError(error);
  return (data || []).map(toResponse);
}

async function pastGoals(guardianId, childId) {
  return fetchAllPaged(async (offset, limit) => {
    const query = getSupabase().from('goal_history').select('goal')
      .eq('guardian_id', guardianId).eq('child_id', childId)
      .order('started_ms', { ascending: false }).order('goal_id');
    const { data, error } = await applyLimitAndOffset(query, limit, offset);
    throwIfSupabaseError(error);
    return (data || []).map((row) => row.goal);
  });
}

module.exports = { findByChild, pastGoals, replaceForChild };

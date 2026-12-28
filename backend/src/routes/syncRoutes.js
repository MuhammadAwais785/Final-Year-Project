const router = require('express').Router();
const { getSupabase, throwIfSupabaseError } = require('../config/db');
const Attempt = require('../models/Attempt');
const Baseline = require('../models/Baseline');
const BreakEvent = require('../models/BreakEvent');
const { drainAlerts } = require('../services/breakAlerts');
const ChildGoal = require('../models/ChildGoal');
const ChildProfile = require('../models/ChildProfile');
const ConsentRecord = require('../models/ConsentRecord');
const PlayReward = require('../models/PlayReward');
const AttentionSummary = require('../models/AttentionSummary');
const { maySyncAttention, ATTENTION_BATCH_LIMIT } = require('../shared/attentionPolicy');
const Session = require('../models/Session');
const StressSummary = require('../models/StressSummary');
const { requireAuth } = require('../middleware/auth');
const { httpError } = require('../utils/httpError');

const ALLOWED_BODY_KEYS = new Set(['sessions', 'attempts', 'stressSummaries', 'breakEvents', 'playRewards', 'attentionSummaries']);
const SYNC_BATCH_LIMITS = [
  ['sessions', 250],
  ['attempts', 2500],
  ['stressSummaries', 500],
  ['attentionSummaries', ATTENTION_BATCH_LIMIT],
  ['playRewards', 250],
  ['breakEvents', 250]
];

function assertSyncBatchLimits(body) {
  for (const [key, maxItems] of SYNC_BATCH_LIMITS) {
    if (body[key] !== undefined && Array.isArray(body[key]) && body[key].length > maxItems) {
      throw httpError(400, `${key} batch cannot exceed ${maxItems} items per sync request`);
    }
  }
}

router.post('/', requireAuth, async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'Sync payload must be an object with sessions and attempts');
  }

  for (const key of Object.keys(body)) {
    if (!ALLOWED_BODY_KEYS.has(key)) {
      throw httpError(400, `Field '${key}' is not allowed in sync payload (BR-20)`);
    }
  }

  assertSyncBatchLimits(body);

  const sessionRows = Session.prepareSessions(req.guardianId, body.sessions);
  const attemptRows = Attempt.prepareAttempts(req.guardianId, body.attempts);
  const stressRows = StressSummary.prepareSummaries(req.guardianId, body.stressSummaries);
  const breakRows = BreakEvent.prepareBreakEvents(req.guardianId, body.breakEvents, { allowDismissals: true });

  const rewardRows = PlayReward.prepare(req.guardianId, body.playRewards);
  const attentionRows = AttentionSummary.prepare(req.guardianId, body.attentionSummaries);
  const referencedChildIds = new Set([
    ...attentionRows.map((r) => r.child_id),
    ...rewardRows.map((r) => r.child_id),
    ...sessionRows.map((s) => s.child_id),
    ...stressRows.map((s) => s.child_id),
    ...breakRows.map((b) => b.child_id)
  ]);

  const needsReceipt = req.get('X-Sync-Receipt') === '1';
  if (needsReceipt && referencedChildIds.size !== 1) {
    throw httpError(400, 'A receipt requires exactly one child');
  }
  if (referencedChildIds.size > 0) {
    const ownedProfiles = await ChildProfile.findByGuardian(req.guardianId);
    const ownedIds = new Set(ownedProfiles.map((p) => p.id));
    for (const childId of referencedChildIds) {
      if (!ownedIds.has(childId)) {
        throw httpError(400, 'Sync payload references an unknown child profile');
      }
    }
  }

  // Enforce BR-24 / BR-25: derived stress data requires cameraAllowed && derivedSyncAllowed
  const consentRequiredChildIds = new Set([
    ...stressRows.map((r) => r.child_id),
    ...breakRows.filter(BreakEvent.requiresStressConsent).map((r) => r.child_id)
  ]);
  const permissions = new Map();
  const required = new Set([...consentRequiredChildIds, ...attentionRows.map((row) => row.child_id)]);
  for (const childId of required) {
    const consent = await ConsentRecord.findLatestByChild(req.guardianId, childId);
    permissions.set(childId, consent);
    if (consentRequiredChildIds.has(childId) && (!consent?.cameraAllowed || !consent?.derivedSyncAllowed)) {
      throw httpError(403, 'Derived stress summary sync requires active camera and derivedSync consent (BR-24)');
    }
  }

  if (stressRows.some((row) => row.mood && (permissions.get(row.child_id)?.version !== row.consent_version ||
      !permissions.get(row.child_id)?.audioLocalAllowed))) {
    throw httpError(403, 'Mood summaries require current parental permission');
  }
  if (attentionRows.some((row) => !maySyncAttention(permissions.get(row.child_id), row.consent_version))) {
    throw httpError(403, 'Attention sync requires current parental permission');
  }

  if (attemptRows.length > 0) {
    const batchSessionIds = new Set(sessionRows.map((s) => s.client_id));
    const missingFromBatch = Array.from(new Set(
      attemptRows.map((a) => a.session_client_id).filter((id) => !batchSessionIds.has(id))
    ));
    const existingIds = await Session.findExistingClientIds(req.guardianId, missingFromBatch);
    for (const id of missingFromBatch) {
      if (!existingIds.has(id)) {
        throw httpError(400, `Attempt references unknown session '${id}'`);
      }
    }
  }

  const synced = await Session.upsertMissing(req.guardianId, sessionRows);
  const syncedAttempts = await Attempt.upsertMissing(req.guardianId, attemptRows);
  const syncedStressSummaries = await StressSummary.upsertMissing(req.guardianId, stressRows);
  const syncedBreakEvents = await BreakEvent.upsertMissing(req.guardianId, breakRows);
  if (syncedBreakEvents && breakRows.some((row) => row.recovery === 'persistent')) void drainAlerts();

  const response = { synced, syncedAttempts, syncedStressSummaries };
  if (attentionRows.length) response.syncedAttentionSummaries = await AttentionSummary.upsertMissing(attentionRows);
  if (body.playRewards !== undefined) response.syncedPlayRewards = await PlayReward.upsertMissing(rewardRows);
  if (body.breakEvents !== undefined) {
    response.syncedBreakEvents = syncedBreakEvents;
  }
  if (needsReceipt) {
    const [childId] = referencedChildIds;
    const rows = [
      ...sessionRows.map(({ client_id, stars, practiced }) => ({ kind: 'session', client_id, stars, practiced })),
      ...attemptRows.map(({ session_client_id, prompt_id, at }) => ({ kind: 'attempt', session_client_id, prompt_id, at })),
      ...rewardRows.map(({ client_id, stars }) => ({ kind: 'reward', client_id, stars })),
      ...breakRows.map(({ client_id, acknowledged_at }) => ({ kind: 'break', client_id, dismissed: !!acknowledged_at })),
      ...stressRows.map(({ client_id }) => ({ kind: 'stress', client_id })),
      ...attentionRows.map(({ client_id }) => ({ kind: 'attention', client_id })),
    ];
    const { data, error } = await getSupabase().rpc('sync_receipt', {
      p_guardian_id: req.guardianId, p_child_id: childId, p_rows: rows,
    });
    throwIfSupabaseError(error);
    if (data !== true) throw httpError(409, 'Could not confirm the whole batch');
    response.receipt = { childId, count: rows.length };
  }
  res.json(response);
});

router.get('/changes', requireAuth, async (req, res) => {
  const { data, error } = await getSupabase().rpc('sync_changes', { p_guardian_id: req.guardianId });
  throwIfSupabaseError(error);
  if (!Array.isArray(data)) throw httpError(503, 'Sync versions unavailable');
  res.set('Cache-Control', 'no-store').json({ children: data });
});

router.get('/status', requireAuth, async (req, res) => {
  const childId = req.query.childId ? String(req.query.childId) : undefined;
  const profiles = await ChildProfile.findByGuardian(req.guardianId);

  if (childId && !profiles.some((p) => p.id === childId)) {
    return res.status(404).json({ message: 'Child profile not found' });
  }

  const [sessions, stressSummaries, breakEvents] = await Promise.all([
    Session.findAllByGuardian(req.guardianId, { childId }),
    StressSummary.findAllByGuardian(req.guardianId, { childId }),
    BreakEvent.findAllByGuardian(req.guardianId, { childId })
  ]);

  const attempts = await Attempt.findByGuardianSessions(
    req.guardianId,
    sessions.map((s) => s.clientId)
  );

  let consentVersion = null;
  let goalsCount = 0;
  let baselinesCount = 0;

  if (childId) {
    const [consent, goals, baselineInfo] = await Promise.all([
      ConsentRecord.findLatestByChild(req.guardianId, childId),
      ChildGoal.findByChild(req.guardianId, childId),
      Baseline.findByChild(req.guardianId, childId)
    ]);
    consentVersion = consent?.version ?? null;
    goalsCount = goals.length;
    baselinesCount = baselineInfo.baselines.length;
  }

  const timestamps = [
    ...sessions.map((s) => (s.updatedAt ? Date.parse(s.updatedAt) : s.endedAt)),
    ...stressSummaries.map((s) => s.at),
    ...breakEvents.map((b) => b.endedAt || b.startedAt)
  ].filter(Number.isFinite);

  const lastSyncedAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;

  return res.json({
    childId: childId || null,
    lastSyncedAt,
    counts: {
      profiles: childId ? 1 : profiles.length,
      sessions: sessions.length,
      attempts: attempts.length,
      stressSummaries: stressSummaries.length,
      breakEvents: breakEvents.length,
      ...(childId ? { consentVersion, goals: goalsCount, baselines: baselinesCount } : {})
    }
  });
});

module.exports = router;

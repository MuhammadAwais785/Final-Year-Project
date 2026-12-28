const router = require('express').Router();
const BreakEvent = require('../models/BreakEvent');
const ChildProfile = require('../models/ChildProfile');
const ConsentRecord = require('../models/ConsentRecord');
const { requireAuth } = require('../middleware/auth');
const { httpError } = require('../utils/httpError');

const { activeEpisodes } = require('../shared/interventionPolicy');
const { registerDevice, drainAlerts } = require('../services/breakAlerts');
const { configured } = require('../services/parentPush');

router.get('/channel/:platform', requireAuth, (req, res) => {
  res.json({ configured: configured(req.params.platform) });
});
router.put('/channel', requireAuth, registerDevice);

function formatGentleAlert({ latest: breakEvent, items }, childName) {
  const who = childName || 'Your child';
  return {
    id: breakEvent.id,
    breakEventId: breakEvent.id,
    count: items.length,
    breakEventIds: items.map((item) => item.id),
    childId: breakEvent.childId,
    activity: breakEvent.activity,
    startedAt: breakEvent.startedAt,
    endedAt: breakEvent.endedAt,
    acknowledgedAt: breakEvent.acknowledgedAt,
    message: {
      en: `${who} may need a little support. Please check in gently.`,
      ur: 'براہ کرم بچے کے پاس جائیں اور نرمی سے اس کا حال پوچھیں۔'
    }
  };
}

/**
 * Lists M-07 calming break events and active non-clinical parent check-in alerts (CON-6).
 */
router.get('/', requireAuth, async (req, res) => {
  const childId = req.query.childId ? String(req.query.childId) : undefined;
  const unacknowledgedOnly = req.query.unacknowledgedOnly === 'true';
  const openAlertId = req.query.openAlertId;
  if (openAlertId !== undefined && (typeof openAlertId !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(openAlertId))) {
    throw httpError(400, 'Invalid alert ID');
  }

  const profiles = await ChildProfile.findByGuardian(req.guardianId);
  const nameByChildId = new Map(profiles.map((p) => [p.id, p.name]));

  if (childId && !nameByChildId.has(childId)) {
    return res.status(404).json({ message: 'Child profile not found' });
  }

  const breakEvents = await BreakEvent.findRecentByGuardian(req.guardianId, {
    childId,
    unacknowledgedOnly
  });

  // Keep older pending episodes reachable even after many short or manual breaks.
  if (req.query.inbox === 'true' && breakEvents.length >= 100) {
    const recent = new Set(breakEvents.map((row) => row.id));
    const pending = await BreakEvent.findAllByGuardian(req.guardianId, { childId, unacknowledgedOnly: true });
    breakEvents.push(...pending.filter((row) => !recent.has(row.id)));
  }
  if (openAlertId && !childId && !unacknowledgedOnly && !breakEvents.some((row) => row.id === openAlertId)) {
    const selected = await BreakEvent.findEpisode(req.guardianId, openAlertId);
    if (selected && nameByChildId.has(selected.childId)) breakEvents.push(selected);
  }

  const activeAlerts = activeEpisodes(breakEvents)
    .map((group) => formatGentleAlert(group, nameByChildId.get(group.latest.childId)));

  return res.json({
    breakEvents,
    activeAlerts,
    unacknowledgedCount: activeAlerts.length
  });
});

/**
 * Logs a single calming break event directly when online (BR-24, BR-25).
 */
router.post('/breaks', requireAuth, async (req, res) => {
  const [row] = BreakEvent.prepareBreakEvents(req.guardianId, [req.body]);
  const child = await ChildProfile.findByIdForGuardian(row.child_id, req.guardianId);
  if (!child) {
    return res.status(404).json({ message: 'Child profile not found' });
  }

  if (BreakEvent.requiresStressConsent(row)) {
    const consent = await ConsentRecord.findLatestByChild(req.guardianId, row.child_id);
    if (!consent?.cameraAllowed || !consent?.derivedSyncAllowed) {
      throw httpError(403, 'Derived stress break sync requires active camera and derivedSync consent (BR-24)');
    }
  }

  const synced = await BreakEvent.upsertMissing(req.guardianId, [row]);
  if (synced && row.recovery === 'persistent') void drainAlerts();
  const breakEvent = await BreakEvent.findByClientId(req.guardianId, row.client_id);
  return res.status(201).json({ synced, breakEvent });
});

/**
 * Marks a gentle stress/calming-break parent alert as dismissed/acknowledged.
 */
router.patch('/breaks/:id/dismiss', requireAuth, async (req, res) => {
  const updated = await BreakEvent.acknowledgeById(req.params.id, req.guardianId);
  if (!updated) {
    return res.status(404).json({ message: 'Break event not found' });
  }
  return res.json({ breakEvent: updated });
});

module.exports = router;

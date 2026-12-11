const router = require('express').Router();
const BreakEvent = require('../models/BreakEvent');
const ChildProfile = require('../models/ChildProfile');
const ConsentRecord = require('../models/ConsentRecord');
const { requireAuth } = require('../middleware/auth');
const { httpError } = require('../utils/httpError');

function formatGentleAlert(breakEvent, childName) {
  const who = childName || 'Your child';
  return {
    id: breakEvent.id,
    breakEventId: breakEvent.id,
    childId: breakEvent.childId,
    activity: breakEvent.activity,
    startedAt: breakEvent.startedAt,
    endedAt: breakEvent.endedAt,
    acknowledgedAt: breakEvent.acknowledgedAt,
    message: {
      en: `${who} had a calming break after heightened stress check-ins. You may want to check in gently.`,
      ur: `${childName || 'بچے'} کے لیے تناؤ کے اشاروں کے بعد پُرسکون وقفہ شروع ہوا۔ آپ نرمی سے حال پوچھ سکتے ہیں۔`
    }
  };
}

/**
 * Lists M-07 calming break events and active non-clinical parent check-in alerts (CON-6).
 */
router.get('/', requireAuth, async (req, res) => {
  const childId = req.query.childId ? String(req.query.childId) : undefined;
  const unacknowledgedOnly = req.query.unacknowledgedOnly === 'true';

  const profiles = await ChildProfile.findByGuardian(req.guardianId);
  const nameByChildId = new Map(profiles.map((p) => [p.id, p.name]));

  if (childId && !nameByChildId.has(childId)) {
    return res.status(404).json({ message: 'Child profile not found' });
  }

  const breakEvents = await BreakEvent.findRecentByGuardian(req.guardianId, {
    childId,
    unacknowledgedOnly
  });

  const activeAlerts = breakEvents
    .filter((event) => event.acknowledgedAt === null)
    .map((event) => formatGentleAlert(event, nameByChildId.get(event.childId)));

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

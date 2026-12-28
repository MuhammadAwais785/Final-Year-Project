const router = require('express').Router();
const Baseline = require('../models/Baseline');
const BreakEvent = require('../models/BreakEvent');
const ChildGoal = require('../models/ChildGoal');
const ChildProfile = require('../models/ChildProfile');
const ConsentRecord = require('../models/ConsentRecord');
const StressSummary = require('../models/StressSummary');
const AttentionSummary = require('../models/AttentionSummary');
const { requireAuth } = require('../middleware/auth');
const { requireOwnedChild } = require('../middleware/ownedChild');
const { createRateLimiter } = require('../middleware/rateLimit');
const { requireParentPin } = require('../controllers/authController');

const ownedChild = requireOwnedChild('id');
const removalLimiter = createRateLimiter({ keyGenerator: (req) => req.guardianId });

router.get('/', requireAuth, async (req, res) => {
  const profiles = await ChildProfile.findByGuardian(req.guardianId);
  res.json(profiles);
});

router.post('/', requireAuth, async (req, res) => {
  const profile = await ChildProfile.create({
    guardianId: req.guardianId,
    name: req.body.name,
    age: req.body.age,
    language: req.body.language
  });
  res.status(201).json(profile);
});

async function updateProfile(req, res) {
  const updated = await ChildProfile.updateForGuardian(req.params.id, req.guardianId, req.body);
  if (!updated) return res.status(404).json({ message: 'Child profile not found' });
  return res.json(updated);
}

router.put('/:id', requireAuth, updateProfile);
router.patch('/:id', requireAuth, updateProfile);

// New phones target /confirmed so an older deployment cannot silently ignore the PIN.
router.delete(['/:id', '/:id/confirmed'], requireAuth, removalLimiter, ownedChild, requireParentPin, async (req, res) => {
  const deleted = await ChildProfile.removeForGuardian(req.params.id, req.guardianId, req.body?.expectedUpdatedAt);
  if (!deleted) return res.status(404).json({ message: 'Child profile not found' });
  return res.json(deleted);
});

router.get('/:id/avatar', requireAuth, ownedChild, (req, res) => {
  res.json({ childId: req.childProfile.id, avatar: req.childProfile.avatar });
});

router.put('/:id/avatar', requireAuth, ownedChild, async (req, res) => {
  const { expectedUpdatedAt, ...avatar } = req.body || {};
  const updated = await ChildProfile.updateAvatarForGuardian(req.params.id, req.guardianId, avatar, expectedUpdatedAt);
  if (!updated) return res.status(404).json({ message: 'Child profile not found' });
  return res.json({ childId: updated.id, avatar: updated.avatar });
});

router.get('/:id/consent', requireAuth, ownedChild, async (req, res) => {
  // Newest first. Use one snapshot so the latest permission always matches the history.
  const history = await ConsentRecord.findHistoryByChild(req.guardianId, req.params.id);
  res.json({ consent: history[0] ?? null, history });
});

router.post('/:id/consent', requireAuth, ownedChild, async (req, res) => {
  const { expectedVersion, ...input } = req.body || {};
  const consent = await ConsentRecord.saveForChild(req.guardianId, req.params.id, input, expectedVersion);
  res.status(201).json({ consent });
});

/**
 * Purges cloud-stored camera summaries and stress break events for a child (BR-25).
 * Optionally records consent withdrawal when withdrawConsent=true is passed.
 */
router.delete('/:id/consent/derived-data', requireAuth, ownedChild, async (req, res) => {
  const withdrawConsent = req.query.withdrawConsent === 'true' || req.body?.withdrawConsent === true;
  const [deletedStressSummaries, deletedStressBreaks, deletedAttentionSummaries] = await Promise.all([
    StressSummary.removeByChild(req.guardianId, req.params.id),
    BreakEvent.removeStressDerivedByChild(req.guardianId, req.params.id),
    AttentionSummary.removeByChild(req.guardianId, req.params.id)
  ]);

  let consent = await ConsentRecord.findLatestByChild(req.guardianId, req.params.id);
  if (withdrawConsent && (!consent || consent.derivedSyncAllowed || consent.cameraAllowed)) {
    consent = await ConsentRecord.saveForChild(req.guardianId, req.params.id, {
      audioLocalAllowed: consent?.audioLocalAllowed === true,
      cameraAllowed: false,
      derivedSyncAllowed: false
    });
  }

  return res.json({
    childId: req.params.id,
    deletedStressSummaries,
    deletedStressBreaks,
    deletedAttentionSummaries,
    consent
  });
});

router.get('/:id/goals', requireAuth, ownedChild, async (req, res) => {
  const goals = await ChildGoal.findByChild(req.guardianId, req.params.id);
  const history = req.query.history === 'true' ? await ChildGoal.pastGoals(req.guardianId, req.params.id) : undefined;
  res.json({ goals, history });
});

router.put('/:id/goals', requireAuth, ownedChild, async (req, res) => {
  const goals = await ChildGoal.replaceForChild(req.guardianId, req.params.id, req.body?.goals, req.body?.revision);
  res.json({ goals });
});

router.get('/:id/baselines', requireAuth, ownedChild, async (req, res) => {
  const data = await Baseline.findByChild(req.guardianId, req.params.id);
  res.json(data);
});

router.post('/:id/baselines', requireAuth, ownedChild, async (req, res) => {
  const baseline = await Baseline.saveForChild(req.guardianId, req.params.id, req.body);
  res.status(201).json({ baseline });
});

module.exports = router;

const router = require('express').Router();
const Attempt = require('../models/Attempt');
const ConsentRecord = require('../models/ConsentRecord');
const { canUseMood } = require('../shared/moodPolicy');
const Baseline = require('../models/Baseline');
const BreakEvent = require('../models/BreakEvent');
const ChildGoal = require('../models/ChildGoal');
const ChildProfile = require('../models/ChildProfile');
const PlayReward = require('../models/PlayReward');
const AttentionSummary = require('../models/AttentionSummary');
const Session = require('../models/Session');
const StressSummary = require('../models/StressSummary');
const { requireAuth } = require('../middleware/auth');
const { requireOwnedChild } = require('../middleware/ownedChild');
const { buildPeriodReport, computeDashboardStats } = require('../services/analyticsService');
const { buildReportHtml, buildReportPdfBuffer } = require('../services/pdfGenerator');
const { badRequest } = require('../utils/httpError');

const ownedChild = requireOwnedChild('childId');

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

async function allowObservations(guardianId, childId, selected) {
  return selected === 'true' && canUseMood(await ConsentRecord.findLatestByChild(guardianId, childId));
}

function parseTzOffset(raw) {
  if (raw === undefined) return 0;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < -840 || parsed > 840) {
    throw badRequest('tzOffsetMinutes must be an integer between -840 and 840');
  }
  return parsed;
}

async function loadChildReportData(guardianId, childId, { dashboard = false, observations = dashboard }) {
  const [sessions, stressSummaries, breakEvents, goals, latestBaseline, playRewards] = await Promise.all([
    Session.findAllByGuardian(guardianId, { childId }),
    observations ? StressSummary.findAllByGuardian(guardianId, { childId }) : [],
    observations ? BreakEvent.findAllByGuardian(guardianId, { childId }) : [],
    ChildGoal.findByChild(guardianId, childId),
    dashboard ? Baseline.findLatestCompleted(guardianId, childId) : null,
    PlayReward.findForChild(guardianId, childId)
  ]);

  const attempts = await Attempt.findByGuardianSessions(
    guardianId,
    sessions.map((s) => s.clientId)
  );

  const consent = dashboard && stressSummaries.some((row) => row.mood)
    ? await ConsentRecord.findLatestByChild(guardianId, childId) : null;
  return {
    sessions,
    attempts,
    stressSummaries: stressSummaries.filter((row) => !dashboard || !row.mood || canUseMood(consent)),
    breakEvents,
    goals,
    playRewards,
    latestBaseline
  };
}

/**
 * Raw sync readout for mobile Dashboard & Reports caching.
 */
router.get('/', requireAuth, async (req, res) => {
  const childId = req.query.childId ? String(req.query.childId) : undefined;
  if (!childId && req.query.report === 'true') throw badRequest('Choose a child for the report.');
  if (childId) {
    const child = await ChildProfile.findByIdForGuardian(childId, req.guardianId);
    if (!child) return res.status(404).json({ message: 'Child profile not found' });
  }

  const reporting = !!childId && req.query.report === 'true';
  const details = !!childId && req.query.insights === 'true';
  const observations = !reporting || await allowObservations(req.guardianId, childId, req.query.insights);
  const [sessions, stressSummaries, breakEvents, playRewards] = await Promise.all([
    Session.findRecentByGuardian(req.guardianId, { childId, limit: childId ? 200 : 100 }),
    !observations ? [] : details ? StressSummary.findAllByGuardian(req.guardianId, { childId })
      : StressSummary.findRecentByGuardian(req.guardianId, { childId }),
    !observations ? [] : details ? BreakEvent.findAllByGuardian(req.guardianId, { childId })
      : BreakEvent.findRecentByGuardian(req.guardianId, { childId }),
    PlayReward.findForChild(req.guardianId, childId)
  ]);

  const attempts = await Attempt.findByGuardianSessions(
    req.guardianId,
    sessions.map((s) => s.clientId)
  );

  const consent = !reporting && details && stressSummaries.some((row) => row.mood)
    ? await ConsentRecord.findLatestByChild(req.guardianId, childId) : null;
  const result = { sessions, attempts, breakEvents, playRewards,
    stressSummaries: stressSummaries.filter((row) => reporting || !row.mood || canUseMood(consent)) };
  if (reporting) result.observationsAllowed = observations;
  if (details || reporting) result.childId = childId;
  if (!reporting && childId && req.query.attention === 'true') {
    result.attentionSummaries = await AttentionSummary.findRecent(req.guardianId, childId);
  }
  return res.json(result);
});

/**
 * Server-computed M-09 Parent Dashboard analytics for a single child (BR-19, CON-6).
 */
router.get('/dashboard/:childId', requireAuth, ownedChild, async (req, res) => {
  const tzOffsetMinutes = parseTzOffset(req.query.tzOffsetMinutes);
  const data = await loadChildReportData(req.guardianId, req.params.childId, { dashboard: true });

  const dashboard = computeDashboardStats({
    child: req.childProfile,
    previousGoals: await ChildGoal.pastGoals(req.guardianId, req.params.childId),
    ...data,
    tzOffsetMinutes
  });

  return res.json(dashboard);
});

/**
 * Period summary report (7d / 14d / 30d / custom) with bilingual Share text (M-10, CON-6).
 */
async function periodReport(req) {
  const tzOffsetMinutes = parseTzOffset(req.query.tzOffsetMinutes);
  const observations = await allowObservations(req.guardianId, req.params.childId, req.query.mood);
  const data = await loadChildReportData(req.guardianId, req.params.childId, { observations });

  return buildPeriodReport({
    child: req.childProfile,
    ...data,
    observations,
    includeAttempts: false,
    period: req.query.period,
    from: req.query.from,
    to: req.query.to,
    lang: req.query.lang,
    tzOffsetMinutes
  });
}

router.get('/summary/:childId', requireAuth, ownedChild, async (req, res) => {
  return res.json(await periodReport(req));
});

/**
 * Downloadable progress report export in PDF, plain text, or JSON format (M-10, CON-6).
 */
router.get('/export/:childId', requireAuth, ownedChild, async (req, res) => {
  const format = String(req.query.format || 'pdf').toLowerCase();
  if (!['pdf', 'html', 'text', 'json'].includes(format)) {
    throw badRequest("format must be 'pdf', 'html', 'text', or 'json'");
  }

  const report = await periodReport(req);
  if (format === 'pdf' && !report.summary.sessionsCount && !report.summary.playSessions) {
    throw badRequest('No practice recorded for these dates. Choose another period.');
  }

  const slug = String(req.childProfile.name || 'child')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'child';
  const disposition = req.query.preview === 'true' ? 'inline' : 'attachment';

  if (format === 'html') {
    const html = buildReportHtml(report);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `${disposition}; filename="progress-report-${slug}.html"`);
    return res.send(html);
  }

  if (format === 'text') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `${disposition}; filename="progress-report-${slug}.txt"`);
    return res.send(report.formattedText);
  }

  if (format === 'json') {
    res.setHeader('Content-Disposition', `${disposition}; filename="progress-report-${slug}.json"`);
    return res.json(report);
  }

  const pdfBuffer = buildReportPdfBuffer(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="progress-report-${slug}.pdf"`);
  res.setHeader('Content-Length', String(pdfBuffer.length));
  return res.send(pdfBuffer);
});

module.exports = router;

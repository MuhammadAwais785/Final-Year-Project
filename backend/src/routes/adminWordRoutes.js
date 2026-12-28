const express = require('express');
const { randomUUID } = require('node:crypto');
const { permit } = require('../middleware/adminAuth');
const store = require('../models/AdminWords');
const { parseWord, indexNames, bundledWords } = require('../services/wordPolicy');

const router = express.Router();
const manage = permit('words.manage');
const validId = value => typeof value === 'string' && /^[a-z0-9_-]{1,80}$/.test(value);

function respond(res, result) {
  if (!result.code) return res.json(result);
  return res.status(result.code === 'sessionExpired' ? 401 : 409).json(result);
}

function invalid(res, errors) {
  return res.status(422).json({ code: 'invalidWord', errors });
}

router.get('/', async (req, res) => {
  let entries;
  let setup;
  try {
    entries = await store.list();
    if (!entries.length) setup = 'seed';
  } catch (error) {
    if (!['42P01', 'PGRST205'].includes(error.code)) throw error;
    setup = 'migration';
  }
  if (setup) {
    const preview = bundledWords().map(({ id, content }) => ({
      id, revision: 0, active: true, published: content, draft: null
    }));
    return res.json({ entries: preview, setup, changes: [] });
  }
  const changes = req.admin.permissions.includes('words.manage') ? await store.history(null, 6) : [];
  return res.json({ entries, changes });
});

router.get('/audio/:id', async (req, res) => {
  const { id } = req.params;
  const clip = /^[a-f0-9]{64}$/.test(id) && await store.audio(id);
  if (!clip) return res.status(404).json({ code: 'invalidAudio' });
  res.json({ url: 'data:audio/wav;base64,' + clip.wav });
});

router.use(manage);
router.get('/history', async (req, res) => {
  const { word, offset = '0' } = req.query;
  if ((word !== undefined && !validId(word)) || !/^\d{1,7}$/.test(offset)) {
    return res.status(400).json({ code: 'invalidRequest' });
  }
  const events = await store.history(word, 26, Number(offset));
  res.json({ events: events.slice(0, 25), more: events.length > 25 });
});

router.use(express.json({ limit: '1mb' }));
router.post('/seed', async (req, res) => {
  respond(res, await store.change(req.adminSession, 'seed', null, 0, bundledWords()));
});

// Preview is read-only. Each confirmed row uses the normal save policy.
router.post('/preview', async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) {
    return res.status(400).json({ code: 'invalidFile' });
  }
  const check = indexNames(await store.list());
  const results = rows.map(row => {
    const { errors, content } = parseWord(row);
    check(content, errors);
    return errors;
  });
  res.json({ results });
});

router.post('/save', async (req, res) => {
  const { id, revision, content } = req.body || {};
  const creating = id === undefined && revision === 0;
  if (!creating && (!validId(id) || !Number.isInteger(revision) || revision < 1)) {
    return res.status(400).json({ code: 'invalidRequest' });
  }
  const parsed = parseWord(content);
  if (Object.keys(parsed.errors).length) return invalid(res, parsed.errors);
  const result = await store.change(req.adminSession, 'save', creating ? randomUUID() : id,
    revision, parsed.content, parsed.clips);
  if (result.code === 'duplicateWord') {
    // Only fetch the index on conflict to highlight the offending language.
    indexNames(await store.list(), id)(parsed.content, parsed.errors);
    if (Object.keys(parsed.errors).length) return invalid(res, parsed.errors);
  }
  respond(res, result);
});

router.post('/:action', async (req, res) => {
  const { action } = req.params;
  const { id, revision } = req.body || {};
  if (!['validate', 'publish', 'deactivate', 'discard'].includes(action) ||
      !validId(id) || !Number.isInteger(revision) || revision < 1) {
    return res.status(400).json({ code: 'invalidRequest' });
  }
  if (action === 'publish' || action === 'validate') {
    const entry = await store.draft(id, revision);
    if (!entry?.draft) return respond(res, { code: 'conflict' });
    const { errors } = parseWord(entry.draft, true);
    if (Object.keys(errors).length) return invalid(res, errors);
    if (action === 'validate') return res.json({ valid: true });
  }
  // Publishing uses the saved revision only, never a replacement browser payload.
  respond(res, await store.change(req.adminSession, action, id, revision));
});

module.exports = router;

process.env.JWT_SECRET = 'test-jwt-secret-for-unit-tests';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const authController = require('../src/controllers/authController');

jest.mock('../src/config/db', () => {
  const state = {
    guardians: [],
    child_profiles: [],
    consent_records: [],
    child_goals: [],
    baselines: [],
    sessions: [],
    attempts: [],
    stress_summaries: [],
    attention_summaries: [],
    break_events: [],
    play_rewards: [],
    nextId: 1,
    disableRpc: false,
    failInsertTableOnce: null
  };

  function makeQuery(tableName) {
    const query = {
      _op: 'select',
      _filters: [],
      _minimums: [],
      _inFilters: [],
      _payload: null,
      _upsertOpts: null,
      _orders: [],
      _limit: null,
      _range: null,
      _single: false,
      _maybeSingle: false,

      select() {
        return query;
      },
      insert(payload) {
        query._op = 'insert';
        query._payload = payload;
        return query;
      },
      update(payload) {
        query._op = 'update';
        query._payload = payload;
        return query;
      },
      delete() {
        query._op = 'delete';
        return query;
      },
      upsert(payload, opts) {
        query._op = 'upsert';
        query._payload = payload;
        query._upsertOpts = opts || {};
        return query;
      },
      eq(col, val) {
        query._filters.push([col, val]);
        return query;
      },
      gte(col, val) {
        query._minimums.push([col, val]);
        return query;
      },
      is(col, val) {
        query._filters.push([col, val]);
        return query;
      },
      in(col, vals) {
        query._inFilters.push([col, new Set(vals)]);
        return query;
      },
      order(col, opts = {}) {
        query._orders.push({ col, ascending: opts.ascending !== false });
        return query;
      },
      limit(n) {
        query._limit = n;
        return query;
      },
      range(from, to) {
        query._range = [from, to];
        return query;
      },
      single() {
        query._single = true;
        return query.execute();
      },
      maybeSingle() {
        query._maybeSingle = true;
        return query.execute();
      },
      then(resolve, reject) {
        return query.execute().then(resolve, reject);
      },

      async execute() {
        const table = state[tableName];
        const matches = (row) =>
          query._filters.every(([c, v]) => (row[c] ?? null) === v) &&
          query._minimums.every(([c, v]) => row[c] >= v) &&
          query._inFilters.every(([c, set]) => set.has(row[c]));

        if (query._op === 'insert') {
          if (state.failInsertTableOnce === tableName) {
            state.failInsertTableOnce = null;
            return { data: null, error: { code: '23514', message: 'Injected insert failure' } };
          }
          const rows = Array.isArray(query._payload) ? query._payload : [query._payload];
          for (const r of rows) {
            if (tableName === 'guardians' && table.some((g) => g.email === r.email)) {
              return { data: null, error: { code: '23505', message: 'Duplicate email' } };
            }
            if (tableName === 'consent_records' && table.some((e) => e.child_id === r.child_id && e.version === r.version)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
            }
          }
          const inserted = rows.map((r) => {
            const now = new Date().toISOString();
            const row = { id: `uuid-${state.nextId++}`, created_at: now, updated_at: now, ...r };
            table.push(row);
            return row;
          });
          return { data: query._single || query._maybeSingle ? inserted[0] : inserted, error: null };
        }

        if (query._op === 'upsert') {
          const rows = Array.isArray(query._payload) ? query._payload : [query._payload];
          const conflictCols = (query._upsertOpts.onConflict || '').split(',').filter(Boolean);
          const inserted = [];
          for (const r of rows) {
            const exists = conflictCols.length > 0 && table.some((existing) =>
              conflictCols.every((c) => existing[c] === r[c])
            );
            if (exists && query._upsertOpts.ignoreDuplicates) continue;
            const now = new Date().toISOString();
            const row = { id: `uuid-${state.nextId++}`, created_at: now, updated_at: now, ...r };
            table.push(row);
            inserted.push(row);
          }
          return { data: inserted, error: null };
        }

        if (query._op === 'update') {
          let updatedRow = null;
          for (let i = 0; i < table.length; i++) {
            if (matches(table[i])) {
              table[i] = { ...table[i], ...query._payload };
              updatedRow = table[i];
              break;
            }
          }
          return { data: query._single || query._maybeSingle ? updatedRow : updatedRow ? [updatedRow] : [], error: null };
        }

        if (query._op === 'delete') {
          const deleted = [];
          for (let i = table.length - 1; i >= 0; i--) {
            if (matches(table[i])) {
              deleted.push(table[i]);
              table.splice(i, 1);
            }
          }
          // Reproduce schema.sql's child -> session -> attempt cascade in the in-memory DB.
          if (tableName === 'child_profiles' && deleted.length) {
            const ids = new Set(deleted.map((r) => r.id));
            const sessions = state.sessions.filter((s) => ids.has(s.child_id));
            state.attempts = state.attempts.filter((a) => !sessions.some((s) =>
              s.guardian_id === a.guardian_id && s.client_id === a.session_client_id));
            for (const table of ['sessions', 'child_goals', 'baselines', 'consent_records', 'stress_summaries', 'attention_summaries', 'break_events', 'play_rewards']) {
              state[table] = state[table].filter((r) => !ids.has(r.child_id));
            }
          }
          return { data: query._maybeSingle ? (deleted[0] || null) : deleted, error: null };
        }

        let rows = table.filter(matches);
        for (const { col, ascending } of [...query._orders].reverse()) {
          rows = [...rows].sort((a, b) => {
            if (a[col] === b[col]) return 0;
            return (a[col] < b[col] ? -1 : 1) * (ascending ? 1 : -1);
          });
        }
        if (query._range) {
          const [from, to] = query._range;
          rows = rows.slice(from, to + 1);
        } else if (typeof query._limit === 'number') {
          rows = rows.slice(0, query._limit);
        }
        if (query._single || query._maybeSingle) {
          return { data: rows[0] || null, error: null };
        }
        return { data: rows, error: null };
      }
    };
    return query;
  }

  return {
    __state: state,
    __reset() {
      state.guardians = [];
      state.child_profiles = [];
      state.consent_records = [];
      state.child_goals = [];
      state.baselines = [];
      state.sessions = [];
      state.attempts = [];
      state.stress_summaries = [];
      state.attention_summaries = [];
      state.break_events = [];
      state.play_rewards = [];
      state.nextId = 1;
      state.disableRpc = false;
      state.failInsertTableOnce = null;
    },
    isMissingRpcError: (error) =>
      Boolean(error && (error.code === 'PGRST202' || error.code === '42883' || /could not find the function/i.test(error.message || ''))),
    getSupabase: () => ({
      from: (tableName) => makeQuery(tableName),
      async rpc(fnName, params) {
        if (state.disableRpc) {
          return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fnName}` } };
        }
        if (fnName === 'bump_guardian_token_version') {
          const g = state.guardians.find((row) => row.id === params.p_guardian_id);
          if (!g) return { data: null, error: null };
          g.token_version = (g.token_version ?? 1) + 1;
          g.updated_at = new Date().toISOString();
          return { data: g.token_version, error: null };
        }
        if (fnName === 'set_guardian_password_atomic') {
          const g = state.guardians.find((row) => row.id === params.p_guardian_id);
          if (!g) return { data: null, error: null };
          g.password_hash = params.p_password_hash;
          g.password_reset_hash = null;
          g.password_reset_expires_at = null;
          g.token_version = (g.token_version ?? 1) + 1;
          g.updated_at = new Date().toISOString();
          return { data: { ...g }, error: null };
        }
        if (fnName === 'record_guardian_pin_failure') {
          const g = state.guardians.find((row) => row.id === params.p_guardian_id);
          if (!g) return { data: null, error: null };
          const nowMs = Date.now();
          const curLockMs = g.pin_locked_until ? Date.parse(g.pin_locked_until) : 0;
          if (Number.isFinite(curLockMs) && curLockMs > nowMs) {
            return { data: { pin_failed_attempts: g.pin_failed_attempts, pin_locked_until: g.pin_locked_until, locked: true }, error: null };
          }
          const prevExpired = g.pin_locked_until && curLockMs <= nowMs;
          const nextAttempts = (prevExpired ? 0 : (g.pin_failed_attempts || 0)) + 1;
          const locked = nextAttempts >= params.p_max_attempts;
          const nextLocked = locked ? new Date(nowMs + params.p_lockout_seconds * 1000).toISOString() : null;
          g.pin_failed_attempts = nextAttempts;
          g.pin_locked_until = nextLocked;
          return { data: { pin_failed_attempts: nextAttempts, pin_locked_until: nextLocked, locked }, error: null };
        }
        if (fnName === 'replace_child_goals' || fnName === 'replace_child_goals_v9') {
          const ownsChild = state.child_profiles.some(
            (c) => c.id === params.p_child_id && c.guardian_id === params.p_guardian_id
          );
          if (!ownsChild) {
            return { data: null, error: { code: '23503', message: 'Child profile not found' } };
          }
          const scheduled = params.p_goals.some((g) => g.plan);
          if (scheduled && fnName !== 'replace_child_goals_v9') throw new Error('Scheduled plan needs v9 RPC');
          if (!scheduled && state.child_goals.some((g) => g.guardian_id === params.p_guardian_id &&
              g.child_id === params.p_child_id && g.plan)) {
            return { data: null, error: { code: 'PT409', message: 'goal_plan_upgrade_required' } };
          }
          state.child_goals = state.child_goals.filter(
            (g) => !(g.guardian_id === params.p_guardian_id && g.child_id === params.p_child_id)
          );
          const nowIso = new Date().toISOString();
          const inserted = (params.p_goals || []).map((g) => {
            const row = { id: `uuid-${state.nextId++}`, created_at: nowIso, updated_at: nowIso,
              guardian_id: params.p_guardian_id, child_id: params.p_child_id, ...g };
            state.child_goals.push(row);
            return row;
          });
          return { data: inserted, error: null };
        }
        return { data: null, error: { code: 'PGRST202', message: `Unknown rpc ${fnName}` } };
      }
    }),
    throwIfSupabaseError: (error) => {
      if (!error) return;
      const err = new Error(error.message || 'Database query failed');
      if (error.code === '23505') err.status = 409;
      else if (['22P02', '23502', '23503', '23514', 'PGRST116'].includes(error.code)) err.status = 400;
      throw err;
    },
    connectDatabase: async () => { }
  };
});

const app = require('../src/server');
const db = require('../src/config/db');
const { authLimiter } = require('../src/routes/authRoutes');

const signup = { name: 'Awais', email: 'awais@example.com', password: 'Password123!', language: 'en' };
const verifySignup = (body) => request(app).post('/api/auth/verify-email').send(body);

async function requestSignup(details) {
  const notify = jest.fn();
  authController.setEmailVerificationNotifier(notify);
  try {
    const res = await request(app).post('/api/auth/register').send(details).expect(202);
    const { email, registrationId } = res.body;
    expect(res.body.verificationRequired).toBe(true);
    expect(registrationId).toEqual(expect.any(String));
    expect(res.body).not.toHaveProperty('token');
    expect(res.body).not.toHaveProperty('guardian');
    expect(res.body).not.toHaveProperty('code');
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({
      email, purpose: 'verification', code: expect.stringMatching(/^\d{6}$/)
    }));
    return { email, registrationId, code: notify.mock.calls[0][0].code };
  } finally {
    authController.setEmailVerificationNotifier(null);
  }
}

describe('Email signup verification', () => {
  beforeEach(() => {
    db.__reset();
    authLimiter.reset();
  });

  test('creates one guardian only after a correct code and then permits sign-in', async () => {
    const pending = await requestSignup({ ...signup, email: ' AWAIS@example.com ' });
    expect(pending.email).toBe(signup.email);
    await request(app).post('/api/auth/login').send(signup).expect(401);
    await verifySignup({ ...pending, code: '000000' }).expect(400);
    expect(db.__state.guardians).toHaveLength(0);
    await verifySignup(pending).expect(200, { verified: true });
    await verifySignup(pending).expect(400);
    expect(db.__state.guardians).toHaveLength(1);
    expect(db.__state.guardians[0].password_hash).not.toBe(signup.password);
    const login = await request(app).post('/api/auth/login').send(signup).expect(200);
    expect(login.body.token).toEqual(expect.any(String));
  });

  test('resend replaces the code and binds the new request to the latest signup', async () => {
    const first = await requestSignup(signup);
    const next = await requestSignup({ ...signup, name: 'Updated' });
    expect(next.code).not.toBe(first.code);
    await verifySignup({ ...first, code: next.code }).expect(400);
    await verifySignup({ ...next, code: first.code }).expect(400);
    expect(db.__state.guardians).toHaveLength(0);
    await verifySignup(next).expect(200);
    expect(db.__state.guardians[0].name).toBe('Updated');
  });

  test('rejects a code after 15 minutes', async () => {
    const pending = await requestSignup(signup);
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 15 * 60 * 1000);
    try {
      await verifySignup(pending).expect(400);
      expect(db.__state.guardians).toHaveLength(0);
    } finally {
      clock.mockRestore();
    }
  });

  test('blocks verification for five minutes after five wrong codes', async () => {
    const pending = await requestSignup(signup);
    for (let i = 1; i <= 5; i++) {
      await verifySignup({ ...pending, code: '000000' }).expect(i === 5 ? 429 : 400);
    }
    await verifySignup(pending).expect(429);
    expect(db.__state.guardians).toHaveLength(0);
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * 60 * 1000);
    try {
      await verifySignup(pending).expect(200);
    } finally {
      clock.mockRestore();
    }
  });

  test('a failed resend does not create a guardian or invalidate the original code', async () => {
    const pending = await requestSignup(signup);
    authController.setEmailVerificationNotifier(async () => { throw new Error('Delivery failed'); });
    try {
      await request(app).post('/api/auth/register').send(signup).expect(500);
    } finally {
      authController.setEmailVerificationNotifier(null);
    }
    expect(db.__state.guardians).toHaveLength(0);
    await verifySignup(pending).expect(200);
  });

  test('allows a retry after a failed insert and never overwrites an existing guardian', async () => {
    const pending = await requestSignup(signup);
    db.__state.failInsertTableOnce = 'guardians';
    await verifySignup(pending).expect(400);
    expect(db.__state.guardians).toHaveLength(0);
    db.__state.guardians.push({ email: signup.email, name: 'Existing' });
    await verifySignup(pending).expect(409);
    expect(db.__state.guardians).toEqual([{ email: signup.email, name: 'Existing' }]);
  });

  test('finishes a legacy pending row only after a fresh code', async () => {
    const legacy = { id: 'old', email: signup.email, name: 'Old name', password_reset_hash: 'verify:old' };
    db.__state.guardians.push(legacy);
    const pending = await requestSignup(signup);
    expect(db.__state.guardians[0]).toBe(legacy);
    await verifySignup(pending).expect(200);
    expect(db.__state.guardians).toHaveLength(1);
    expect(db.__state.guardians[0]).toMatchObject({ id: 'old', name: 'Awais', password_reset_hash: null });
  });
});

describe('Silent Screen Syndrome Backend API', () => {
  let token;
  let guardianId;
  let childId;

  beforeEach(async () => {
    db.__reset();
    authLimiter.reset();
    const pending = await requestSignup(signup);
    await verifySignup(pending).expect(200);
    const res = await request(app).post('/api/auth/login').send(signup).expect(200);
    token = res.body.token;
    guardianId = res.body.guardian.id;

    const childRes = await request(app)
      .post('/api/profiles')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Ali', age: 5, language: 'en' });
    childId = childRes.body._id;
  });

  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  describe('Auth endpoints (/api/auth)', () => {
    test('rejects invalid email, short password, and invalid language on register', async () => {
      const badEmail = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Awais', email: 'not-an-email', password: 'Password123!' });
      expect(badEmail.status).toBe(400);

      const shortPass = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Awais', email: 'new@example.com', password: '123' });
      expect(shortPass.status).toBe(400);

      const badLang = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Awais', email: 'new@example.com', password: 'Password123!', language: 'fr' });
      expect(badLang.status).toBe(400);
    });

    test('returns 409 for duplicate email and 401 for wrong password', async () => {
      const dup = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Awais 2', email: 'AWAIS@example.com', password: 'Password123!' });
      expect(dup.status).toBe(409);

      const badLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'awais@example.com', password: 'WrongPassword!' });
      expect(badLogin.status).toBe(401);
      expect(badLogin.body.code).toBe('INVALID_CREDENTIALS');
    });

    test('GET /api/auth/me returns public guardian profile without password hash', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.guardian).toEqual({
        id: guardianId,
        name: 'Awais',
        email: 'awais@example.com',
        language: 'en',
        hasPin: false
      });
      expect(res.body.guardian).not.toHaveProperty('password_hash');
      expect(res.body.guardian).not.toHaveProperty('pin_hash');

      const unauth = await request(app).get('/api/auth/me');
      expect(unauth.status).toBe(401);
    });

    test('rejects queued offline PINs but keeps already synced PINs usable', async () => {
      const auth = { Authorization: `Bearer ${token}` };
      const salt = 'mobile123-test';
      const hash = require('crypto').pbkdf2Sync('0369', salt, 500, 32, 'sha256').toString('hex');
      const record = { guardianId, salt, hash, c: 500 };
      const verify = (pin) => request(app).post('/api/auth/pin/verify').set(auth).send({ pin });
      await request(app).put('/api/auth/pin/sync').set(auth).send(record).expect(404);
      await request(app).put('/api/auth/pin').set(auth).send(record).expect(400);
      expect(db.__state.guardians[0].pin_hash).toBeFalsy();
      const oldHash = await require('bcryptjs').hash(hash, 4);
      db.__state.guardians[0].pin_hash = `mobile-v1:500:${salt}:${oldHash}`;
      await verify('9999').expect(401);
      const verified = await verify('0369').expect(200);
      expect(verified.body.valid).toBe(true);
      const reset = await request(app).put('/api/auth/pin').set(auth)
        .send({ pin: '9876', currentPin: '0369' }).expect(200);
      expect(reset.body.guardian.pinVersion).not.toBe(verified.body.pinVersion);
      await verify('0369').expect(401);
      await verify('9876').expect(200);
    }, 25000);

    test('two concurrent first PIN setups cannot overwrite each other', async () => {
      const save = (pin) => request(app).put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`).send({ pin });
      const responses = await Promise.all([save('1111'), save('2222')]);
      expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
      expect(responses.some((r) => r.status === 409 || r.status === 401)).toBe(true);
    });

    test('sets, verifies, and resets parent PIN requiring password/currentPin once set (BR-34)', async () => {
      const notSet = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '1234' });
      expect(notSet.status).toBe(404);

      const badFormat = await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '12ab' });
      expect(badFormat.status).toBe(400);

      const initialSet = await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '2468' });
      expect(initialSet.status).toBe(200);
      expect(initialSet.body.guardian.hasPin).toBe(true);
      expect(db.__state.guardians[0].pin_hash).not.toBe('2468');

      const verifyWrong = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '1111' });
      expect(verifyWrong.status).toBe(401);
      expect(verifyWrong.body).toMatchObject({ code: 'INVALID_CREDENTIALS', valid: false, attemptsLeft: 4 });

      const verifyOk = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '2468' });
      expect(verifyOk.status).toBe(200);
      expect(verifyOk.body.valid).toBe(true);

      // Overwriting an existing PIN without password or currentPin must fail
      const overwriteBlocked = await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '9999' });
      expect(overwriteBlocked.status).toBe(401);
      expect(overwriteBlocked.body.code).toBe('INVALID_CREDENTIALS');

      // Resetting with guardian password succeeds
      const resetOk = await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '9999', password: 'Password123!' });
      expect(resetOk.status).toBe(200);

      const verifyNew = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '9999' });
      expect(verifyNew.status).toBe(200);
    });
  });

  describe('ChildProfile BR-1 age validation and CRUD', () => {
    test('rejects age below 3 or above 7', async () => {
      const tooYoung = await request(app)
        .post('/api/profiles')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Baby', age: 2, language: 'en' });
      expect(tooYoung.status).toBe(400);

      const tooOld = await request(app)
        .post('/api/profiles')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Teen', age: 8, language: 'en' });
      expect(tooOld.status).toBe(400);
    });

    test('accepts boundary ages 3 and 7 and supports update & delete', async () => {
      const created = await request(app)
        .post('/api/profiles')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Sara', age: 3, language: 'ur' });
      expect(created.status).toBe(201);
      expect(created.body._id).toBeTruthy();

      const updated = await request(app)
        .patch(`/api/profiles/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ age: 7 });
      expect(updated.status).toBe(200);
      expect(updated.body.age).toBe(7);

      const badUpdate = await request(app)
        .put(`/api/profiles/${created.body._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Sara', age: 12, language: 'ur' });
      expect(badUpdate.status).toBe(400);

      const auth = { Authorization: `Bearer ${token}` };
      await request(app).put('/api/auth/pin').set(auth).send({ pin: '1284' }).expect(200);
      const path = `/api/profiles/${created.body._id}`;
      await request(app).delete(path).set(auth).expect(400);
      await request(app).delete(path + '/confirmed').set(auth).send({ pin: '0000' }).expect(401);
      await request(app).delete(path + '/confirmed').set(auth)
        .send({ pin: '1284', expectedUpdatedAt: '2020-01-01T00:00:00.000Z' }).expect(409);
      const deleted = await request(app).delete(path + '/confirmed').set(auth)
        .send({ pin: '1284', expectedUpdatedAt: updated.body.updatedAt });
      expect(deleted.status).toBe(200);
      expect(deleted.body.deleted).toBe(true);
    });

    test('limits each parent to five profiles without replacing a sibling', async () => {
      const auth = { Authorization: `Bearer ${token}` };
      for (let n = 2; n <= 5; n++) {
        await request(app).post('/api/profiles').set(auth).send({ name: 'Child ' + n, age: 4, language: 'ur' }).expect(201);
      }
      await request(app).post('/api/profiles').set(auth).send({ name: 'Extra', age: 6, language: 'en' }).expect(409);
      const list = await request(app).get('/api/profiles').set(auth).expect(200);
      expect(list.body).toHaveLength(5);
      expect(list.body).toContainEqual(expect.objectContaining({ _id: childId }));
    });

    test('prevents another guardian from modifying or deleting a child profile', async () => {
      const otherToken = jwt.sign({ id: 'other-guardian' }, process.env.JWT_SECRET);
      const res = await request(app)
        .delete(`/api/profiles/${childId}`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/sync (phone record shape + BR-20 privacy)', () => {
    const validSession = (overrides = {}) => ({
      clientId: 'sess-1',
      childId,
      activity: 'object_naming',
      startedAt: 1700000000000,
      endedAt: 1700000120000,
      stars: 6,
      practiced: 3,
      correct: 3,
      partial: false,
      ...overrides
    });

    const validAttempt = (overrides = {}) => ({
      sessionClientId: 'sess-1',
      promptId: 'apple',
      status: 'recognized',
      score: 88,
      hintLevel: 0,
      at: 1700000030000,
      ...overrides
    });

    test('syncs sessions and attempts idempotently without duplicating same clientId', async () => {
      const payload = { sessions: [validSession()], attempts: [validAttempt()] };

      const first = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send(payload);
      expect(first.status).toBe(200);
      expect(first.body).toEqual({ synced: 1, syncedAttempts: 1, syncedStressSummaries: 0 });

      const retry = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send(payload);
      expect(retry.status).toBe(200);
      expect(retry.body).toEqual({ synced: 0, syncedAttempts: 0, syncedStressSummaries: 0 });

      const reports = await request(app)
        .get(`/api/reports?childId=${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(reports.status).toBe(200);
      expect(reports.body.sessions).toHaveLength(1);
      expect(reports.body.attempts).toHaveLength(1);
      expect(reports.body.sessions[0].activity).toBe('object_naming');
    });

    test('rejects audio, transcript, heard, or extra fields per BR-20 and saves nothing', async () => {
      const withAudio = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ sessions: [validSession({ audio: 'base64...' })], attempts: [] });
      expect(withAudio.status).toBe(400);

      const withTranscript = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sessions: [validSession()],
          attempts: [validAttempt({ transcript: 'apple' })]
        });
      expect(withTranscript.status).toBe(400);

      const withHeard = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sessions: [validSession()],
          attempts: [validAttempt({ heard: 'apple' })]
        });
      expect(withHeard.status).toBe(400);

      expect(db.__state.sessions).toHaveLength(0);
      expect(db.__state.attempts).toHaveLength(0);
    });

    test('rejects sessions referencing a child that belongs to another guardian', async () => {
      const otherToken = jwt.sign({ id: `other-${guardianId}` }, process.env.JWT_SECRET);
      const res = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ sessions: [validSession()], attempts: [] });
      expect(res.status).toBe(400);
    });
  });

  describe('Priority 2: Consent, Goals, and Baselines (/api/profiles/:id/...)', () => {
    test('withdrawing camera sharing for a new child never grants microphone consent', async () => {
      const res = await request(app)
        .delete(`/api/profiles/${childId}/consent/derived-data?withdrawConsent=true`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.consent).toMatchObject({
        audioLocalAllowed: false, cameraAllowed: false, derivedSyncAllowed: false
      });
    });

    test('saves versioned consent records idempotently and enforces ownership', async () => {
      const v1 = await request(app)
        .post(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          childId,
          audioLocalAllowed: true,
          cameraAllowed: false,
          derivedSyncAllowed: true,
          version: 1,
          updatedAt: '2026-11-28T10:00:00.000Z'
        });
      expect(v1.status).toBe(201);
      expect(v1.body.consent.version).toBe(1);

      // Idempotent retry of version 1 does not create duplicate
      const retryV1 = await request(app)
        .post(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          childId,
          audioLocalAllowed: true,
          cameraAllowed: false,
          derivedSyncAllowed: true,
          version: 1,
          updatedAt: '2026-11-28T10:00:00.000Z'
        });
      expect(retryV1.status).toBe(201);

      const v2 = await request(app)
        .post(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`)
        .send({ audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });
      expect(v2.status).toBe(201);
      expect(v2.body.consent.version).toBe(2);

      const getRes = await request(app)
        .get(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.consent.version).toBe(2);
      expect(getRes.body.history).toHaveLength(2);

      const otherToken = jwt.sign({ id: 'other-guardian' }, process.env.JWT_SECRET);
      const denied = await request(app)
        .get(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(denied.status).toBe(404);
    });

    test('replaces child goals and enforces BR-7 max 5 and range rules', async () => {
      const tooMany = [
        { id: '1', type: 'weekly_words', target: 10 },
        { id: '2', type: 'daily_minutes', target: 10 },
        { id: '3', type: 'skill', skill: 'naming_objects' },
        { id: '4', type: 'skill', skill: 'naming_animals' },
        { id: '5', type: 'skill', skill: 'naming_food' },
        { id: '6', type: 'skill', skill: 'colours' }
      ];
      const rejected = await request(app)
        .put(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`)
        .send({ goals: tooMany });
      expect(rejected.status).toBe(400);

      const validGoals = [
        { id: 'g1', type: 'weekly_words', target: 15 },
        { id: 'g2', type: 'daily_minutes', target: 10 },
        { id: 'g3', type: 'skill', skill: 'naming_food' }
      ];
      const saved = await request(app)
        .put(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`)
        .send({ goals: validGoals });
      expect(saved.status).toBe(200);
      expect(saved.body.goals).toEqual(validGoals);

      const fetched = await request(app)
        .get(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body.goals).toEqual(validGoals);
    });

    test('v9 retains the last valid plan on invalid, legacy and unsupported replacements', async () => {
      const auth = { Authorization: `Bearer ${token}` };
      const path = `/api/profiles/${childId}/goals`;
      const save = (goals) => request(app).put(path).set(auth).send({ goals });
      const plan = { start: Date.now(), offset: 300, frequency: 3, weeks: 4, reviewed: 'screening-1' };
      const words = { id: 'w', type: 'weekly_words', target: 26, plan };
      const daily = { id: 'd', type: 'daily_minutes', target: 5, plan };
      const topic = { id: 's', type: 'skill', skill: 'sounds', target: 2, plan: { ...plan, title: 'آوازیں' } };
      const goals = [words, daily, topic];
      await save(goals).expect(200, { goals });
      await save([words, daily]).expect(400);
      await save([words, daily, { ...topic, id: 'd' }]).expect(400);
      await save([{ ...words, target: 27 }, daily, topic]).expect(400);
      await save([words, daily, { ...topic, target: 6 }]).expect(400);
      for (const invalid of [{ frequency: 0 }, { weeks: 13 }, { offset: 900 }, { title: ' ' }, { audio: 'extra' }]) {
        await save([words, daily, { ...topic, plan: { ...plan, ...invalid } }]).expect(400);
      }
      await save([{ id: 'old', type: 'daily_minutes', target: 10 }]).expect(409);
      await request(app).get(path).set(auth).expect(200, { goals });
      db.__state.disableRpc = true;
      await save([{ ...words, target: 15 }, daily, topic]).expect(503);
      await request(app).get(path).set(auth).expect(200, { goals });
    });

    test('speech screening keeps measurements, scores only clear answers and rejects extra fields', async () => {
      const taskIds = require('../src/models/speechTasks.json');
      const responses = taskIds.map((taskId, index) => {
        if (index === 0) return { taskId, result: 'said', attempts: 2, clarity: 85, responseMs: 420 };
        if (index === 1) return { taskId, result: 'incorrect', attempts: 3, clarity: 0, responseMs: 1240 };
        return { taskId, result: index % 2 ? 'skipped' : 'inconclusive', attempts: 3 };
      });
      const base = {
        baselineId: 'spoken-1', childId, checklistVersion: 'speech-v2-ur', speechSchema: 2, taskIds, responses,
        attempts: 1, status: 'complete', baselineScore: 50, startedAt: '2026-12-01T10:00:00.000Z',
        completedAt: '2026-12-01T10:08:00.000Z'
      };
      const post = (body) => request(app).post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`).send(body);
      const draft = await post({ ...base, responses: responses.slice(0, 1), status: 'incomplete', baselineScore: null, completedAt: null });
      expect(draft.status).toBe(201);
      expect(draft.body.baseline.responses[0]).toEqual(responses[0]);
      for (const change of [{ heard: 'private' }, { audio: 'private' }, { responseMs: 6001 }, { clarity: -1 }]) {
        expect((await post({ ...base, responses: [{ ...responses[0], ...change }, ...responses.slice(1)] })).status).toBe(400);
      }
      expect((await post({ ...base, baselineScore: 5 })).status).toBe(400);
      expect((await post({ ...base, responses: responses.slice(1) })).status).toBe(400);
      expect((await post({ ...base, taskIds: [...taskIds].reverse() })).status).toBe(400);
      const saved = await post(base);
      expect(saved.status).toBe(201);
      expect(saved.body.baseline.responses).toEqual(responses);
      const loaded = await request(app).get(`/api/profiles/${childId}/baselines`).set('Authorization', `Bearer ${token}`);
      expect(loaded.body.latestCompleted).toMatchObject({ baselineScore: 50, responses });
      const savedGoals = await request(app).put(`/api/profiles/${childId}/goals`).set('Authorization', `Bearer ${token}`)
        .send({ goals: [{ id: 'speech', type: 'skill', skill: 'sounds' }] });
      expect(savedGoals.body.goals).toContainEqual(expect.objectContaining({ skill: 'sounds' }));
    });

    test('the first sound level agrees across games and reports, independent of report language', async () => {
      const taskIds = require('../src/models/speechTasks.json');
      const answers = taskIds.map((taskId, i) => {
        if (i < 5) return { taskId, result: 'skipped', attempts: 1 };
        if (i < 8) return { taskId, result: 'incorrect', attempts: 3, clarity: 0 };
        return { taskId, result: 'said', attempts: 1, clarity: 90 };
      });
      const auth = `Bearer ${token}`;
      const result = await request(app).post(`/api/profiles/${childId}/baselines`).set('Authorization', auth).send({
        baselineId: 'starting-level', childId, checklistVersion: 'speech-v2-en', speechSchema: 2, taskIds, responses: answers,
        attempts: 1, status: 'complete', baselineScore: 80, startedAt: '2026-12-01T10:00:00.000Z',
        completedAt: '2026-12-01T10:08:00.000Z'
      });
      expect(result.status).toBe(201);
      for (const path of ['games/levels', 'games/progress', 'reports/dashboard']) {
        const response = await request(app).get(`/api/${path}/${childId}`).set('Authorization', auth);
        expect(response.body.levels.sound_imitation).toMatchObject({ level: 1, unlocked: [1] });
        expect(response.body.levels.object_naming.level).toBe(1);
      }
      const summary = await request(app).get(`/api/reports/summary/${childId}?lang=ur`).set('Authorization', auth);
      expect(summary.body.activityBreakdown.find((a) => a.activity === 'sound_imitation').currentLevel).toBe(1);
    });

    test('saves baseline screening, enforces 30-day rule (BR-6), and blocks extra fields (BR-20)', async () => {
      const base = {
        baselineId: 'b-1',
        childId,
        checklistVersion: 'v1',
        taskIds: ['apple', 'ball'],
        responses: [{ taskId: 'apple', result: 'said', attempts: 1 }],
        attempts: 1,
        baselineScore: null,
        status: 'incomplete',
        startedAt: '2026-10-01T10:00:00.000Z',
        completedAt: null
      };

      const inProg = await request(app)
        .post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`)
        .send(base);
      expect(inProg.status).toBe(201);

      const completed = {
        ...base,
        responses: [
          { taskId: 'apple', result: 'said', attempts: 1 },
          { taskId: 'ball', result: 'inconclusive', attempts: 3 }
        ],
        baselineScore: 50,
        status: 'complete',
        completedAt: '2026-10-01T10:15:00.000Z'
      };
      const doneRes = await request(app)
        .post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`)
        .send(completed);
      expect(doneRes.status).toBe(201);
      expect(doneRes.body.baseline.baselineScore).toBe(50);

      // Re-syncing the same baselineId is idempotent
      const retryDone = await request(app)
        .post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`)
        .send(completed);
      expect(retryDone.status).toBe(201);

      // A new baseline within 30 days is rejected (BR-6)
      const tooSoon = await request(app)
        .post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          ...completed,
          baselineId: 'b-2',
          startedAt: '2026-10-15T10:00:00.000Z',
          completedAt: '2026-10-15T10:15:00.000Z'
        });
      expect(tooSoon.status).toBe(409);

      // After 30 days it succeeds
      const after30Days = await request(app)
        .post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          ...completed,
          baselineId: 'b-3',
          startedAt: '2026-11-05T10:00:00.000Z',
          completedAt: '2026-11-05T10:15:00.000Z'
        });
      expect(after30Days.status).toBe(201);

      // Extra/privacy fields rejected (BR-20)
      const withAudio = await request(app)
        .post(`/api/profiles/${childId}/baselines`)
        .set('Authorization', `Bearer ${token}`)
        .send({ ...completed, baselineId: 'b-4', audio: 'raw' });
      expect(withAudio.status).toBe(400);
    });
  });

  describe('Priority 3: Account Management & Security Hardening', () => {
    test('sets defensive security headers, hides x-powered-by, and returns JSON 404/400', async () => {
      const health = await request(app).get('/api/health');
      expect(health.headers['x-powered-by']).toBeUndefined();
      expect(health.headers['x-content-type-options']).toBe('nosniff');
      expect(health.headers['x-frame-options']).toBe('DENY');

      const notFound = await request(app).get('/api/does-not-exist');
      expect(notFound.status).toBe(404);
      expect(notFound.body).toEqual({ message: 'Not found' });

      const badJson = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{bad-json');
      expect(badJson.status).toBe(400);
      expect(badJson.body.message).toBe('Invalid JSON request body');
    });

    test('PATCH /api/auth/me updates name/language and blocks email/hash tampering', async () => {
      const blocked = await request(app)
        .patch('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ email: 'hacked@example.com' });
      expect(blocked.status).toBe(400);

      const updated = await request(app)
        .patch('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Awais Khan', language: 'ur' });
      expect(updated.status).toBe(200);
      expect(updated.body.guardian.name).toBe('Awais Khan');
      expect(updated.body.guardian.language).toBe('ur');
    });

    test('POST /api/auth/change-password verifies current password and updates login credentials', async () => {
      const wrong = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword: 'WrongPassword!', newPassword: 'NewPassword123!' });
      expect(wrong.status).toBe(401);
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');

      const ok = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' });
      expect(ok.status).toBe(200);

      const oldLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'awais@example.com', password: 'Password123!' });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'awais@example.com', password: 'NewPassword123!' });
      expect(newLogin.status).toBe(200);
    });

    test('DELETE /api/auth/me requires password confirmation and removes the account', async () => {
      const wrongPass = await request(app)
        .delete('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ password: 'WrongPassword!' });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.code).toBe('INVALID_CREDENTIALS');

      const deleted = await request(app)
        .delete('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ password: 'Password123!' });
      expect(deleted.status).toBe(200);
      expect(deleted.body.deleted).toBe(true);

      const afterDelete = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(afterDelete.status).toBe(401);
    });
  });

  describe('Games Backend (/api/games)', () => {
    test('focused sound practice keeps its rewards and cannot advance or reset the level', () => {
      const { computeChildProgress } = require('../src/models/GameProgress');
      const { focusSessionId } = require('../src/shared/soundSessions');
      const sound = { activity: 'sound_imitation', practiced: 3, correct: 3, stars: 6, level: 1 };
      const focused = { ...sound, clientId: focusSessionId('round') };
      const before = computeChildProgress([focused, sound, sound]);
      expect(before.levels.sound_imitation.level).toBe(1);
      expect(before.totalStars).toBe(18);
      const after = computeChildProgress([focused, { ...sound, level: 2 }]);
      expect(after.levels.sound_imitation.level).toBe(1);
    });

    test('the games and dashboard APIs unlock together only after both modes are mastered', async () => {
      const { practiceIds } = require('../src/shared/practiceCatalog');
      const auth = 'Bearer ' + token;
      const activity = 'sound_imitation';
      const ids = practiceIds(activity, 1, 5);
      const now = Date.now();
      for (const [i, targets] of [ids.slice(0, 6), ids.slice(0, 6), ids.slice(6), ids.slice(6)].entries()) {
        const clientId = 'mastery-' + i;
        const startedAt = now - (4 - i) * 60000;
        const session = { clientId, childId, activity, contentBand: 5, level: 1, startedAt,
          endedAt: startedAt + 30000, practiced: 6, correct: 6, stars: 12, partial: false };
        const attempts = targets.map((promptId, k) => ({ sessionClientId: clientId, promptId,
          score: 95, at: startedAt + k * 1000, hintLevel: 0, status: 'recognized' }));
        await request(app).post('/api/sync').set('Authorization', auth)
          .send({ sessions: [session], attempts, stressSummaries: [] }).expect(200);
        const levels = await request(app).get('/api/games/levels/' + childId).set('Authorization', auth);
        expect(levels.body.levels.sound_imitation.level).toBe(i === 3 ? 2 : 1);
      }
      for (const path of ['games/progress', 'reports/dashboard']) {
        const response = await request(app).get('/api/' + path + '/' + childId).set('Authorization', auth);
        expect(response.body.levels.sound_imitation).toMatchObject({
          level: 2, unlocked: [1, 2], changes: [{ from: 1, to: 2, reason: 'unlocked' }]
        });
      }
      const restored = await request(app).get('/api/games/sessions/' + childId + '?includeAttempts=true')
        .set('Authorization', auth);
      expect(restored.body.sessions[0].contentBand).toBe(5);
      expect(restored.body.attempts).toHaveLength(24);
    });

    test('serves game activities and bilingual content filtered by activity and level', async () => {
      const acts = await request(app)
        .get('/api/games/activities')
        .set('Authorization', `Bearer ${token}`);
      expect(acts.status).toBe(200);
      expect(acts.body.activities).toHaveLength(3);
      expect(acts.body.activities.find((a) => a.id === 'object_naming').itemCount).toBe(57);
      expect(acts.body.activities.find((a) => a.id === 'sound_imitation')).toMatchObject({
        available: true,
        itemCount: 36
      });

      const pictures = await request(app)
        .get('/api/games/content?activity=object_naming&level=3')
        .set('Authorization', `Bearer ${token}`);
      expect(pictures.status).toBe(200);
      expect(pictures.body.version).toBe('v4');
      const items = pictures.body.activities.object_naming.items;
      expect(items).toHaveLength(19);
      expect(items.every((item) => item.level === 3)).toBe(true);
      expect(items.filter((item) => item.minAge === 3)).toHaveLength(16);
      expect(items.find((item) => item.id === 'butterfly')).toMatchObject({
        skill: 'naming_animals', en: { accepted: ['butterfly'] }, ur: { accepted: ['تتلی'] }
      });

      const soundL2 = await request(app)
        .get('/api/games/content?activity=sound_imitation&level=2')
        .set('Authorization', `Bearer ${token}`);
      expect(soundL2.status).toBe(200);
      const sounds = soundL2.body.activities.sound_imitation.items;
      expect(sounds).toHaveLength(12);
      expect(sounds.filter((item) => item.mode === 'nature')).toHaveLength(6);
      expect(sounds.find((item) => item.id === 'nature_cat_2').en.accepted).toContain('meow meow');

      const content = await request(app)
        .get('/api/games/content?activity=colour_matching&level=1')
        .set('Authorization', `Bearer ${token}`);
      expect(content.status).toBe(200);
      expect(content.body.activities.colour_matching.items).toHaveLength(10);
      expect(content.body.activities.colour_matching.items[0].ur.accepted.length).toBeGreaterThan(0);

      const shades = await request(app)
        .get('/api/games/content?activity=colour_matching&level=3')
        .set('Authorization', `Bearer ${token}`);
      expect(shades.status).toBe(200);
      const palette = shades.body.activities.colour_matching.items;
      expect(palette).toHaveLength(20);
      expect(palette.filter((item) => item.minAge === 3)).toHaveLength(16);
      expect(palette.find((item) => item.id === 'light_blue')).toMatchObject({
        level: 3, en: { accepted: expect.arrayContaining(['light blue']) },
        ur: { accepted: expect.arrayContaining(['ہلکا نیلا']) }
      });
      expect(palette.find((item) => item.id === 'red').level).toBe(1);

      const badActivity = await request(app)
        .get('/api/games/content?activity=unknown')
        .set('Authorization', `Bearer ${token}`);
      expect(badActivity.status).toBe(400);
    });

    test('attention totals need a current, separate opt-in and cannot upload frame data', async () => {
      const auth = 'Bearer ' + token;
      const row = { clientId: 'attention-1', childId, monitoredMs: 12000, reliableMs: 10500,
        turns: 2, waves: 1, pauses: 0, consentVersion: 1, at: Date.now() };
      const send = (item) => request(app).post('/api/sync').set('Authorization', auth)
        .send({ sessions: [], attempts: [], attentionSummaries: [item] });
      const consent = (version, attentionMode) => request(app).post('/api/profiles/' + childId + '/consent')
        .set('Authorization', auth).send({ version, audioLocalAllowed: true, cameraAllowed: true,
          derivedSyncAllowed: true, attentionMode });
      await consent(1, 'local').expect(201);
      await send(row).expect(403);
      await consent(2, 'sync').expect(201);
      await send(row).expect(403);
      const allowed = { ...row, consentVersion: 2 };
      await send({ ...allowed, childId: 'another-child' }).expect(400);
      await send({ ...allowed, frame: 'private' }).expect(400);
      await send({ ...allowed, reliableMs: 13000 }).expect(400);
      expect((await send(allowed)).body.syncedAttentionSummaries).toBe(1);
      expect((await send(allowed)).body.syncedAttentionSummaries).toBe(0);
      const report = () => request(app).get('/api/reports').query({ childId, attention: 'true' })
        .set('Authorization', auth);
      expect((await report()).body.attentionSummaries).toEqual([allowed]);
      await consent(3, 'off').expect(201);
      await send(allowed).expect(403);
      expect((await report()).body.attentionSummaries).toEqual([]);
      await request(app).delete('/api/profiles/' + childId + '/consent/derived-data')
        .set('Authorization', auth).expect(200);
      expect(db.__state.attention_summaries).toHaveLength(0);
    });

    test('difficulty sync restores response times and distinguishes manual practice from unlocking', async () => {
      const auth = 'Bearer ' + token;
      const now = Date.now();
      const session = { childId, clientId: 'timed-speech', activity: 'sound_imitation', level: 1, contentBand: 5,
        startedAt: now - 60000, endedAt: now, stars: 12, practiced: 6, correct: 6, partial: false, manualLevel: true };
      const answers = ['aa', 'ee', 'oo', 'ma', 'ba', 'pa'].map((promptId, index) => ({
        sessionClientId: session.clientId, promptId, status: 'recognized', score: 100, hintLevel: 0,
        responseMs: index === 0 ? 0 : 4200, at: now - 6000 + index * 1000
      }));
      const upload = (round, attempts) => request(app).post('/api/sync').set('Authorization', auth)
        .send({ sessions: [round], attempts });
      await upload({ ...session, manualLevel: 'false' }, answers).expect(400);
      for (const responseMs of [-1, 10001, '15', 1.2]) {
        await upload(session, [{ ...answers[0], responseMs }]).expect(400);
      }
      await upload(session, [{ ...answers[0], status: 'no_response', score: null }]).expect(400);
      await upload(session, [{ ...answers[0], heard: 'private' }]).expect(400);
      expect((await upload(session, answers)).body).toMatchObject({ synced: 1, syncedAttempts: 6 });
      expect((await upload(session, answers)).body).toMatchObject({ synced: 0, syncedAttempts: 0 });
      const restored = await request(app).get('/api/games/sessions/' + childId)
        .query({ includeAttempts: 'true' }).set('Authorization', auth).expect(200);
      expect(restored.body.sessions[0]).toMatchObject({ manualLevel: true });
      expect(restored.body.attempts.map((a) => a.responseMs)).toEqual([0, 4200, 4200, 4200, 4200, 4200]);
      const result = await request(app).get('/api/games/levels/' + childId).set('Authorization', auth).expect(200);
      expect(result.body.levels.sound_imitation).toMatchObject({
        level: 1, mastered: 0, streak: 0, recent: { timed: 6, responseMs: 3500, pace: 'gentle' }
      });
    });

    test('sync validates pauses and both report views count active minutes on replay', async () => {
      const auth = 'Bearer ' + token;
      const end = Date.now() - 1000;
      const session = { childId, clientId: 'active-round', activity: 'object_naming', startedAt: end - 180000,
        endedAt: end, stars: 2, practiced: 1, correct: 1, partial: false };
      const send = (pausedMs) => request(app).post('/api/sync').set('Authorization', auth)
        .send({ sessions: [{ ...session, pausedMs }], attempts: [] });
      for (const invalid of [-1, 0.5, 180001, '60000']) await send(invalid).expect(400);
      expect((await send(60000)).body.synced).toBe(1);
      expect((await send(60000)).body.synced).toBe(0);
      const report = (path) => request(app).get('/api/reports/' + path + childId)
        .set('Authorization', auth).expect(200);
      const dashboard = await report('dashboard/');
      expect(dashboard.body.recentSessions[0]).toMatchObject({ pausedMs: 60000 });
      expect(dashboard.body.weekly).toMatchObject({ minutes: 2, sessionsCount: 1, stars: 2 });
      expect((await report('summary/')).body.summary).toMatchObject({ minutes: 2, sessionsCount: 1 });
    });

    test('mixed permissions reject the entire batch before any progress is written', async () => {
      const auth = 'Bearer ' + token;
      await request(app).post('/api/profiles/' + childId + '/consent').set('Authorization', auth)
        .send({ version: 2, audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: false,
          attentionMode: 'sync' }).expect(201);
      const row = { clientId: 'current', childId, monitoredMs: 5000, reliableMs: 5000,
        turns: 1, waves: 1, pauses: 0, consentVersion: 2, at: Date.now() };
      const post = (attentionSummaries) => request(app).post('/api/sync').set('Authorization', auth)
        .send({ attentionSummaries, attempts: [], sessions: [], playRewards: [
          { childId, clientId: 'reward', mode: 'blow_balloon', stars: 2, turns: 1, endedAt: row.at }
        ] });
      await post([row, { ...row, clientId: 'stale', consentVersion: 1 }]).expect(403);
      await post([row, row]).expect(400);
      await post(Array.from({ length: 251 }, (_, i) => ({ ...row, clientId: String(i) }))).expect(400);
      expect(db.__state.attention_summaries).toHaveLength(0);
      expect(db.__state.play_rewards).toHaveLength(0);
      await post([row]).expect(200);
      const report = await request(app).get('/api/reports').query({ childId }).set('Authorization', auth);
      expect(report.body).not.toHaveProperty('attentionSummaries');
    });

    test('sync restores play awards once without adding speech sessions', async () => {
      const auth = 'Bearer ' + token;
      const reward = { childId, clientId: 'pop-1', mode: 'blow_balloon', stars: 6, turns: 3, endedAt: Date.now() };
      const post = (row) => request(app).post('/api/sync').set('Authorization', auth)
        .send({ sessions: [], attempts: [], playRewards: [row] });
      await post({ ...reward, childId: 'unowned' }).expect(400);
      await post({ ...reward, transcript: 'private' }).expect(400);
      await post({ ...reward, stars: 40 }).expect(400);
      expect((await post(reward)).body.syncedPlayRewards).toBe(1);
      expect((await post(reward)).body.syncedPlayRewards).toBe(0);
      await post({ ...reward, clientId: 'tap-1', mode: 'colour_touch', turns: 2, stars: 4 }).expect(200);
      const progress = await request(app).get('/api/games/progress/' + childId).set('Authorization', auth);
      expect(progress.body).toMatchObject({ totalSessions: 0, totalStars: 10, trophies: {
        goldStars: 1, stickers: { balloon: 1 }, dailyBadges: 1
      } });
      expect(progress.body.playRewards).toHaveLength(2);
      const dashboard = await request(app).get('/api/reports/dashboard/' + childId).set('Authorization', auth);
      expect(dashboard.body.trophies).toEqual(progress.body.trophies);
    });

    test('submits single game round, keeps partial round answer stars in totals, and computes child progress', async () => {
      const now = Date.now();
      const finishedRound = await request(app)
        .post('/api/games/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          session: {
            clientId: 'g-sess-1',
            childId,
            activity: 'object_naming',
            startedAt: now - 90000,
            endedAt: now,
            stars: 12,
            practiced: 6,
            correct: 6,
            partial: false
          },
          attempts: [
            { sessionClientId: 'g-sess-1', promptId: 'apple', status: 'recognized', score: 95, hintLevel: 0, at: now - 60000 }
          ]
        });
      expect(finishedRound.status).toBe(201);
      expect(finishedRound.body).toEqual({ synced: 1, syncedAttempts: 1 });

      // Partial rounds keep earned answer stars and never earn completion gold.
      const partialRound = await request(app)
        .post('/api/games/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          session: {
            clientId: 'g-sess-2',
            childId,
            activity: 'colour_matching',
            startedAt: now - 30000,
            endedAt: now,
            stars: 4,
            practiced: 2,
            correct: 2,
            partial: true
          },
          attempts: []
        });
      expect(partialRound.status).toBe(201);

      // BR-20 privacy check still enforced on /api/games/sessions
      const badAudio = await request(app)
        .post('/api/games/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          session: {
            clientId: 'g-sess-3',
            childId,
            activity: 'object_naming',
            startedAt: now - 30000,
            endedAt: now,
            stars: 2,
            practiced: 1,
            correct: 1,
            partial: false,
            audio: 'secret'
          }
        });
      expect(badAudio.status).toBe(400);

      const progress = await request(app)
        .get(`/api/games/progress/${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(progress.status).toBe(200);
      expect(progress.body.totalStars).toBe(16);
      expect(progress.body.todayStars).toBe(16);
      expect(progress.body.trophies.goldStars).toBe(1);
      expect(progress.body.milestoneReachedToday).toBe(true);
      expect(progress.body.totalSessions).toBe(2);

      const history = await request(app)
        .get(`/api/games/sessions/${childId}?activity=object_naming`)
        .set('Authorization', `Bearer ${token}`);
      expect(history.status).toBe(200);
      expect(history.body.sessions).toHaveLength(1);
    });

    test('enforces BR-24/BR-25 consent for stressSummaries and ignores totals without word evidence', async () => {
      const now = Date.now();
      const summary = {
        clientId: 'stress-1',
        childId,
        activity: 'sound_imitation',
        avgStress: 0.72,
        peakStress: 0.88,
        sampleCount: 4,
        at: now
      };

      const blockedNoConsent = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ sessions: [], attempts: [], stressSummaries: [summary] });
      expect(blockedNoConsent.status).toBe(403);

      const withFrame = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ sessions: [], attempts: [], stressSummaries: [{ ...summary, frame: 'img' }] });
      expect(withFrame.status).toBe(400);

      await request(app)
        .post(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`)
        .send({ audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });

      const passingSessions = [1, 2, 3].map((i) => ({
        clientId: `lvl-s-${i}`,
        childId,
        activity: 'sound_imitation',
        level: 1,
        startedAt: now - i * 60000,
        endedAt: now - i * 60000 + 30000,
        stars: 6,
        practiced: 3,
        correct: 3,
        partial: false
      }));

      const synced = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ sessions: passingSessions, attempts: [], stressSummaries: [summary] });
      expect(synced.status).toBe(200);
      expect(synced.body).toEqual({ synced: 3, syncedAttempts: 0, syncedStressSummaries: 1 });

      const progress = await request(app)
        .get(`/api/games/progress/${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(progress.status).toBe(200);
      const soundProgress = progress.body.activities.find((a) => a.activity === 'sound_imitation');
      expect(soundProgress.currentLevel).toBe(1);
      expect(soundProgress.unlockedLevels).toEqual([1]);
      expect(progress.body.levels.sound_imitation).toMatchObject({ level: 1, unlocked: [1] });

      const levelsRes = await request(app)
        .get(`/api/games/levels/${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(levelsRes.status).toBe(200);
      expect(levelsRes.body.levels).toMatchObject({
        object_naming: { level: 1, unlocked: [1] },
        colour_matching: { level: 1, unlocked: [1] },
        sound_imitation: { level: 1, unlocked: [1] }
      });

      const reports = await request(app)
        .get(`/api/reports?childId=${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(reports.status).toBe(200);
      expect(reports.body.stressSummaries).toHaveLength(1);
    });
  });

  describe('Priority 4: Complete Auth Lifecycle, Avatar, Interventions, Sync Status & PDF Reports', () => {
    test('POST /api/auth/logout and password change immediately revoke old JWTs', async () => {
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`);
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.loggedOut).toBe(true);

      const staleMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(staleMe.status).toBe(401);
      expect(staleMe.body.code).not.toBe('INVALID_CREDENTIALS');

      const staleProfiles = await request(app)
        .get('/api/profiles')
        .set('Authorization', `Bearer ${token}`);
      expect(staleProfiles.status).toBe(401);

      const relogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'awais@example.com', password: 'Password123!' });
      expect(relogin.status).toBe(200);

      const freshToken = relogin.body.token;
      const changed = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${freshToken}`)
        .send({ currentPassword: 'Password123!', newPassword: 'RotatedPassword123!' });
      expect(changed.status).toBe(200);
      expect(changed.body.token).toBeTruthy();

      const oldAfterChange = await request(app)
        .get('/api/profiles')
        .set('Authorization', `Bearer ${freshToken}`);
      expect(oldAfterChange.status).toBe(401);

      const newTokenOk = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${changed.body.token}`);
      expect(newTokenOk.status).toBe(200);
    });

    test('forgot-password and reset-password issue reset code safely without enumerating emails', async () => {
      let captured = null;
      authController.setResetCodeNotifier((payload) => {
        captured = payload;
      });

      const unknown = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'nobody@example.com' });
      expect(unknown.status).toBe(200);
      expect(captured).toBeNull();

      const known = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'AWAIS@example.com' });
      expect(known.status).toBe(200);
      expect(known.body.code).toBeUndefined();
      expect(captured?.code).toMatch(/^\d{6}$/);

      const badReset = await request(app)
        .post('/api/auth/reset-password')
        .send({ email: 'awais@example.com', code: '000000', newPassword: 'ResetPassword99!' });
      expect(badReset.status).toBe(400);

      const goodReset = await request(app)
        .post('/api/auth/reset-password')
        .send({ email: 'awais@example.com', code: captured.code, newPassword: 'ResetPassword99!' });
      expect(goodReset.status).toBe(200);

      // Token issued before password reset is now revoked
      const oldSession = await request(app)
        .get('/api/profiles')
        .set('Authorization', `Bearer ${token}`);
      expect(oldSession.status).toBe(401);

      const loginNew = await request(app)
        .post('/api/auth/login')
        .send({ email: 'awais@example.com', password: 'ResetPassword99!' });
      expect(loginNew.status).toBe(200);
      authController.setResetCodeNotifier(null);
    });

    test('enforces BR-34 5-attempt PIN lockout on server and allows account password unlock', async () => {
      await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '1234' });

      for (let i = 1; i <= 4; i++) {
        const res = await request(app)
          .post('/api/auth/pin/verify')
          .set('Authorization', `Bearer ${token}`)
          .send({ pin: '9999' });
        expect(res.status).toBe(401);
        expect(res.body.attemptsLeft).toBe(5 - i);
      }

      const fifth = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '9999' });
      expect(fifth.status).toBe(429);
      expect(fifth.body.locked).toBe(true);

      // Even the correct PIN is rejected while locked
      const lockedCorrect = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '1234' });
      expect(lockedCorrect.status).toBe(429);

      // Resetting PIN with account password clears lockout
      const resetPin = await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '4321', password: 'Password123!' });
      expect(resetPin.status).toBe(200);

      const verifyUnlocked = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '4321' });
      expect(verifyUnlocked.status).toBe(200);
      expect(verifyUnlocked.body.valid).toBe(true);
    });

    test('manages Doctor avatar settings per child (UC-6 / BR-9) and cleans up attempts on child delete', async () => {
      const initialAvatar = await request(app)
        .get(`/api/profiles/${childId}/avatar`)
        .set('Authorization', `Bearer ${token}`);
      expect(initialAvatar.status).toBe(200);
      expect(initialAvatar.body.avatar).toEqual({ name: null, background: 'none' });

      const blockedWord = await request(app)
        .put(`/api/profiles/${childId}/avatar`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Dr Idiot', background: 'sky' });
      expect(blockedWord.status).toBe(400);

      const mixedScript = await request(app)
        .put(`/api/profiles/${childId}/avatar`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Dr سارا', background: 'mint' });
      expect(mixedScript.status).toBe(400);

      const savedAvatar = await request(app)
        .put(`/api/profiles/${childId}/avatar`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Doctor Hamza', background: 'peach' });
      expect(savedAvatar.status).toBe(200);
      expect(savedAvatar.body.avatar).toEqual({ name: 'Doctor Hamza', background: 'peach' });

      const appearance = { outfit: 'green', cap: true, glasses: true, stethoscope: false };
      const update = (value) => request(app).put(`/api/profiles/${childId}/avatar`)
        .set('Authorization', `Bearer ${token}`).send(value);
      expect((await update({ appearance: { ...appearance, outfit: 'coat' } })).status).toBe(400);
      expect((await update({ appearance: { ...appearance, glasses: 'yes' } })).status).toBe(400);
      expect((await update({ appearance: { ...appearance, stars: 10 } })).status).toBe(400);
      const dressed = await update({ ...savedAvatar.body.avatar, appearance });
      expect(dressed.body.avatar.appearance).toEqual(appearance);
      const legacy = await update({ name: 'Sunny', background: 'sky' });
      expect(legacy.body.avatar.appearance).toEqual(appearance);
      const reset = await update({ name: null, background: 'none',
        appearance: { outfit: 'coat', cap: false, glasses: false, stethoscope: true } });
      expect(reset.body.avatar).toEqual(initialAvatar.body.avatar);

      const now = Date.now();
      await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sessions: [{
            clientId: 'del-sess-1',
            childId,
            activity: 'object_naming',
            startedAt: now - 30000,
            endedAt: now,
            stars: 2,
            practiced: 1,
            correct: 1,
            partial: false
          }],
          attempts: [{
            sessionClientId: 'del-sess-1',
            promptId: 'apple',
            status: 'recognized',
            score: 90,
            hintLevel: 0,
            at: now - 10000
          }]
        });

      expect(db.__state.attempts).toHaveLength(1);
      const auth = { Authorization: `Bearer ${token}` };
      const restore = await request(app).get(`/api/games/sessions/${childId}?includeAttempts=true`).set(auth).expect(200);
      expect(restore.body.attempts).toEqual([expect.objectContaining({ sessionClientId: 'del-sess-1', promptId: 'apple' })]);
      await request(app).put('/api/auth/pin').set(auth).send({ pin: '1284' }).expect(200);
      await request(app).delete(`/api/profiles/${childId}/confirmed`).set(auth).send({ pin: '1284' }).expect(200);
      expect(db.__state.sessions).toHaveLength(0);

      // Orphaned attempts belonging to deleted child's sessions are cleaned up too
      expect(db.__state.attempts).toHaveLength(0);
    });

    test('validates Session bounds, supports breakEvents, interventions alert dismissal, sync status, dashboard, and PDF report', async () => {
      const now = Date.now();

      // Session validation rejects impossible duration or correct > practiced
      const badSession = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sessions: [{
            clientId: 'bad-s',
            childId,
            activity: 'object_naming',
            startedAt: now,
            endedAt: now - 5000,
            stars: 2,
            practiced: 1,
            correct: 3,
            partial: false
          }]
        });
      expect(badSession.status).toBe(400);

      await request(app)
        .post(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`)
        .send({ audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });

      await request(app)
        .put(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          goals: [
            { id: 'g-words', type: 'weekly_words', target: 10 },
            { id: 'g-mins', type: 'daily_minutes', target: 5 }
          ]
        });

      const syncRes = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sessions: [{
            clientId: 'rep-s-1',
            childId,
            activity: 'object_naming',
            level: 1,
            startedAt: now - 180000,
            endedAt: now,
            stars: 6,
            practiced: 4,
            correct: 3,
            partial: false
          }],
          attempts: [
            { sessionClientId: 'rep-s-1', promptId: 'apple', status: 'incorrect', score: 40, hintLevel: 2, at: now - 120000 },
            { sessionClientId: 'rep-s-1', promptId: 'apple', status: 'recognized', score: 85, hintLevel: 1, at: now - 90000 }
          ],
          stressSummaries: [{
            clientId: 'rep-st-1',
            childId,
            activity: 'object_naming',
            avgStress: 0.7,
            peakStress: 0.85,
            sampleCount: 5,
            at: now - 30000
          }],
          breakEvents: [{
            clientId: 'brk-1',
            childId,
            activity: 'object_naming',
            triggerType: 'sustained_stress',
            recovery: 'persistent',
            avgStress: 0.72,
            peakStress: 0.85,
            startedAt: now - 60000,
            endedAt: now - 10000,
            completed: true
          }]
        });
      expect(syncRes.status).toBe(200);
      expect(syncRes.body).toEqual({
        synced: 1,
        syncedAttempts: 2,
        syncedStressSummaries: 1,
        syncedBreakEvents: 1
      });

      // Sync status reflects server totals & timestamps
      const syncStatus = await request(app)
        .get(`/api/sync/status?childId=${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(syncStatus.status).toBe(200);
      expect(syncStatus.body.lastSyncedAt).toBeTruthy();
      expect(syncStatus.body.counts).toMatchObject({
        sessions: 1,
        attempts: 2,
        stressSummaries: 1,
        breakEvents: 1,
        consentVersion: 1,
        goals: 2
      });

      // Gentle parent alerts & dismissal workflow
      const alertsBefore = await request(app)
        .get(`/api/interventions?childId=${childId}&unacknowledgedOnly=true`)
        .set('Authorization', `Bearer ${token}`);
      expect(alertsBefore.status).toBe(200);
      expect(alertsBefore.body.unacknowledgedCount).toBe(1);
      const breakId = alertsBefore.body.activeAlerts[0].breakEventId;

      const dismissed = await request(app)
        .patch(`/api/interventions/breaks/${breakId}/dismiss`)
        .set('Authorization', `Bearer ${token}`);
      expect(dismissed.status).toBe(200);
      expect(dismissed.body.breakEvent.acknowledgedAt).toBeTruthy();

      // Replaying an offline dismissal must not insert a deleted break or need its old measurements.
      const replay = await request(app).post('/api/sync').set('Authorization', `Bearer ${token}`)
        .send({ sessions: [], attempts: [], breakEvents: [
          { childId, clientId: 'brk-1', acknowledged: true },
          { childId, clientId: 'already-removed', acknowledged: true }
        ] });
      expect(replay.status).toBe(200);
      expect(replay.body.syncedBreakEvents).toBe(0);

      const alertsAfter = await request(app)
        .get(`/api/interventions?childId=${childId}&unacknowledgedOnly=true`)
        .set('Authorization', `Bearer ${token}`);
      expect(alertsAfter.status).toBe(200);
      expect(alertsAfter.body.unacknowledgedCount).toBe(0);

      // M-09 Dashboard endpoint
      const dashboard = await request(app)
        .get(`/api/reports/dashboard/${childId}?tzOffsetMinutes=300`)
        .set('Authorization', `Bearer ${token}`);
      expect(dashboard.status).toBe(200);
      expect(dashboard.body.totalStars).toBe(6);
      expect(dashboard.body.weekly).toMatchObject({
        sessionsCount: 1,
        minutes: 3,
        practiced: 4,
        correct: 3,
        // Only apple has an attempt history here. The later match replaces its miss.
        scored: 1,
        matched: 1,
        independent: 0,
        accuracyPercent: 100,
        stars: 6
      });
      expect(dashboard.body.vocabularyGrowth).toHaveLength(8);
      expect(dashboard.body.topHintedPrompts[0]).toMatchObject({ promptId: 'apple', hints: 2 });
      expect(dashboard.body.disclaimer.en).toContain('not a medical diagnosis');

      // M-10 Summary endpoint (Urdu + custom range)
      const summary = await request(app)
        .get(`/api/reports/summary/${childId}?period=14d&lang=ur`)
        .set('Authorization', `Bearer ${token}`);
      expect(summary.status).toBe(200);
      expect(summary.body.formattedText).toContain('پیش رفت کی رپورٹ');
      expect(summary.headers['cache-control']).toContain('no-store');
      for (const field of ['clarity', 'stressOverview', 'breaksCount']) {
        expect(summary.body).not.toHaveProperty(field);
      }
      const mobile = await request(app)
        .get(`/api/reports?childId=${childId}&report=true`)
        .set('Authorization', `Bearer ${token}`);
      expect(mobile.body).toMatchObject({ childId, observationsAllowed: false, stressSummaries: [], breakEvents: [] });

      const customSummary = await request(app)
        .get(`/api/reports/summary/${childId}?period=custom&from=${now - 86400000}&to=${now + 60000}`)
        .set('Authorization', `Bearer ${token}`);
      expect(customSummary.status).toBe(200);
      expect(customSummary.body.summary.sessionsCount).toBe(1);

      // M-10 Binary PDF Export endpoint
      const pdfRes = await request(app)
        .get(`/api/reports/export/${childId}?format=pdf&period=7d`)
        .set('Authorization', `Bearer ${token}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
      const pdfStr = pdfRes.body.toString('latin1');
      expect(pdfStr.startsWith('%PDF-1.4\n')).toBe(true);
      expect(pdfStr).toContain('%%EOF');
      expect(pdfStr).toContain('not a medical diagnosis');
    });
  });

  describe('Production Hardening & Audit Fixes', () => {
    test('health readiness, auth refresh, and baseline checklist endpoints behave cleanly', async () => {
      const liveness = await request(app).get('/api/health');
      expect(liveness.status).toBe(200);
      expect(liveness.body).toEqual({ status: 'ok' });

      const ready = await request(app).get('/api/health/ready');
      expect(ready.status).toBe(200);
      expect(ready.body).toMatchObject({ status: 'ready', database: 'connected' });

      const refreshed = await request(app)
        .post('/api/auth/refresh')
        .set('Authorization', `Bearer ${token}`);
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.token).toBeTruthy();
      expect(refreshed.body.guardian.email).toBe('awais@example.com');

      const logout = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`);
      expect(logout.status).toBe(200);

      const postLogoutRefresh = await request(app)
        .post('/api/auth/refresh')
        .set('Authorization', `Bearer ${refreshed.body.token}`);
      expect(postLogoutRefresh.status).toBe(401);

      const relogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'awais@example.com', password: 'Password123!' });
      const checklist = await request(app)
        .get('/api/games/baseline-checklist')
        .set('Authorization', `Bearer ${relogin.body.token}`);
      expect(checklist.status).toBe(200);
      expect(checklist.body.version).toBe('v1');
      expect(checklist.body.tasks).toHaveLength(10);
      expect(checklist.body.tasks[0]).toMatchObject({ id: 'apple', word: { en: 'apple', ur: 'سیب' } });
    });

    test('concurrent PIN failures serialize atomically and lock cleanly on threshold', async () => {
      await request(app)
        .put('/api/auth/pin')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '2468' });

      const burst = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app)
            .post('/api/auth/pin/verify')
            .set('Authorization', `Bearer ${token}`)
            .send({ pin: '0000' })
        )
      );

      expect(burst.some((r) => r.status === 429 && r.body.locked === true)).toBe(true);
      const lockedRes = await request(app)
        .post('/api/auth/pin/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ pin: '2468' });
      expect(lockedRes.status).toBe(429);
      expect(lockedRes.body.locked).toBe(true);
    });

    test('goal replacement fails safely without the RPC and consent retries duplicate races', async () => {
      const initial = await request(app)
        .put(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`)
        .send({ goals: [{ id: 'g-1', type: 'weekly_words', target: 10 }] });
      expect(initial.status).toBe(200);

      // No separate delete and insert should run without the RPC
      db.__state.disableRpc = true;
      db.__state.failInsertTableOnce = 'child_goals';
      const failedReplace = await request(app)
        .put(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`)
        .send({ goals: [{ id: 'g-2', type: 'daily_minutes', target: 15 }] });
      expect(failedReplace.status).toBe(503);
      expect(db.__state.failInsertTableOnce).toBe('child_goals');

      // The previous goal is intact because the write was refused
      const preserved = await request(app)
        .get(`/api/profiles/${childId}/goals`)
        .set('Authorization', `Bearer ${token}`);
      expect(preserved.body.goals).toEqual([{ id: 'g-1', type: 'weekly_words', target: 10 }]);

      // Consent saves serialize/recover cleanly under parallel requests and idempotent retries
      const parallelConsents = await Promise.all([
        request(app)
          .post(`/api/profiles/${childId}/consent`)
          .set('Authorization', `Bearer ${token}`)
          .send({ audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true }),
        request(app)
          .post(`/api/profiles/${childId}/consent`)
          .set('Authorization', `Bearer ${token}`)
          .send({ audioLocalAllowed: true, cameraAllowed: false, derivedSyncAllowed: false })
      ]);
      expect(parallelConsents.every((r) => r.status === 201)).toBe(true);
    });

    test('game sessions filter in SQL with offset pagination and progress paginates beyond 1000 rows', async () => {
      const base = Date.UTC(2026, 11, 4, 10, 0, 0);
      for (let i = 0; i < 4; i += 1) {
        db.__state.sessions.push({
          id: `s-${i}`,
          guardian_id: guardianId,
          child_id: childId,
          client_id: `c-${i}`,
          activity: i === 2 ? 'colour_matching' : 'object_naming',
          level: 1,
          started_at: new Date(base + i * 60000).toISOString(),
          ended_at: new Date(base + i * 60000 + 30000).toISOString(),
          stars: 2,
          practiced: 5,
          correct: 4,
          partial: false
        });
      }

      const filtered = await request(app)
        .get(`/api/games/sessions/${childId}?activity=object_naming&limit=2&offset=1`)
        .set('Authorization', `Bearer ${token}`);
      expect(filtered.status).toBe(200);
      expect(filtered.body.sessions.map((s) => s.clientId)).toEqual(['c-1', 'c-0']);
      expect(filtered.body.pagination).toEqual({
        activity: 'object_naming',
        limit: 2,
        offset: 1,
        hasMore: true
      });

      const badOffset = await request(app)
        .get(`/api/games/sessions/${childId}?offset=-2`)
        .set('Authorization', `Bearer ${token}`);
      expect(badOffset.status).toBe(400);

      // Seed > 1000 sessions total to verify paginated reads do not truncate at 1000
      for (let i = 4; i < 1050; i += 1) {
        db.__state.sessions.push({
          id: `s-${i}`,
          guardian_id: guardianId,
          child_id: childId,
          client_id: `c-${i}`,
          activity: 'object_naming',
          level: 1,
          started_at: new Date(base - i * 1000).toISOString(),
          ended_at: new Date(base - i * 1000 + 500).toISOString(),
          stars: 1,
          practiced: 1,
          correct: 1,
          partial: false
        });
      }

      const progress = await request(app)
        .get(`/api/games/progress/${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(progress.status).toBe(200);
      expect(progress.body.totalSessions).toBe(1050);

      const dashboard = await request(app)
        .get(`/api/reports/dashboard/${childId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(dashboard.status).toBe(200);
      expect(dashboard.body.totalStars).toBe(4 * 2 + 1046 * 1);
    });

    test('sync enforces batch size caps, consent purge deletes stress data, and html export supports safe RTL Urdu', async () => {
      const hugeSessions = Array.from({ length: 251 }, (_, idx) => ({
        clientId: `batch-${idx}`,
        childId,
        activity: 'object_naming',
        startedAt: Date.now() - 2000,
        endedAt: Date.now() - 1000,
        stars: 1,
        practiced: 1,
        correct: 1
      }));

      const overLimit = await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ sessions: hugeSessions });
      expect(overLimit.status).toBe(400);
      expect(overLimit.body.message).toContain('cannot exceed 250');

      await request(app)
        .post(`/api/profiles/${childId}/consent`)
        .set('Authorization', `Bearer ${token}`)
        .send({ audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });

      const now = Date.now();
      await request(app)
        .post('/api/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({
          stressSummaries: [{
            clientId: 'st-purge-1',
            childId,
            activity: 'object_naming',
            avgStress: 0.7,
            peakStress: 0.85,
            sampleCount: 4,
            at: now - 5000
          }],
          breakEvents: [
            {
              clientId: 'br-stress-1',
              childId,
              activity: 'object_naming',
              triggerType: 'sustained_stress',
              avgStress: 0.75,
              peakStress: 0.88,
              startedAt: now - 4000,
              endedAt: now - 2000
            },
            {
              clientId: 'br-manual-1',
              childId,
              activity: 'object_naming',
              triggerType: 'manual',
              startedAt: now - 1500,
              endedAt: now - 500
            }
          ]
        });

      const purged = await request(app)
        .delete(`/api/profiles/${childId}/consent/derived-data?withdrawConsent=true`)
        .set('Authorization', `Bearer ${token}`);
      expect(purged.status).toBe(200);
      expect(purged.body).toMatchObject({
        childId,
        deletedStressSummaries: 1,
        deletedStressBreaks: 1
      });
      expect(purged.body.consent).toMatchObject({ cameraAllowed: false, derivedSyncAllowed: false });
      expect(db.__state.stress_summaries).toHaveLength(0);
      expect(db.__state.break_events.map((b) => b.client_id)).toEqual(['br-manual-1']);

      // Verify RTL Urdu printable HTML export (HTML escaping is tested in services.test.js)
      const renamed = await request(app)
        .patch(`/api/profiles/${childId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'عائشہ' });
      expect(renamed.status).toBe(200);

      const htmlRes = await request(app)
        .get(`/api/reports/export/${childId}?format=html&lang=ur`)
        .set('Authorization', `Bearer ${token}`);
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.headers['content-type']).toContain('text/html');
      expect(htmlRes.text).toContain('lang="ur"');
      expect(htmlRes.text).toContain('dir="rtl"');
      expect(htmlRes.text).toContain('عائشہ');
      const revoked = await request(app)
        .get(`/api/reports?childId=${childId}&report=true&insights=true`)
        .set('Authorization', `Bearer ${token}`);
      expect(revoked.body).toMatchObject({ observationsAllowed: false, stressSummaries: [], breakEvents: [] });
      expect(htmlRes.text).toContain('طبی تشخیص نہیں ہے');
    });
  });
});

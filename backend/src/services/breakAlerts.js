const { getSupabase, throwIfSupabaseError } = require('../config/db');
const Guardian = require('../models/Guardian');
const ConsentRecord = require('../models/ConsentRecord');
const { configured, sendCheckIn } = require('./parentPush');
const { httpError } = require('../utils/httpError');

const DEVICES = 'parent_notification_devices';
const MAX_ATTEMPTS = 4;

async function registerDevice(req, res) {
  const { token, platform, language } = req.body || {};
  const valid = platform === 'android' ? /^[A-Za-z0-9_:-]{32,4096}$/ : /^[a-f0-9]{64,512}$/;
  if (!['ios', 'android'].includes(platform) || !['en', 'ur'].includes(language) ||
      typeof token !== 'string' || !valid.test(token)) throw httpError(400, 'Invalid notification channel');
  if (!configured(platform)) return res.json({ configured: false });
  const { tv, exp } = req.tokenPayload;
  if (!Number.isInteger(tv) || !Number.isInteger(exp)) throw httpError(401, 'Sign in again to register notifications');
  const { error } = await getSupabase().from(DEVICES).upsert({
    guardian_id: req.guardianId, token_version: tv, token, language, platform,
    expires_at: new Date(exp * 1000).toISOString()
  }, { onConflict: 'token' });
  if (error) throw httpError(503, 'Unable to register notifications');
  return res.json({ configured: true });
}

async function deliver(job) {
  const db = getSupabase();
  const [guardian, consent] = await Promise.all([
    Guardian.findAuthState(job.guardian_id),
    ConsentRecord.findLatestByChild(job.guardian_id, job.child_id)
  ]);
  if (!guardian || !consent?.cameraAllowed || !consent.derivedSyncAllowed) return 'in_app';
  const { data, error } = await db.from(DEVICES).select('platform,token,language')
    .eq('guardian_id', job.guardian_id).eq('token_version', guardian.token_version)
    .gt('expires_at', new Date().toISOString());
  throwIfSupabaseError(error);
  if (!data.length) return 'in_app';
  // Consent and device lookups can take long enough for another phone to
  // dismiss the group or delete the record. Recheck the lease before sending.
  const lease = await db.from('break_events').select('id').eq('id', job.id)
    .eq('alert_state', 'sending').eq('alert_attempts', job.alert_attempts)
    .is('acknowledged_at', null).maybeSingle();
  throwIfSupabaseError(lease.error);
  if (!lease.data) return null;
  const results = await Promise.all(data.map(async (device) => {
    const state = await sendCheckIn(device, job.id).catch(() => 'failed');
    if (state === 'invalid') {
      await db.from(DEVICES).delete().eq('guardian_id', job.guardian_id).eq('token', device.token);
    }
    return state;
  }));
  if (results.includes('accepted')) return 'accepted';
  return results.includes('failed') ? 'failed' : 'in_app';
}

async function processAlert(job) {
  const result = await deliver(job).catch(() => 'failed');
  if (!result) return;
  const retry = result === 'failed' && job.alert_attempts < MAX_ATTEMPTS;
  let update = getSupabase().from('break_events').update({
    alert_state: retry ? 'queued' : result,
    alert_due_at: retry ? new Date(Date.now() + 30000 * 2 ** (job.alert_attempts - 1)).toISOString() : null,
    alert_sent_at: result === 'accepted' ? new Date().toISOString() : null
  }).eq('id', job.id).eq('alert_attempts', job.alert_attempts);
  // Keep proof of acceptance even if the parent dismissed during the send.
  if (result !== 'accepted') update = update.is('acknowledged_at', null);
  const { error } = await update;
  throwIfSupabaseError(error);
}

let busy = false;
async function drainAlerts() {
  if (busy) return;
  busy = true;
  try {
    const { data, error } = await getSupabase().rpc('claim_break_alerts');
    throwIfSupabaseError(error);
    await Promise.all((data || []).map(processAlert));
  } catch {
    // Do not put device tokens, credentials or child details in logs.
    console.warn('Could not process parent notifications. Check database migration and connectivity.');
  } finally {
    busy = false;
  }
}

function startAlertWorker() {
  drainAlerts();
  const timer = setInterval(drainAlerts, 30000);
  timer.unref();
  return () => clearInterval(timer);
}

module.exports = { registerDevice, drainAlerts, startAlertWorker };

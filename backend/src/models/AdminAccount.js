const { getSupabase, throwIfSupabaseError } = require('../config/db');

const SESSION_FIELDS = 'id,email,role,session_expires_at';
const accounts = () => getSupabase().from('admin_accounts');

async function query(request) {
  const { data, error } = await request;
  throwIfSupabaseError(error);
  return data;
}

function credentials(email) {
  return query(accounts().select('id,password_hash,auth_version')
    .eq('email', email).eq('active', true).maybeSingle());
}

// Compare the version read before password verification. A concurrent password
// change, permission change or suspension must win over an in-flight login.
function startSession(account, digest, expiresAt) {
  return query(accounts().update({ session_hash: digest, session_expires_at: expiresAt })
    .eq('id', account.id).eq('auth_version', account.auth_version).eq('active', true)
    .select(SESSION_FIELDS).maybeSingle());
}

function session(digest) {
  return query(accounts().select(SESSION_FIELDS).eq('session_hash', digest)
    .eq('active', true).gt('session_expires_at', new Date().toISOString()).maybeSingle());
}

function endSession(digest) {
  return query(accounts().update({ session_hash: null, session_expires_at: null })
    .eq('session_hash', digest));
}

function requestReset(email, digest, expiresAt) {
  return query(accounts().update({
    reset_hash: digest, reset_expires_at: expiresAt, reset_attempts: 0
  }).eq('email', email).eq('active', true).select('id').maybeSingle());
}

function completeReset(email, digest, passwordHash) {
  return query(getSupabase().rpc('complete_admin_reset', {
    p_email: email, p_code_hash: digest, p_password_hash: passwordHash
  }));
}

function recordFailedLogin(adminId) {
  return query(getSupabase().from('admin_access_events')
    .insert({ admin_id: adminId, event: 'login_failed' }));
}

function recentEvents() {
  return query(getSupabase().from('admin_access_events')
    .select('id,event,created_at,actor:admin_accounts(email)')
    .order('created_at', { ascending: false }).limit(20));
}

module.exports = {
  credentials, startSession, session, endSession,
  requestReset, completeReset, recordFailedLogin, recentEvents
};

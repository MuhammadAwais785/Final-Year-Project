const { getSupabase } = require('../config/db');

const words = () => getSupabase().from('admin_words');

async function run(query) {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error('Word store unavailable'), { code: error.code });
  return data;
}

async function list() {
  const result = [];
  const size = 250;
  for (;;) {
    const rows = await run(words().select('id,revision,active,published,draft,updated_at')
      .order('id').range(result.length, result.length + size - 1));
    result.push(...rows);
    if (rows.length < size) return result;
  }
}

function history(wordId, limit = 100, offset = 0) {
  const query = getSupabase().from('admin_word_events')
    .select('id,word_id,action,revision,snapshot,created_at,actor:admin_accounts(email)')
    .order('id', { ascending: false }).range(offset, offset + limit - 1);
  if (wordId) query.eq('word_id', wordId);
  return run(query);
}

function audio(id) {
  return run(getSupabase().from('admin_word_audio').select('wav').eq('id', id).maybeSingle());
}

function draft(id, revision) {
  return run(words().select('draft').eq('id', id).eq('revision', revision).maybeSingle());
}

function change(session, action, id, revision, value = null, clips = []) {
  return run(getSupabase().rpc('change_admin_word', {
    p_session: session, p_action: action, p_id: id, p_revision: revision, p_value: value, p_clips: clips
  }));
}

module.exports = { list, history, audio, draft, change };

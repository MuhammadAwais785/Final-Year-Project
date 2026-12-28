require('dotenv').config();
const { getSupabase, isMissingRpcError } = require('../src/config/db');

const REQUIRED_TABLES = [
  'guardians',
  'child_profiles',
  'consent_records',
  'child_goals',
  'baselines',
  'sessions',
  'attempts',
  'stress_summaries',
  'attention_summaries',
  'break_events'
];

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

const V6_RPCS = [
  {
    name: 'bump_guardian_token_version',
    params: { p_guardian_id: NIL_UUID }
  },
  {
    name: 'set_guardian_password_atomic',
    params: { p_guardian_id: NIL_UUID, p_password_hash: 'probe' }
  },
  {
    name: 'record_guardian_pin_failure',
    params: { p_guardian_id: NIL_UUID, p_max_attempts: 5, p_lockout_seconds: 300 }
  },
  {
    name: 'replace_child_goals',
    params: { p_guardian_id: NIL_UUID, p_child_id: NIL_UUID, p_goals: [] },
    expectedErrorCode: '23503'
  }
];

async function verify() {
  const supabase = getSupabase();
  let tableFailures = 0;
  let rpcMissing = 0;

  console.log('Checking Supabase tables...');
  const columns = { consent_records: 'id,attention_mode', sessions: 'id,paused_ms,manual_level', attempts: 'id,response_ms' };
  for (const table of REQUIRED_TABLES) {
    const { error } = await supabase.from(table).select(columns[table] || 'id').limit(1);
    if (error) {
      console.error(`  [FAIL] ${table}: ${error.message}`);
      tableFailures += 1;
    } else {
      console.log(`  [OK]   ${table}`);
    }
  }

  console.log('\nChecking migration_v6 atomic RPC functions...');
  for (const rpc of V6_RPCS) {
    const { error } = await supabase.rpc(rpc.name, rpc.params);
    if (!error || (rpc.expectedErrorCode && error.code === rpc.expectedErrorCode)) {
      console.log(`  [OK]   ${rpc.name}`);
    } else if (isMissingRpcError(error)) {
      console.warn(`  [WARN] ${rpc.name} not found (run backend/supabase/migration_v6_production_hardening.sql)`);
      rpcMissing += 1;
    } else {
      console.warn(`  [WARN] ${rpc.name}: ${error.message} (${error.code || 'unknown'})`);
      rpcMissing += 1;
    }
  }

  if (tableFailures > 0) {
    console.error(`\nVerification failed: ${tableFailures} required table(s) unavailable.`);
    process.exit(1);
  }

  if (rpcMissing > 0) {
    console.warn('\nCore tables OK, but v6 RPC functions are pending migration_v6_production_hardening.sql.');
    process.exit(0);
  }

  console.log('\nAll 9 Supabase tables and 4 v6 atomic RPC functions verified.');
}

verify().catch((err) => {
  console.error('Supabase verification error:', err.message);
  process.exit(1);
});

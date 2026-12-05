-- Idempotent migration for existing Supabase instances (indexes + atomic RPCs).
-- Run once in Supabase SQL Editor after schema v5.

create index if not exists idx_child_profiles_guardian_created
  on public.child_profiles (guardian_id, created_at asc);

create index if not exists idx_consent_records_child_version
  on public.consent_records (guardian_id, child_id, version desc);

create index if not exists idx_child_goals_guardian_child_created
  on public.child_goals (guardian_id, child_id, created_at asc);

create index if not exists idx_baselines_guardian_child_started
  on public.baselines (guardian_id, child_id, started_at desc);

create index if not exists idx_sessions_guardian_child_ended
  on public.sessions (guardian_id, child_id, ended_at desc);

create index if not exists idx_sessions_guardian_child_activity_ended
  on public.sessions (guardian_id, child_id, activity, ended_at desc);

create index if not exists idx_attempts_guardian_session_at
  on public.attempts (guardian_id, session_client_id, at asc);

create index if not exists idx_stress_summaries_guardian_child_at
  on public.stress_summaries (guardian_id, child_id, at desc);

create index if not exists idx_break_events_guardian_child_started
  on public.break_events (guardian_id, child_id, started_at desc);

create or replace function public.bump_guardian_token_version(p_guardian_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
begin
  update public.guardians
     set token_version = token_version + 1,
         updated_at = now()
   where id = p_guardian_id
  returning token_version into v_next;

  return v_next;
end;
$$;

create or replace function public.set_guardian_password_atomic(p_guardian_id uuid, p_password_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.guardians%rowtype;
begin
  update public.guardians
     set password_hash = p_password_hash,
         password_reset_hash = null,
         password_reset_expires_at = null,
         token_version = token_version + 1,
         updated_at = now()
   where id = p_guardian_id
  returning * into v_row;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'name', v_row.name,
    'email', v_row.email,
    'language', v_row.language,
    'pin_hash', v_row.pin_hash,
    'pin_failed_attempts', v_row.pin_failed_attempts,
    'pin_locked_until', v_row.pin_locked_until,
    'token_version', v_row.token_version,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

create or replace function public.record_guardian_pin_failure(
  p_guardian_id uuid,
  p_max_attempts integer,
  p_lockout_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.guardians%rowtype;
  v_now timestamptz := now();
  v_next_attempts integer;
  v_next_locked timestamptz;
begin
  select *
    into v_row
    from public.guardians
   where id = p_guardian_id
     for update;

  if not found then
    return null;
  end if;

  if v_row.pin_locked_until is not null and v_row.pin_locked_until > v_now then
    return jsonb_build_object(
      'pin_failed_attempts', v_row.pin_failed_attempts,
      'pin_locked_until', v_row.pin_locked_until,
      'locked', true
    );
  end if;

  if v_row.pin_locked_until is not null and v_row.pin_locked_until <= v_now then
    v_next_attempts := 1;
  else
    v_next_attempts := coalesce(v_row.pin_failed_attempts, 0) + 1;
  end if;

  if v_next_attempts >= greatest(coalesce(p_max_attempts, 1), 1) then
    v_next_locked := v_now + make_interval(secs => greatest(coalesce(p_lockout_seconds, 1), 1));
  else
    v_next_locked := null;
  end if;

  update public.guardians
     set pin_failed_attempts = v_next_attempts,
         pin_locked_until = v_next_locked,
         updated_at = v_now
   where id = p_guardian_id;

  return jsonb_build_object(
    'pin_failed_attempts', v_next_attempts,
    'pin_locked_until', v_next_locked,
    'locked', v_next_locked is not null and v_next_locked > v_now
  );
end;
$$;

create or replace function public.replace_child_goals(
  p_guardian_id uuid,
  p_child_id uuid,
  p_goals jsonb
)
returns setof public.child_goals
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1
    from public.child_profiles
   where id = p_child_id
     and guardian_id = p_guardian_id
     for update;

  if not found then
    raise exception 'Child profile not found' using errcode = '23503';
  end if;

  delete from public.child_goals
   where guardian_id = p_guardian_id
     and child_id = p_child_id;

  if coalesce(jsonb_array_length(p_goals), 0) = 0 then
    return;
  end if;

  return query
  insert into public.child_goals (
    guardian_id,
    child_id,
    client_goal_id,
    type,
    target,
    skill
  )
  select
    p_guardian_id,
    p_child_id,
    g.item ->> 'client_goal_id',
    g.item ->> 'type',
    nullif(g.item ->> 'target', '')::integer,
    nullif(g.item ->> 'skill', '')
  from jsonb_array_elements(p_goals) as g(item)
  returning *;
end;
$$;

revoke all on function public.bump_guardian_token_version(uuid) from public, anon, authenticated;
revoke all on function public.set_guardian_password_atomic(uuid, text) from public, anon, authenticated;
revoke all on function public.record_guardian_pin_failure(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.replace_child_goals(uuid, uuid, jsonb) from public, anon, authenticated;

grant execute on function public.bump_guardian_token_version(uuid) to service_role;
grant execute on function public.set_guardian_password_atomic(uuid, text) to service_role;
grant execute on function public.record_guardian_pin_failure(uuid, integer, integer) to service_role;
grant execute on function public.replace_child_goals(uuid, uuid, jsonb) to service_role;

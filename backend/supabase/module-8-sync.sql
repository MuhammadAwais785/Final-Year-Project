begin;

-- M-08. One authenticated read tells the scheduler which collections changed.
-- Scores and attempts are immutable. Count late attempts separately from sessions.
create or replace function public.goal_revision(p_guardian_id uuid, p_child_id uuid)
returns text language sql stable set search_path = '' as $$
  select coalesce(string_agg(g.id::text, ',' order by g.id), 'empty')
  from public.child_goals g
  where g.guardian_id = p_guardian_id and g.child_id = p_child_id;
$$;

create or replace function public.sync_changes(p_guardian_id uuid)
returns table ("childId" uuid, profile timestamptz, goals text, baseline text, progress text, consent bigint)
language sql stable set search_path = '' as $$
  select c.id, c.updated_at, public.goal_revision(p_guardian_id, c.id),
    (select count(*)::text || '/' || coalesce(max(b.updated_at)::text, '')
      from public.baselines b where b.child_id = c.id and b.guardian_id = p_guardian_id),
    (select count(*)::text from public.sessions s where s.child_id = c.id and s.guardian_id = p_guardian_id)
    || '/' || (select count(*)::text from public.attempts a join public.sessions s
      on s.guardian_id = a.guardian_id and s.client_id = a.session_client_id
      where s.child_id = c.id and s.guardian_id = p_guardian_id)
    || '/' || (select count(*)::text from public.play_rewards r where r.child_id = c.id and r.guardian_id = p_guardian_id),
    (select coalesce(max(cr.version), 0)::bigint from public.consent_records cr
      where cr.child_id = c.id and cr.guardian_id = p_guardian_id)
  from public.child_profiles c where c.guardian_id = p_guardian_id;
$$;

-- Serialize the comparison and replacement with existing goal writers.
create or replace function public.replace_child_goals_checked(
  p_guardian_id uuid, p_child_id uuid, p_goals jsonb, p_revision text
)
returns setof public.child_goals language plpgsql set search_path = '' as $$
begin
  perform 1 from public.child_profiles
    where guardian_id = p_guardian_id and id = p_child_id for update;
  if not found or public.goal_revision(p_guardian_id, p_child_id) is distinct from p_revision then
    raise sqlstate 'PT409' using message = 'goal_revision_changed';
  end if;
  return query select * from public.replace_child_goals_v9(p_guardian_id, p_child_id, p_goals);
end;
$$;

revoke all on function public.goal_revision(uuid,uuid) from public, anon, authenticated;
revoke all on function public.sync_changes(uuid) from public, anon, authenticated;
revoke all on function public.replace_child_goals_checked(uuid,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.goal_revision(uuid,uuid) to service_role;
grant execute on function public.sync_changes(uuid) to service_role;
grant execute on function public.replace_child_goals_checked(uuid,uuid,jsonb,text) to service_role;

-- Replays may insert zero rows. Verify every identity in this child's batch.
create or replace function public.sync_receipt(p_guardian_id uuid, p_child_id uuid, p_rows jsonb)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(bool_and(case r.kind
    when 'session' then exists (select 1 from public.sessions s where s.guardian_id = p_guardian_id
      and s.child_id = p_child_id and s.client_id = r.client_id and s.stars = r.stars and s.practiced = r.practiced)
    when 'attempt' then exists (select 1 from public.attempts a join public.sessions s
      on s.guardian_id = a.guardian_id and s.client_id = a.session_client_id
      where a.guardian_id = p_guardian_id and s.child_id = p_child_id and a.session_client_id = r.session_client_id
      and a.prompt_id = r.prompt_id and a.at = r.at)
    when 'reward' then exists (select 1 from public.play_rewards p where p.guardian_id = p_guardian_id
      and p.child_id = p_child_id and p.client_id = r.client_id and p.stars = r.stars)
    when 'break' then exists (select 1 from public.break_events b where b.guardian_id = p_guardian_id
      and b.child_id = p_child_id and b.client_id = r.client_id and (not r.dismissed or b.acknowledged_at is not null))
    when 'stress' then exists (select 1 from public.stress_summaries s where s.guardian_id = p_guardian_id
      and s.child_id = p_child_id and s.client_id = r.client_id)
    when 'attention' then exists (select 1 from public.attention_summaries a where a.guardian_id = p_guardian_id
      and a.child_id = p_child_id and a.client_id = r.client_id)
    else false end), false)
  from jsonb_to_recordset(p_rows) r(kind text, client_id text, stars integer, practiced integer,
    session_client_id text, prompt_id text, at timestamptz, dismissed boolean);
$$;
revoke all on function public.sync_receipt(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.sync_receipt(uuid,uuid,jsonb) to service_role;

-- Two devices can each make several offline edits. Serialize the version
-- comparison and insert so a higher local counter cannot skip a revocation.
create or replace function public.sync_consent(p_guardian_id uuid, p_child_id uuid, p_expected integer, p_choice jsonb)
returns setof public.consent_records language plpgsql set search_path = '' as $$
declare
  latest integer;
begin
  perform 1 from public.child_profiles
    where guardian_id = p_guardian_id and id = p_child_id for update;
  if not found then raise sqlstate 'PT409' using message = 'profile_changed'; end if;
  select coalesce(max(version), 0) into latest from public.consent_records
    where guardian_id = p_guardian_id and child_id = p_child_id;
  if latest is distinct from p_expected or (p_choice->>'version')::integer <= latest then
    raise sqlstate 'PT409' using message = 'consent_changed';
  end if;
  return query insert into public.consent_records (
    guardian_id, child_id, audio_local_allowed, camera_allowed, derived_sync_allowed,
    attention_mode, version, updated_at
  ) values (
    p_guardian_id, p_child_id, (p_choice->>'audio_local_allowed')::boolean,
    (p_choice->>'camera_allowed')::boolean, (p_choice->>'derived_sync_allowed')::boolean,
    coalesce(p_choice->>'attention_mode', 'off'), (p_choice->>'version')::integer,
    (p_choice->>'updated_at')::timestamptz
  ) returning *;
end;
$$;
revoke all on function public.sync_consent(uuid,uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.sync_consent(uuid,uuid,integer,jsonb) to service_role;

commit;

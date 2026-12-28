begin;

-- M-09. Older releases did not capture these measurements. Keep them unknown.
alter table public.sessions add column if not exists practice_language text
  check (practice_language in ('en', 'ur'));
alter table public.play_rewards add column if not exists duration_ms bigint
  check (duration_ms >= 0);
alter table public.stress_summaries add column if not exists session_client_id text;
alter table public.stress_summaries add column if not exists consent_version integer
  check (consent_version > 0);
alter table public.stress_summaries add column if not exists mood jsonb
  check (mood is null or (
    session_client_id is not null and consent_version is not null
    and jsonb_typeof(mood) = 'object'
    and mood ?& array['happy','confused','frustrated']
    and (mood - array['happy','confused','frustrated']) = '{}'::jsonb
    and jsonb_typeof(mood->'happy') = 'number'
    and jsonb_typeof(mood->'confused') = 'number'
    and jsonb_typeof(mood->'frustrated') = 'number'
    and least((mood->>'happy')::integer, (mood->>'confused')::integer, (mood->>'frustrated')::integer) >= 0
    and (mood->>'happy')::integer + (mood->>'confused')::integer + (mood->>'frustrated')::integer = sample_count
  ));

-- Retain previous schedules so a renewal does not remove an earned badge.
create table if not exists public.goal_history (
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  goal_id text not null,
  started_ms bigint not null,
  goal jsonb not null,
  primary key (guardian_id, child_id, goal_id, started_ms)
);
alter table public.goal_history enable row level security;
revoke all on table public.goal_history from public, anon, authenticated;
grant select, insert on table public.goal_history to service_role;

-- Both direct replacements and M-08 revision-checked writes pass through this function.
create or replace function public.replace_child_goals_v9(
  p_guardian_id uuid, p_child_id uuid, p_goals jsonb
)
returns setof public.child_goals language plpgsql set search_path = '' as $$
begin
  perform 1 from public.child_profiles
    where guardian_id = p_guardian_id and id = p_child_id for update;
  if not found then
    raise exception 'Child profile not found' using errcode = '23503';
  end if;
  insert into public.goal_history (guardian_id, child_id, goal_id, started_ms, goal)
  select g.guardian_id, g.child_id, g.client_goal_id, (g.plan->>'start')::bigint,
    jsonb_strip_nulls(jsonb_build_object(
      'id', g.client_goal_id, 'type', g.type, 'target', g.target, 'skill', g.skill,
      'plan', g.plan || jsonb_build_object('closedAt', coalesce((g.plan->>'closedAt')::bigint,
        greatest((g.plan->>'start')::bigint, floor(extract(epoch from now()) * 1000)::bigint)))
    ))
  from public.child_goals g
  where g.guardian_id = p_guardian_id and g.child_id = p_child_id and g.plan ? 'start'
    and not exists (select 1 from jsonb_array_elements(p_goals) as n(item)
      where n.item->>'client_goal_id' = g.client_goal_id and n.item->'plan'->>'start' = g.plan->>'start')
  on conflict do nothing;
  return query select * from public.replace_child_goals(p_guardian_id, p_child_id, p_goals);
end;
$$;

revoke all on function public.replace_child_goals_v9(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.replace_child_goals_v9(uuid,uuid,jsonb) to service_role;

commit;

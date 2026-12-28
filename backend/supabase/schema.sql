create extension if not exists "pgcrypto";

create table if not exists public.guardians (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  pin_hash text,
  pin_failed_attempts integer not null default 0,
  pin_locked_until timestamptz,
  password_reset_hash text,
  password_reset_expires_at timestamptz,
  token_version integer not null default 1,
  language text not null default 'en' check (language in ('en', 'ur')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.child_profiles (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  name text not null,
  age integer not null check (age >= 3 and age <= 7),
  language text not null default 'en' check (language in ('en', 'ur')),
  avatar_name text,
  avatar_background text not null default 'none' check (avatar_background in ('none', 'sky', 'peach', 'mint')),
  avatar_outfit text not null default 'coat' check (avatar_outfit in ('coat', 'blue', 'green')),
  avatar_glasses boolean not null default false,
  avatar_stethoscope boolean not null default true,
  avatar_cap boolean not null default false check (not avatar_cap or avatar_outfit <> 'coat'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  audio_local_allowed boolean not null default true,
  camera_allowed boolean not null default false,
  derived_sync_allowed boolean not null default false,
  version integer not null check (version >= 1),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (child_id, version)
);

alter table public.consent_records add column if not exists attention_mode text
  not null default 'off' check (attention_mode in ('off', 'local', 'sync')
    and (attention_mode = 'off' or (camera_allowed and audio_local_allowed)));

create table if not exists public.attention_summaries (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  client_id text not null check (length(client_id) between 1 and 96),
  consent_version integer not null check (consent_version > 0),
  monitored_ms integer not null check (monitored_ms between 1 and 86400000),
  reliable_ms integer not null check (reliable_ms between 0 and monitored_ms),
  turns integer not null check (turns between 0 and 172800),
  waves integer not null check (waves between 0 and 172800),
  pauses smallint not null check (pauses in (0, 1)),
  at timestamptz not null,
  unique (guardian_id, child_id, client_id)
);
alter table public.attention_summaries enable row level security;
grant all privileges on table public.attention_summaries to service_role;
create index if not exists idx_attention_child_time
  on public.attention_summaries (guardian_id, child_id, at desc);

create table if not exists public.child_goals (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  client_goal_id text not null,
  type text not null check (type in ('weekly_words', 'daily_minutes', 'skill')),
  target integer check (target >= 1),
  skill text check (skill in ('naming_objects', 'naming_animals', 'naming_food', 'colours', 'sounds')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.baselines (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  baseline_id text not null,
  checklist_version text not null,
  task_ids jsonb not null,
  responses jsonb not null default '[]'::jsonb,
  attempts integer not null default 1 check (attempts >= 1 and attempts <= 3),
  baseline_score integer check (baseline_score >= 0 and baseline_score <= 100),
  status text not null check (status in ('incomplete', 'complete')),
  started_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guardian_id, baseline_id)
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  client_id text not null,
  activity text not null check (activity in ('object_naming', 'colour_matching', 'sound_imitation')),
  level integer not null default 1 check (level >= 1 and level <= 3),
  content_band smallint check (content_band in (3, 4, 5)),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  stars integer not null default 0 check (stars >= 0),
  practiced integer not null default 0 check (practiced >= 0),
  correct integer not null default 0 check (correct >= 0),
  partial boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guardian_id, client_id)
);

alter table public.sessions add column if not exists paused_ms bigint
  not null default 0 check (paused_ms >= 0 and paused_ms <= extract(epoch from (ended_at - started_at)) * 1000);

-- FR-8. Only non-speech play needs a separate receipt.
-- Speech rewards already have an immutable sessions row.
create table if not exists public.play_rewards (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  client_id text not null,
  mode text not null check (mode in ('colour_touch', 'blow_balloon')),
  turns smallint not null,
  stars smallint not null,
  ended_at timestamptz not null,
  unique (guardian_id, child_id, client_id),
  check ((mode = 'blow_balloon' and turns between 1 and 3 and stars = 2 * turns)
    or (mode = 'colour_touch' and turns between 1 and 6 and stars between turns and 2 * turns))
);
alter table public.play_rewards enable row level security;
grant all privileges on table public.play_rewards to service_role;
create index if not exists idx_play_rewards_child_time
  on public.play_rewards (guardian_id, child_id, ended_at desc);

create table if not exists public.stress_summaries (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  client_id text not null,
  activity text check (activity in ('object_naming', 'colour_matching', 'sound_imitation')),
  avg_stress double precision not null check (avg_stress >= 0 and avg_stress <= 1),
  peak_stress double precision not null check (peak_stress >= 0 and peak_stress <= 1),
  sample_count integer not null check (sample_count >= 1),
  at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (guardian_id, client_id)
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  session_client_id text not null,
  prompt_id text not null,
  status text not null check (status in ('recognized', 'partial', 'incorrect', 'inconclusive', 'no_response')),
  score double precision check (score >= 0 and score <= 100),
  constraint attempts_partial_score_check check (status <> 'partial' or (score is not null and score > 0 and score < 100)),
  hint_level integer not null default 0 check (hint_level >= 0),
  at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (guardian_id, session_client_id, prompt_id, at)
);

alter table public.attempts add column if not exists response_ms integer
  check (response_ms is null or (response_ms between 0 and 10000
    and status in ('recognized', 'partial', 'incorrect') and score is not null));
alter table public.sessions add column if not exists manual_level boolean not null default false;

create table if not exists public.break_events (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  client_id text not null,
  activity text check (activity in ('object_naming', 'colour_matching', 'sound_imitation')),
  trigger_type text not null default 'sustained_stress' check (trigger_type in ('sustained_stress', 'manual')),
  avg_stress double precision check (avg_stress >= 0 and avg_stress <= 1),
  peak_stress double precision check (peak_stress >= 0 and peak_stress <= 1),
  started_at timestamptz not null,
  ended_at timestamptz check (ended_at is null or ended_at >= started_at),
  completed boolean not null default true,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  unique (guardian_id, client_id)
);

-- BR-2. Serialize creation for a single parent, including simultaneous phone requests.
-- Existing families keep their profiles even if already over the new cap.
create or replace function public.check_child_profile_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.guardians where id = new.guardian_id for update;
  if (select count(*) from public.child_profiles where guardian_id = new.guardian_id) >= 5 then
    raise sqlstate 'PT409' using message = 'child_profile_limit';
  end if;
  return new;
end;
$$;

revoke all on function public.check_child_profile_limit() from public, anon, authenticated;

drop trigger if exists enforce_child_profile_limit on public.child_profiles;
create trigger enforce_child_profile_limit
  before insert on public.child_profiles
  for each row execute function public.check_child_profile_limit();

-- Sessions belong to one child. The client id is unique only inside a guardian's account.
-- NOT VALID leaves any pre-existing unmatched rows alone while enforcing new writes and deletes.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.attempts'::regclass and conname = 'attempts_guardian_session_fk'
  ) then
    alter table public.attempts add constraint attempts_guardian_session_fk
      foreign key (guardian_id, session_client_id)
      references public.sessions (guardian_id, client_id) on delete cascade not valid;
  end if;
end;
$$;

alter table public.guardians enable row level security;
alter table public.child_profiles enable row level security;
alter table public.consent_records enable row level security;
alter table public.child_goals enable row level security;
alter table public.baselines enable row level security;
alter table public.sessions enable row level security;
alter table public.attempts enable row level security;
alter table public.stress_summaries enable row level security;
alter table public.break_events enable row level security;

grant usage on schema public to service_role;
grant all privileges on table
  public.guardians,
  public.child_profiles,
  public.consent_records,
  public.child_goals,
  public.baselines,
  public.sessions,
  public.attempts,
  public.stress_summaries,
  public.break_events
  to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Performance indexes aligned with backend query patterns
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

-- Atomic RPCs to prevent race conditions under concurrent requests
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

-- Add an optional schedule so existing goals keep their values until a parent edits them.
alter table public.child_goals add column if not exists plan jsonb
  check (plan is null or jsonb_typeof(plan) = 'object');

-- Replace one child's plan in a transaction. Never let an old client erase a schedule.
create or replace function public.replace_child_goals(
  p_guardian_id uuid,
  p_child_id uuid,
  p_goals jsonb
)
returns setof public.child_goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  scheduled boolean;
begin
  perform 1 from public.child_profiles
   where id = p_child_id and guardian_id = p_guardian_id for update;
  if not found then
    raise exception 'Child profile not found' using errcode = '23503';
  end if;

  if p_goals is null or jsonb_typeof(p_goals) <> 'array' or jsonb_array_length(p_goals) > 5 then
    raise exception 'Invalid number of goals' using errcode = '23514';
  end if;
  select exists(select 1 from jsonb_array_elements(p_goals) as g(item)
                where g.item ? 'plan') into scheduled;
  if not scheduled and exists (
    select 1 from public.child_goals
    where guardian_id = p_guardian_id and child_id = p_child_id and plan is not null
  ) then
    raise sqlstate 'PT409' using message = 'goal_plan_upgrade_required';
  end if;
  if scheduled and (
    exists(select 1 from jsonb_array_elements(p_goals) as g(item)
           where jsonb_typeof(g.item -> 'plan') is distinct from 'object')
    or (select count(distinct g.item ->> 'type') from jsonb_array_elements(p_goals) as g(item)) <> 3
  ) then
    raise exception 'Incomplete goal plan' using errcode = '23514';
  end if;

  delete from public.child_goals
   where guardian_id = p_guardian_id and child_id = p_child_id;

  return query
  insert into public.child_goals (guardian_id, child_id, client_goal_id, type, target, skill, plan)
  select p_guardian_id, p_child_id,
    g.item ->> 'client_goal_id', g.item ->> 'type',
    nullif(g.item ->> 'target', '')::integer, nullif(g.item ->> 'skill', ''), g.item -> 'plan'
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

-- Module 7. Apply once before releasing the updated server and mobile app.
-- Existing records have no recovery evidence and must not generate notifications.

alter table public.break_events
  add column if not exists session_client_id text,
  add column if not exists recovery text check (recovery in ('unknown','lower','high','persistent')),
  add column if not exists breathing text check (breathing in ('skipped','partial','completed')),
  add column if not exists media text check (media in ('skipped','partial','completed')),
  add column if not exists sound text check (sound in ('rain','birds','waves')),
  add column if not exists alert_state text check (alert_state in
    ('queued','sending','accepted','failed','in_app','merged','dismissed')),
  add column if not exists alert_group uuid,
  add column if not exists alert_attempts integer not null default 0,
  add column if not exists alert_due_at timestamptz,
  add column if not exists alert_sent_at timestamptz;

create table if not exists public.parent_notification_devices (
  token text primary key,
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  token_version integer not null,
  platform text not null check (platform in ('android','ios')),
  language text not null check (language in ('en','ur')),
  expires_at timestamptz not null
);
alter table public.parent_notification_devices enable row level security;
revoke all on public.parent_notification_devices from public, anon, authenticated;
grant select, insert, update, delete on public.parent_notification_devices to service_role;
create index if not exists idx_parent_devices_guardian on public.parent_notification_devices (guardian_id);
create index if not exists idx_break_alert_due on public.break_events (alert_due_at)
  where alert_state in ('queued','sending') and acknowledged_at is null;

-- Serialize concurrent submissions from two phones. Keep every history row.
create or replace function public.queue_break_alert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  existing_group uuid;
begin
  if tg_op = 'UPDATE' then
    if new.acknowledged_at is not null and old.alert_state in ('queued', 'sending') then
      new.alert_state := 'dismissed';
      new.alert_due_at := null;
    end if;
    return new;
  end if;
  if new.trigger_type <> 'sustained_stress' or new.recovery is distinct from 'persistent'
    or new.ended_at is null then return new; end if;
  if new.acknowledged_at is not null then
    new.alert_state := 'dismissed';
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.child_id::text, 7));
  select b.id into existing_group from public.break_events b
    where b.guardian_id = new.guardian_id and b.child_id = new.child_id
      and b.id = b.alert_group and b.acknowledged_at is null
      and b.ended_at between new.ended_at - interval '5 minutes' and new.ended_at + interval '5 minutes'
    order by b.ended_at desc limit 1;
  if existing_group is null then
    new.alert_group := new.id;
    new.alert_state := 'queued';
    new.alert_due_at := now();
  else
    new.alert_group := existing_group;
    new.alert_state := 'merged';
  end if;
  return new;
end;
$$;
create or replace trigger queue_break_alert before insert or update of acknowledged_at on public.break_events
  for each row execute function public.queue_break_alert();

-- A lease lets another process recover work after an interrupted API restart.
create or replace function public.claim_break_alerts()
returns table (id uuid, guardian_id uuid, child_id uuid, alert_attempts integer)
language sql set search_path = public, pg_temp as $$
  with due as (
    select b.id from public.break_events b
      where b.alert_state in ('queued','sending') and b.acknowledged_at is null
        and b.alert_due_at <= now()
      order by b.alert_due_at limit 8 for update skip locked
  )
  update public.break_events b
    set alert_state = 'sending', alert_attempts = b.alert_attempts + 1,
        alert_due_at = now() + interval '2 minutes'
    from due where b.id = due.id
    returning b.id, b.guardian_id, b.child_id, b.alert_attempts;
$$;
revoke all on function public.queue_break_alert() from public, anon, authenticated;
revoke all on function public.claim_break_alerts() from public, anon, authenticated;
grant execute on function public.claim_break_alerts() to service_role;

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

-- Serialize the comparison and replacement with existing goal writers.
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

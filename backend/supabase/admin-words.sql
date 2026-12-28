begin;

-- Admin Phase 2, UC-31. Apply after admin-access.sql.
create table if not exists public.admin_word_audio (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  wav text not null check (length(wav) between 1 and 430000),
  created_at timestamptz not null default now()
);

-- Each snapshot holds category, level, minimum age, colour (if applicable)
-- and en/ur language mappings. Audio is immutable and shared across revisions.
create table if not exists public.admin_words (
  id text primary key,
  published jsonb,
  draft jsonb,
  active boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  check (published is not null or draft is not null),
  check (not active or published is not null),
  check (published is null or (published #>> '{en,key}' is not null and published #>> '{ur,key}' is not null))
);
create unique index if not exists admin_word_live_en on public.admin_words ((published #>> '{en,key}')) where active;
create unique index if not exists admin_word_live_ur on public.admin_words ((published #>> '{ur,key}')) where active;

-- Retain audit records even if a never-published draft is discarded.
create table if not exists public.admin_word_events (
  id bigint generated always as identity primary key,
  word_id text not null,
  admin_id uuid references public.admin_accounts(id) on delete set null,
  action text not null check (action in ('seed','save','publish','deactivate','discard')),
  revision integer not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (word_id, revision)
);
alter table public.admin_word_audio enable row level security;
alter table public.admin_words enable row level security;
alter table public.admin_word_events enable row level security;
revoke all on public.admin_word_audio, public.admin_words, public.admin_word_events from public, anon, authenticated, service_role;
grant select on public.admin_word_audio, public.admin_words, public.admin_word_events to service_role;

-- All writes and their revision history commit together. Only the backend can
-- call this RPC. Recheck the exact session at commit time, including on import.
create or replace function public.change_admin_word(
  p_session text, p_action text, p_id text, p_revision integer, p_value jsonb, p_clips jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid;
  current_word public.admin_words%rowtype;
  snapshot jsonb;
  clip jsonb;
  audio_id text;
  next_revision integer;
begin
  select id into actor_id from public.admin_accounts
    where active and role = 'admin' and session_hash = p_session
      and session_expires_at > clock_timestamp() for share;
  if not found then return jsonb_build_object('code','sessionExpired'); end if;

  -- The catalogue is small. Serialize writers including concurrent inserts
  -- so that pending and published names cannot be reserved by two editors.
  lock table public.admin_words in share row exclusive mode;
  if p_action = 'seed' then
    if exists (select 1 from public.admin_words) then
      return jsonb_build_object('code','conflict');
    end if;
    insert into public.admin_words (id, published, active)
      select item->>'id', item->'content', true from jsonb_array_elements(p_value) as item;
    insert into public.admin_word_events (word_id, admin_id, action, revision, snapshot)
      select id, actor_id, 'seed', revision, published from public.admin_words;
    return jsonb_build_object('seeded', true);
  end if;

  if p_revision = 0 and not exists (select 1 from public.admin_words) then
    return jsonb_build_object('code','conflict');
  end if;
  select * into current_word from public.admin_words where id = p_id;
  if (not found and (p_action <> 'save' or p_revision <> 0))
     or coalesce(current_word.revision,0) is distinct from p_revision then
    return jsonb_build_object('code','conflict');
  end if;
  next_revision := p_revision + 1;
  if p_action = 'save' then
    snapshot := p_value;
  elsif p_action = 'publish' and current_word.draft is not null then
    snapshot := current_word.draft;
    if snapshot #>> '{en,audio}' is null or snapshot #>> '{ur,audio}' is null then
      return jsonb_build_object('code','audioRequired');
    end if;
  elsif p_action = 'deactivate' and current_word.active then
    snapshot := current_word.published;
  elsif p_action = 'discard' and current_word.draft is not null then
    snapshot := current_word.draft;
  else
    return jsonb_build_object('code','conflict');
  end if;

  if p_action in ('save','publish') then
    if exists (
      select 1 from public.admin_words w where w.id <> p_id and (
        (w.active and (w.published #>> '{en,key}' = snapshot #>> '{en,key}'
                    or w.published #>> '{ur,key}' = snapshot #>> '{ur,key}'))
        or w.draft #>> '{en,key}' = snapshot #>> '{en,key}'
        or w.draft #>> '{ur,key}' = snapshot #>> '{ur,key}')
    ) then return jsonb_build_object('code','duplicateWord'); end if;
    foreach audio_id in array array[snapshot #>> '{en,audio}', snapshot #>> '{ur,audio}'] loop
      if audio_id is not null and not exists (select 1 from public.admin_word_audio where id = audio_id)
        and not exists (select 1 from jsonb_array_elements(p_clips) c where c->>'id' = audio_id) then
        return jsonb_build_object('code','invalidAudio');
      end if;
    end loop;
    for clip in select value from jsonb_array_elements(p_clips) loop
      insert into public.admin_word_audio(id,wav) values (clip->>'id',clip->>'wav') on conflict do nothing;
    end loop;
  end if;

  if p_revision = 0 then
    insert into public.admin_words (id,draft) values (p_id,snapshot);
  elsif p_action = 'discard' and current_word.published is null then
    delete from public.admin_words where id = p_id;
  else
    update public.admin_words set
      draft = case when p_action = 'save' then snapshot
                   when p_action = 'deactivate' then draft else null end,
      published = case when p_action = 'publish' then snapshot else published end,
      active = case when p_action = 'publish' then true when p_action = 'deactivate' then false else active end,
      revision = next_revision, updated_at = clock_timestamp()
    where id = p_id;
  end if;
  insert into public.admin_word_events(word_id,admin_id,action,revision,snapshot)
    values (p_id, actor_id, p_action, next_revision, snapshot);
  return jsonb_build_object('id',p_id,'revision',next_revision);
end;
$$;
revoke all on function public.change_admin_word(text,text,text,integer,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.change_admin_word(text,text,text,integer,jsonb,jsonb) to service_role;

commit;

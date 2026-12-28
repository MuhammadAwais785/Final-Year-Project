-- Run before deploying the attention history API. Existing camera permissions stay off for history.
begin;
alter table public.sessions add column if not exists paused_ms bigint
  not null default 0 check (paused_ms >= 0 and paused_ms <= extract(epoch from (ended_at - started_at)) * 1000);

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
commit;

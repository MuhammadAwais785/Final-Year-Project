-- Run this once in Supabase SQL Editor to upgrade an existing shared database
-- with token revocation, PIN lockout (BR-34), password reset, Doctor avatar persistence (UC-6),
-- and M-07 calming break events & gentle parent alerts.

alter table public.guardians
  add column if not exists pin_failed_attempts integer not null default 0,
  add column if not exists pin_locked_until timestamptz,
  add column if not exists password_reset_hash text,
  add column if not exists password_reset_expires_at timestamptz,
  add column if not exists token_version integer not null default 1;

alter table public.child_profiles
  add column if not exists avatar_name text,
  add column if not exists avatar_background text not null default 'none'
    check (avatar_background in ('none', 'sky', 'peach', 'mint'));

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

alter table public.break_events enable row level security;

grant usage on schema public to service_role;
grant all privileges on table public.break_events to service_role;
grant all privileges on all sequences in schema public to service_role;

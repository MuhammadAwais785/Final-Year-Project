-- Module 7. Apply once before releasing the updated server and mobile app.
-- Existing records have no recovery evidence and must not generate notifications.
begin;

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

commit;

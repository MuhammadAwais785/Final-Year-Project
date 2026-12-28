-- Admin Phase 1. Server only. Provision approved email addresses separately.
begin;

create table if not exists public.admin_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and length(email) between 3 and 254),
  role text not null check (role in ('admin', 'reviewer')),
  active boolean not null default true,
  password_hash text,
  auth_version uuid not null default gen_random_uuid(),
  session_hash text unique,
  session_expires_at timestamptz,
  reset_hash text,
  reset_expires_at timestamptz,
  reset_attempts integer not null default 0 check (reset_attempts between 0 and 5),
  created_at timestamptz not null default now(),
  check ((session_hash is null) = (session_expires_at is null)),
  check ((reset_hash is null) = (reset_expires_at is null))
);

create table if not exists public.admin_access_events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.admin_accounts(id) on delete set null,
  event text not null check (event in (
    'login', 'login_failed', 'logout', 'reset_requested', 'password_set', 'access_changed'
  )),
  created_at timestamptz not null default now()
);
create index if not exists admin_events_recent on public.admin_access_events(created_at desc);

alter table public.admin_accounts enable row level security;
alter table public.admin_access_events enable row level security;
revoke all on public.admin_accounts, public.admin_access_events from public, anon, authenticated, service_role;
grant select, update (session_hash, session_expires_at, password_hash,
  reset_hash, reset_expires_at, reset_attempts) on public.admin_accounts to service_role;
grant select, insert on public.admin_access_events to service_role;

-- One active session per account. A change of identity or permissions
-- invalidates both the current cookie and any outstanding password code.
create or replace function public.guard_admin_account()
returns trigger language plpgsql set search_path = '' as $$
declare
  action text;
begin
  if (old.email, old.role, old.active, old.password_hash)
     is distinct from (new.email, new.role, new.active, new.password_hash) then
    new.auth_version := gen_random_uuid();
    new.session_hash := null;
    new.session_expires_at := null;
    new.reset_hash := null;
    new.reset_expires_at := null;
    new.reset_attempts := 0;
    -- A reassigned email must prove ownership before signing in.
    if old.email is distinct from new.email then
      new.password_hash := null;
    end if;
    action := case when new.password_hash is not null and old.password_hash is distinct from new.password_hash
                   then 'password_set' else 'access_changed' end;
  elsif new.session_hash is distinct from old.session_hash then
    action := case when new.session_hash is null then 'logout' else 'login' end;
  elsif new.reset_hash is not null and new.reset_hash is distinct from old.reset_hash then
    action := 'reset_requested';
  end if;
  if action is not null then
    insert into public.admin_access_events(admin_id, event) values (new.id, action);
  end if;
  return new;
end;
$$;
revoke all on function public.guard_admin_account() from public, anon, authenticated;
drop trigger if exists guard_admin_account on public.admin_accounts;
create trigger guard_admin_account before update on public.admin_accounts
  for each row execute function public.guard_admin_account();

-- Serialize parallel submissions so a code can only be used once, with
-- a maximum of five misses even across API restarts or multiple instances.
create or replace function public.complete_admin_reset(
  p_email text, p_code_hash text, p_password_hash text
) returns boolean language plpgsql set search_path = '' as $$
declare
  account public.admin_accounts%rowtype;
begin
  select * into account from public.admin_accounts
    where email = p_email and active for update;
  if not found or account.reset_hash is null or account.reset_expires_at <= clock_timestamp()
     or account.reset_attempts >= 5 or p_password_hash is null then
    return false;
  end if;
  if account.reset_hash is distinct from p_code_hash then
    update public.admin_accounts set reset_attempts = reset_attempts + 1 where id = account.id;
    return false;
  end if;
  update public.admin_accounts set password_hash = p_password_hash,
    reset_hash = null, reset_expires_at = null, reset_attempts = 0,
    session_hash = null, session_expires_at = null where id = account.id;
  return true;
end;
$$;
revoke all on function public.complete_admin_reset(text,text,text) from public, anon, authenticated;
grant execute on function public.complete_admin_reset(text,text,text) to service_role;

commit;

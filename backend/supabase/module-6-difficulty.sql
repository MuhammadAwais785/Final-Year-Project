-- Existing installations. Older attempts have unknown response time.
-- Existing sessions continue to use automatic progression.
begin;
alter table public.attempts add column if not exists response_ms integer
  check (response_ms is null or (response_ms between 0 and 10000
    and status in ('recognized', 'partial', 'incorrect') and score is not null));
alter table public.sessions add column if not exists manual_level boolean not null default false;
commit;

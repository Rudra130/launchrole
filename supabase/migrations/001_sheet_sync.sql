-- =====================================================================
-- JobsForGeeks (jobsforgeeks.in) — Sheet Sync Migration (001)
-- Safe & idempotent: run once in Supabase SQL Editor if schema.sql
-- was already applied previously.
-- =====================================================================

-- 1. Extend public.jobs for all experience levels & sync tracking
alter table public.jobs
  add column if not exists experience_level text not null default 'Entry Level';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'jobs_experience_level_check'
  ) then
    alter table public.jobs
      add constraint jobs_experience_level_check
      check (experience_level in ('Fresher', 'Entry Level', 'Early Career', 'Senior', 'Manager'));
  end if;
end $$;

alter table public.jobs
  add column if not exists last_seen_at timestamptz not null default now();

alter table public.jobs
  add column if not exists sync_source text not null default 'sheet';

create index if not exists jobs_experience_idx
  on public.jobs (is_active, experience_level, is_featured desc, date_found desc);

-- Auto-maintain updated_at on row updates
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute procedure public.set_updated_at();

-- 2. Extend public.scraper_runs for idempotent Run Log syncing
alter table public.scraper_runs
  add column if not exists status text not null default 'success';

alter table public.scraper_runs
  add column if not exists error_summary text not null default '';

-- Deduplicate any pre-existing duplicate run_at rows before adding unique constraint
delete from public.scraper_runs a
using public.scraper_runs b
where a.ctid < b.ctid
  and a.run_at = b.run_at;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'scraper_runs_run_at_unique'
  ) then
    alter table public.scraper_runs
      add constraint scraper_runs_run_at_unique unique (run_at);
  end if;
end $$;

-- Explicit role grants (required on newer Supabase Postgres projects)
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select on table public.jobs, public.scraper_runs to anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.saved_jobs, public.job_alerts to authenticated;
grant insert on table public.employer_submissions to anon, authenticated;
grant select on table public.employer_submissions, public.payment_orders to authenticated;

-- =====================================================================
-- JobsForGeeks (jobsforgeeks.in) — Complete Supabase Postgres Schema
-- Run this once in: Supabase Dashboard -> SQL Editor -> New Query
-- =====================================================================

create extension if not exists pgcrypto;

-- 1. User Profiles (synced automatically from auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text default '',
  phone text default '',
  college_name text default '',
  company_name text default '',
  experience_years text default '',
  tech_stack text[] not null default '{}',
  profile_completed boolean not null default false,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  pro_expires_at timestamptz,
  razorpay_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auto-create profile when a user signs up via Email or Google OAuth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    email,
    full_name,
    phone,
    college_name,
    company_name,
    experience_years,
    profile_completed
  )
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(new.raw_user_meta_data ->> 'college_name', ''),
    coalesce(new.raw_user_meta_data ->> 'company_name', ''),
    coalesce(new.raw_user_meta_data ->> 'experience_years', ''),
    coalesce((new.raw_user_meta_data ->> 'profile_completed')::boolean, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Public Jobs Catalog (populated by scraper sync or employer submissions)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  date_found date not null default current_date,
  time_found text not null default '12:00',
  posted_date text not null default 'Active / Recent',
  company text not null,
  role_title text not null,
  track text not null,
  location text not null,
  city text not null default 'India',
  work_mode text not null default 'Not Specified',
  experience text not null default 'Not Specified',
  experience_level text not null default 'Entry Level' check (experience_level in ('Fresher', 'Entry Level', 'Early Career', 'Senior', 'Manager')),
  salary text not null default 'Not Disclosed',
  salary_disclosed boolean not null default false,
  source text not null default 'Career Page',
  match_score numeric(3,1) not null default 8.5 check (match_score >= 0 and match_score <= 10),
  skills text[] not null default '{}',
  responsibilities text not null default '',
  fit_notes text not null default '',
  job_url text not null unique,
  extra_notes text not null default '',
  is_featured boolean not null default false,
  is_employer_posted boolean not null default false,
  is_active boolean not null default true,
  last_seen_at timestamptz not null default now(),
  sync_source text not null default 'sheet',
  search_vector tsvector generated always as (
    to_tsvector(
      'english',
      coalesce(company, '') || ' ' ||
      coalesce(role_title, '') || ' ' ||
      coalesce(track, '') || ' ' ||
      coalesce(location, '') || ' ' ||
      coalesce(city, '') || ' ' ||
      coalesce(responsibilities, '')
    )
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jobs_search_idx on public.jobs using gin (search_vector);
create index if not exists jobs_filter_idx on public.jobs (is_active, is_featured desc, track, work_mode, city, match_score desc);
create index if not exists jobs_skills_idx on public.jobs using gin (skills);
create index if not exists jobs_date_idx on public.jobs (date_found desc, time_found desc);
create index if not exists jobs_experience_idx on public.jobs (is_active, experience_level, is_featured desc, date_found desc);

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

-- 3. Candidate Saved Jobs & Application Tracker
create table if not exists public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  status text not null default 'Saved' check (status in ('Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected')),
  date_applied date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);

create index if not exists saved_jobs_user_idx on public.saved_jobs (user_id, updated_at desc);

-- 4. Candidate Alert Rules (Free: 1 rule, Pro: unlimited)
create table if not exists public.job_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  track text not null default 'All',
  city text not null default 'All',
  work_mode text not null default 'All',
  min_score numeric(3,1) not null default 9.0,
  frequency text not null default 'daily' check (frequency in ('instant', 'daily', 'weekly')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Employer Job Submissions (Revenue Stream #2: Featured Posts ₹999)
create table if not exists public.employer_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references auth.users (id) on delete set null,
  company text not null,
  role_title text not null,
  track text not null,
  location text not null,
  work_mode text not null,
  experience text not null,
  salary text not null default 'Not Disclosed',
  skills text[] not null default '{}',
  responsibilities text not null,
  apply_url text not null,
  contact_email text not null,
  package text not null default 'standard' check (package in ('standard', 'featured')),
  payment_status text not null default 'pending' check (payment_status in ('not_required', 'pending', 'paid')),
  approval_status text not null default 'pending_review' check (approval_status in ('pending_review', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- 6. Razorpay Payment Orders (audit log; only service role / Edge Function updates status)
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  razorpay_order_id text unique not null,
  razorpay_payment_id text,
  purpose text not null check (purpose in ('pro_monthly', 'pro_yearly', 'featured_job')),
  amount_paise integer not null,
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. Scraper Run Logs (public transparency stats + keeps free project active)
create table if not exists public.scraper_runs (
  id uuid primary key default gen_random_uuid(),
  run_at text not null unique,
  portals_searched text not null,
  new_count integer not null default 0,
  duplicates_skipped integer not null default 0,
  filtered_out integer not null default 0,
  notes text not null default '',
  status text not null default 'success',
  error_summary text not null default '',
  created_at timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security (RLS) Policies
-- =====================================================================

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.job_alerts enable row level security;
alter table public.employer_submissions enable row level security;
alter table public.payment_orders enable row level security;
alter table public.scraper_runs enable row level security;

-- Profiles: users read & update only their own full_name (never plan!)
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own display name"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and plan = (select p.plan from public.profiles p where p.id = auth.uid()));

-- Jobs: public read of active jobs; writes restricted to service_role (scraper/admin)
create policy "Anyone can read active jobs"
  on public.jobs for select
  using (is_active = true);

-- Scraper runs: public read for freshness badge
create policy "Anyone can read scraper run history"
  on public.scraper_runs for select
  using (true);

-- Saved jobs: authenticated users manage only their own rows
create policy "Users read own saved jobs"
  on public.saved_jobs for select
  using (auth.uid() = user_id);

create policy "Users insert own saved jobs"
  on public.saved_jobs for insert
  with check (auth.uid() = user_id);

create policy "Users update own saved jobs"
  on public.saved_jobs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own saved jobs"
  on public.saved_jobs for delete
  using (auth.uid() = user_id);

-- Job alerts: authenticated users manage only their own alerts
create policy "Users read own alerts"
  on public.job_alerts for select
  using (auth.uid() = user_id);

create policy "Users insert own alerts"
  on public.job_alerts for insert
  with check (auth.uid() = user_id);

create policy "Users update own alerts"
  on public.job_alerts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own alerts"
  on public.job_alerts for delete
  using (auth.uid() = user_id);

-- Employer submissions: anyone can submit a listing; users read their own submissions
create policy "Anyone can submit a job listing"
  on public.employer_submissions for insert
  with check (true);

create policy "Submitter can read own submissions"
  on public.employer_submissions for select
  using (auth.uid() is not null and auth.uid() = submitted_by);

-- Payment orders: users read only their own receipts; writes via service_role Edge Function only
create policy "Users read own payment orders"
  on public.payment_orders for select
  using (auth.uid() = user_id);

-- Explicit role grants (required on newer Supabase Postgres projects)
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select on table public.jobs, public.scraper_runs to anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.saved_jobs, public.job_alerts to authenticated;
grant insert on table public.employer_submissions to anon, authenticated;
grant select on table public.employer_submissions, public.payment_orders to authenticated;

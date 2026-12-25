-- =====================================================================
-- JobsForGeeks — User Onboarding Profile Fields (2026-12-25)
-- Stores user details collected during signup / Google SSO onboarding.
-- RLS already prevents users from modifying `plan`.
-- =====================================================================

alter table public.profiles
  add column if not exists phone text default '',
  add column if not exists college_name text default '',
  add column if not exists company_name text default '',
  add column if not exists experience_years text default '',
  add column if not exists tech_stack text[] not null default '{}',
  add column if not exists profile_completed boolean not null default false;

-- Update handle_new_user trigger so metadata passed on email signup persists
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

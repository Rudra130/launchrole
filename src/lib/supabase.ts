import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ExperienceLevel, Job, JobAlert, SavedJob, UserProfile } from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('YOUR-PROJECT-REF') &&
    !supabaseAnonKey.includes('YOUR-SUPABASE-ANON-KEY'),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export const STORAGE_KEYS = {
  savedJobs: 'jobsforgeeks.savedJobs.v1',
  alerts: 'jobsforgeeks.alerts.v1',
  user: 'jobsforgeeks.demoUser.v1',
  customJobs: 'jobsforgeeks.customJobs.v1',
  plan: 'jobsforgeeks.demoPlan.v1',
};

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

interface SupabaseJobRow {
  id: string;
  external_id: string | null;
  date_found: string;
  time_found: string;
  posted_date: string;
  company: string;
  role_title: string;
  track: string;
  location: string;
  city: string;
  work_mode: string;
  experience: string;
  experience_level?: string | null;
  salary: string;
  salary_disclosed: boolean;
  source: string;
  match_score: number;
  skills: string[];
  responsibilities: string;
  fit_notes: string;
  job_url: string;
  extra_notes: string;
  is_featured: boolean;
  is_employer_posted: boolean;
}

const VALID_EXPERIENCE_LEVELS = new Set<Exclude<ExperienceLevel, 'All'>>([
  'Fresher',
  'Entry Level',
  'Early Career',
  'Senior',
  'Manager',
]);

export function mapJobRow(row: SupabaseJobRow): Job {
  const expLvl =
    row.experience_level && VALID_EXPERIENCE_LEVELS.has(row.experience_level as Exclude<ExperienceLevel, 'All'>)
      ? (row.experience_level as Exclude<ExperienceLevel, 'All'>)
      : undefined;

  return {
    id: row.external_id || row.id.slice(0, 8),
    dbId: row.id,
    dateFound: row.date_found,
    timeFound: row.time_found,
    postedDate: row.posted_date,
    company: row.company,
    roleTitle: row.role_title,
    track: row.track,
    location: row.location,
    city: row.city,
    workMode: row.work_mode,
    experience: row.experience,
    experienceLevel: expLvl,
    salary: row.salary,
    salaryDisclosed: row.salary_disclosed,
    source: row.source,
    matchScore: Number(row.match_score),
    skills: Array.isArray(row.skills) ? row.skills : [],
    responsibilities: row.responsibilities,
    fitNotes: row.fit_notes,
    jobUrl: row.job_url,
    notes: row.extra_notes,
    isFeatured: row.is_featured,
    isEmployerPosted: row.is_employer_posted,
  };
}

export async function fetchSupabaseJobs(): Promise<Job[] | null> {
  if (!supabase) return null;
  const pageSize = 500;
  const allRows: SupabaseJobRow[] = [];

  for (let offset = 0; offset < 5000; offset += pageSize) {
    const { data, error } = await supabase
      .from('jobs')
      .select('*')
      .eq('is_active', true)
      .order('is_featured', { ascending: false })
      .order('date_found', { ascending: false })
      .order('time_found', { ascending: false })
      .order('match_score', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error || !data) {
      return offset === 0 ? null : allRows.map(mapJobRow);
    }

    const batch = data as SupabaseJobRow[];
    allRows.push(...batch);
    if (batch.length < pageSize) break;
  }

  return allRows.map(mapJobRow);
}

export async function fetchSupabaseProfile(userId: string, email: string): Promise<UserProfile> {
  if (!supabase) {
    return {
      id: userId,
      email,
      fullName: email.split('@')[0],
      plan: 'free',
      profileCompleted: false,
      isDemoUser: false,
    };
  }
  const { data } = await supabase
    .from('profiles')
    .select('full_name, phone, college_name, company_name, experience_years, tech_stack, profile_completed, plan')
    .eq('id', userId)
    .single();
  return {
    id: userId,
    email,
    fullName: data?.full_name || email.split('@')[0],
    phone: data?.phone || '',
    collegeName: data?.college_name || '',
    companyName: data?.company_name || '',
    experienceYears: data?.experience_years || '',
    techStack: Array.isArray(data?.tech_stack) ? data.tech_stack : [],
    profileCompleted: Boolean(data?.profile_completed),
    plan: data?.plan === 'pro' ? 'pro' : 'free',
    isDemoUser: false,
  };
}

export async function updateSupabaseProfileDetails(
  userId: string,
  details: {
    fullName: string;
    phone: string;
    collegeName: string;
    companyName: string;
    experienceYears: string;
    techStack: string[];
  },
): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: details.fullName,
      phone: details.phone,
      college_name: details.collegeName,
      company_name: details.companyName,
      experience_years: details.experienceYears,
      tech_stack: details.techStack,
      profile_completed: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);
  return { error: error ? error.message : null };
}

export async function syncSavedJobToSupabase(userId: string, dbJobId: string, saved: SavedJob | null): Promise<void> {
  if (!supabase) return;
  if (!saved) {
    await supabase.from('saved_jobs').delete().match({ user_id: userId, job_id: dbJobId });
    return;
  }
  await supabase.from('saved_jobs').upsert(
    {
      user_id: userId,
      job_id: dbJobId,
      status: saved.status,
      date_applied: saved.dateApplied || null,
      notes: saved.notes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,job_id' },
  );
}

export async function insertAlertToSupabase(userId: string, alert: JobAlert): Promise<void> {
  if (!supabase) return;
  await supabase.from('job_alerts').insert({
    user_id: userId,
    name: alert.name,
    track: alert.track,
    city: alert.city,
    work_mode: alert.workMode,
    min_score: alert.minScore,
    frequency: alert.frequency,
    is_active: alert.isActive,
  });
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Job, JobAlert, SavedJob, UserProfile } from '../types';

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
  savedJobs: 'launchrole.savedJobs.v1',
  alerts: 'launchrole.alerts.v1',
  user: 'launchrole.demoUser.v1',
  customJobs: 'launchrole.customJobs.v1',
  plan: 'launchrole.demoPlan.v1',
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

export function mapJobRow(row: SupabaseJobRow): Job {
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
  const { data, error } = await supabase
    .from('jobs')
    .select('*')
    .eq('is_active', true)
    .order('is_featured', { ascending: false })
    .order('date_found', { ascending: false })
    .order('match_score', { ascending: false })
    .limit(500);
  if (error || !data) return null;
  return (data as SupabaseJobRow[]).map(mapJobRow);
}

export async function fetchSupabaseProfile(userId: string, email: string): Promise<UserProfile> {
  if (!supabase) {
    return { id: userId, email, fullName: email.split('@')[0], plan: 'free', isDemoUser: false };
  }
  const { data } = await supabase.from('profiles').select('full_name, plan').eq('id', userId).single();
  return {
    id: userId,
    email,
    fullName: data?.full_name || email.split('@')[0],
    plan: data?.plan === 'pro' ? 'pro' : 'free',
    isDemoUser: false,
  };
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

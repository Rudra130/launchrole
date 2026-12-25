import type { Job } from '../types';

export const JOBS_CACHE_KEY = 'jobsforgeeks.jobsCache.v1';

export interface JobsApiPayload {
  jobs: Job[];
  fetchedAt: string;
}

export function readJobsCache(): JobsApiPayload | null {
  try {
    const raw = window.localStorage.getItem(JOBS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as JobsApiPayload;
    if (!Array.isArray(parsed?.jobs)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeJobsCache(payload: JobsApiPayload): void {
  try {
    window.localStorage.setItem(JOBS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches sanitized public job listings strictly from the app's own backend (/api/jobs).
 * Google Sheet URLs, IDs, and private columns are never exposed to the browser.
 */
export async function fetchJobsFromApi(forceRefresh = false): Promise<JobsApiPayload> {
  const endpoint = forceRefresh ? '/api/jobs?refresh=1' : '/api/jobs';
  const res = await fetch(endpoint, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Unable to load jobs right now. Please try again.');
  }
  const data = (await res.json()) as JobsApiPayload;
  if (!Array.isArray(data?.jobs) || data.jobs.length === 0) {
    throw new Error('No job listings are available right now.');
  }
  writeJobsCache(data);
  return data;
}

import type { IncomingMessage, ServerResponse } from 'node:http';

export interface PublicJob {
  id: string;
  dateFound: string;
  timeFound: string;
  postedDate: string;
  company: string;
  roleTitle: string;
  track: string;
  location: string;
  city: string;
  workMode: string;
  experience: string;
  experienceLevel: 'Fresher' | 'Entry Level' | 'Early Career' | 'Senior' | 'Manager';
  salary: string;
  salaryDisclosed: boolean;
  source: string;
  matchScore: number;
  skills: string[];
  responsibilities: string;
  fitNotes: string;
  jobUrl: string;
  notes: string;
  isFeatured: boolean;
  isEmployerPosted: boolean;
}

const CACHE_TTL_MS = 60_000;
const MIN_REFRESH_COOLDOWN_MS = 10_000;
const DEFAULT_MAX_JOB_AGE_DAYS = 14;

let cachedPayload: { jobs: PublicJob[]; fetchedAt: string; fetchedMs: number } | null = null;
let inFlight: Promise<{ jobs: PublicJob[]; fetchedAt: string; fetchedMs: number }> | null = null;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }

  return rows;
}

function normalizeJobUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (
        lower.startsWith('utm_') ||
        lower === 'fbclid' ||
        lower === 'gclid' ||
        lower === 'ref' ||
        lower === 'src'
      ) {
        parsed.searchParams.delete(key);
      }
    }
    const str = parsed.toString();
    return str.length > 1 && str.endsWith('/') ? str.slice(0, -1) : str;
  } catch {
    return null;
  }
}

function padTimeFound(raw: string): string {
  const match = (raw || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '12:00';
}

function normalizePostedDate(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return 'Active / Recent';
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    const dt = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  return s;
}

function deriveCity(location: string): string {
  const loc = (location || '').trim();
  if (!loc) return 'India';
  if (/remote/i.test(loc)) return 'Remote';
  const primary = loc.split(/[,(/]/)[0].trim();
  if (/bangalore/i.test(primary)) return 'Bengaluru';
  if (/gurgaon/i.test(primary)) return 'Gurugram';
  return primary || 'India';
}

function splitSkills(raw: string): string[] {
  const out: string[] = [];
  let buf = '';
  let depth = 0;
  for (const ch of raw || '') {
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    if (ch === ',' && depth === 0) {
      if (buf.trim()) out.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.slice(0, 16);
}

function inferExperienceLevel(
  experience: string,
  roleTitle: string,
): PublicJob['experienceLevel'] {
  const exp = (experience || '').toLowerCase();
  const title = (roleTitle || '').toLowerCase();

  if (
    /\b(engineering manager|product manager|delivery manager|program manager|project manager|manager|director|vp |vice president|head of)\b/.test(
      title,
    ) ||
    /\b(manager|director|head of)\b/.test(exp)
  ) {
    return 'Manager';
  }

  const m = exp.match(/(\d+)\s*(?:\+|to|-|–)\s*(\d+)?/);
  const minYears = m ? Number(m[1]) : null;

  if (
    /\b(senior|sr\.?|staff|principal|architect|tech lead|lead engineer)\b/.test(title) ||
    (minYears !== null && minYears >= 5)
  ) {
    return 'Senior';
  }

  if (
    /\b(early career|mid[- ]?level|sde[- ]?2|sde[- ]?ii)\b/.test(`${exp} ${title}`) ||
    (minYears !== null && minYears >= 2 && minYears <= 4) ||
    (minYears === 1 && !exp.includes('0-1') && !exp.includes('0 - 1'))
  ) {
    return 'Early Career';
  }

  if (
    /\b(fresher|fresh grad|intern|internship|apprentice|trainee|new grad|graduate|student|2025|2026|no experience|0 yoe|passout|batch)\b/.test(
      `${exp} ${title}`,
    )
  ) {
    return 'Fresher';
  }

  return 'Entry Level';
}

function findColumn(headers: string[], ...candidates: string[]): number {
  const normalized = headers.map((h) => (h || '').trim().toLowerCase().replace(/\s+/g, ' '));
  for (const cand of candidates) {
    const idx = normalized.indexOf(cand.toLowerCase());
    if (idx !== -1) return idx;
  }
  for (const cand of candidates) {
    const partial = normalized.findIndex((h) => h.includes(cand.toLowerCase()));
    if (partial !== -1) return partial;
  }
  return -1;
}

function isFreshJob(postedDate: string, dateFound: string, maxAgeDays: number): boolean {
  const cutoffMs = Date.now() - maxAgeDays * 86400000;
  if (/^\d{4}-\d{2}-\d{2}$/.test(postedDate)) {
    const postedMs = Date.parse(`${postedDate}T23:59:59Z`);
    if (!Number.isNaN(postedMs) && postedMs < cutoffMs) {
      return false;
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateFound)) {
    const foundMs = Date.parse(`${dateFound}T23:59:59Z`);
    if (!Number.isNaN(foundMs) && foundMs < cutoffMs) {
      return false;
    }
  }
  return true;
}

function numericJobSeq(id: string): number {
  const m = (id || '').match(/(\d+)$/);
  return m ? Number(m[1]) : 0;
}

function sortJobsLatestFirst(list: PublicJob[]): PublicJob[] {
  return [...list].sort((a, b) => {
    const foundCmp = `${b.dateFound} ${b.timeFound}`.localeCompare(`${a.dateFound} ${a.timeFound}`);
    if (foundCmp !== 0) return foundCmp;

    const aIso = /^\d{4}-\d{2}-\d{2}$/.test(a.postedDate) ? a.postedDate : '';
    const bIso = /^\d{4}-\d{2}-\d{2}$/.test(b.postedDate) ? b.postedDate : '';
    if (bIso !== aIso) return bIso.localeCompare(aIso);

    return numericJobSeq(b.id) - numericJobSeq(a.id);
  });
}

function mapCsvToPublicJobs(
  csvText: string,
  includeFitNotes: boolean,
  maxAgeDays: number,
): PublicJob[] {
  const table = parseCsv(csvText);
  if (table.length < 2) return [];

  const headers = table[0];
  const col = {
    id: findColumn(headers, 'id'),
    dateFound: findColumn(headers, 'date found (ist)', 'date found'),
    timeFound: findColumn(headers, 'time found (ist)', 'time found'),
    postedDate: findColumn(headers, 'posted date'),
    company: findColumn(headers, 'company'),
    roleTitle: findColumn(headers, 'role title', 'job title', 'title'),
    track: findColumn(headers, 'track', 'category'),
    location: findColumn(headers, 'location'),
    workMode: findColumn(headers, 'work mode', 'mode'),
    experience: findColumn(headers, 'experience required', 'experience'),
    salary: findColumn(headers, 'salary / compensation', 'salary', 'compensation'),
    source: findColumn(headers, 'source'),
    matchScore: findColumn(headers, 'match score', 'score'),
    skills: findColumn(headers, 'matching skills', 'skills'),
    responsibilities: findColumn(headers, 'key responsibilities & requirements', 'responsibilities', 'description'),
    fitNotes: findColumn(headers, 'why it fits', 'fit notes'),
    jobUrl: findColumn(headers, 'job url', 'apply url', 'url'),
    status: findColumn(headers, 'status'),
    notes: findColumn(headers, 'follow-up / notes', 'extra notes', 'notes'),
  };

  if (col.company === -1 || col.roleTitle === -1 || col.jobUrl === -1) {
    throw new Error('Upstream schema mismatch');
  }

  const get = (r: string[], idx: number) => (idx >= 0 && idx < r.length ? r[idx].trim() : '');
  const seenUrls = new Set<string>();
  const jobs: PublicJob[] = [];

  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const company = get(r, col.company);
    const roleTitle = get(r, col.roleTitle);
    const jobUrl = normalizeJobUrl(get(r, col.jobUrl));
    if (!company || !roleTitle || !jobUrl) continue;

    const status = get(r, col.status).toLowerCase();
    if (status === 'skipped' || status === 'closed' || status === 'expired') continue;

    if (seenUrls.has(jobUrl)) continue;
    seenUrls.add(jobUrl);

    const location = get(r, col.location) || 'India';
    const experience = get(r, col.experience) || 'Not Specified';
    const salary = get(r, col.salary) || 'Not Disclosed';
    const rawScore = Number.parseFloat(get(r, col.matchScore));
    const dateRaw = get(r, col.dateFound);
    const dateFound = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw)
      ? dateRaw
      : new Date().toISOString().slice(0, 10);
    const postedDate = normalizePostedDate(get(r, col.postedDate));

    if (!isFreshJob(postedDate, dateFound, maxAgeDays)) continue;

    jobs.push({
      id: get(r, col.id) || `JOB-${String(i).padStart(3, '0')}`,
      dateFound,
      timeFound: padTimeFound(get(r, col.timeFound)),
      postedDate,
      company,
      roleTitle,
      track: get(r, col.track) || 'Full-Stack / SDE-1',
      location,
      city: deriveCity(location),
      workMode: get(r, col.workMode) || 'Not Specified',
      experience,
      experienceLevel: inferExperienceLevel(experience, roleTitle),
      salary,
      salaryDisclosed: Boolean(salary) && !/not disclosed|tbd|^n\/?a$/i.test(salary),
      source: get(r, col.source) || 'Career Page',
      matchScore: Number.isFinite(rawScore) ? Math.max(0, Math.min(10, rawScore)) : 8.5,
      skills: splitSkills(get(r, col.skills)),
      responsibilities: get(r, col.responsibilities),
      fitNotes: includeFitNotes ? get(r, col.fitNotes) : '',
      jobUrl,
      notes: get(r, col.notes),
      isFeatured: false,
      isEmployerPosted: false,
    });
  }

  return sortJobsLatestFirst(jobs);
}

export async function getSanitizedJobs(forceRefresh = false): Promise<{
  jobs: PublicJob[];
  fetchedAt: string;
}> {
  const now = Date.now();
  if (cachedPayload) {
    const age = now - cachedPayload.fetchedMs;
    if (!forceRefresh && age < CACHE_TTL_MS) {
      return { jobs: cachedPayload.jobs, fetchedAt: cachedPayload.fetchedAt };
    }
    if (forceRefresh && age < MIN_REFRESH_COOLDOWN_MS) {
      return { jobs: cachedPayload.jobs, fetchedAt: cachedPayload.fetchedAt };
    }
  }

  if (inFlight) {
    const res = await inFlight;
    return { jobs: res.jobs, fetchedAt: res.fetchedAt };
  }

  const sheetId = (process.env.GOOGLE_SHEET_ID || '').trim();
  const csvOverride = (process.env.GOOGLE_SHEET_CSV_URL || '').trim();
  const tabName = (process.env.GOOGLE_SHEET_TAB || 'Matches').trim();
  const includeFitNotes = (process.env.SYNC_INCLUDE_FIT_NOTES || '').trim().toLowerCase() === 'true';
  const parsedMaxAge = Number.parseInt(process.env.MAX_JOB_AGE_DAYS || '', 10);
  const maxAgeDays =
    Number.isFinite(parsedMaxAge) && parsedMaxAge > 0 ? parsedMaxAge : DEFAULT_MAX_JOB_AGE_DAYS;

  if (!sheetId && !csvOverride) {
    throw new Error('Server data source is not configured');
  }

  const upstreamUrl =
    csvOverride ||
    `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;

  inFlight = (async () => {
    const res = await fetch(upstreamUrl, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    const jobs = mapCsvToPublicJobs(await res.text(), includeFitNotes, maxAgeDays);
    if (jobs.length === 0) {
      throw new Error('Upstream returned zero valid rows');
    }
    const payload = {
      jobs,
      fetchedAt: new Date().toISOString(),
      fetchedMs: Date.now(),
    };
    cachedPayload = payload;
    return payload;
  })();

  try {
    const result = await inFlight;
    return { jobs: result.jobs, fetchedAt: result.fetchedAt };
  } finally {
    inFlight = null;
  }
}

export async function handleJobsApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options?: { isProd?: boolean },
): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Cache-Control',
    options?.isProd ? 'public, s-maxage=60, stale-while-revalidate=30' : 'no-store',
  );

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const reqUrl = new URL(req.url || '/api/jobs', 'http://localhost');
  const forceRefresh = reqUrl.searchParams.get('refresh') === '1';

  try {
    const payload = await getSanitizedJobs(forceRefresh);
    res.statusCode = 200;
    res.end(JSON.stringify(payload));
  } catch (err) {
    // Log detailed reason server-side only; never expose upstream URLs/IDs to client.
    console.error('[api/jobs] sync error:', err instanceof Error ? err.message : err);
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'Unable to load jobs right now. Please try again.' }));
  }
}

import type { ExperienceLevel, Job } from '../types';

export function safeExternalUrl(url: string): string {
  const trimmed = (url || '').trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

export function companyInitials(company: string): string {
  const words = (company || '?')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function formatScore(score: number): string {
  return Number.isFinite(score) ? score.toFixed(1) : '8.5';
}

export function trackShortLabel(track: string): string {
  if (track.includes('GenAI')) return 'GenAI / AI';
  if (track.includes('Java')) return 'Java / Spring';
  if (track.includes('Full-Stack')) return 'Full-Stack / SDE-1';
  if (track.includes('Python')) return 'Backend (Python)';
  return track;
}

export function inferExperienceLevel(
  experience: string,
  roleTitle = '',
): Exclude<ExperienceLevel, 'All'> {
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

  const rangeMatch = exp.match(/(\d+)\s*(?:\+|to|-|–)\s*(\d+)?/);
  const minYears = rangeMatch ? Number(rangeMatch[1]) : null;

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

export function resolveJobExperienceLevel(job: Pick<Job, 'experience' | 'roleTitle' | 'experienceLevel'>): Exclude<ExperienceLevel, 'All'> {
  return job.experienceLevel || inferExperienceLevel(job.experience, job.roleTitle);
}

export function splitIntoBullets(text: string): string[] {
  const cleaned = (text || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const chunks: string[] = [];
  for (const line of cleaned.split('\n')) {
    const trimmedLine = line.trim().replace(/^[•\-*]\s+/, '');
    if (!trimmedLine) continue;

    // Split on semicolons first, then sentence boundaries followed by a capital letter
    // while avoiding common abbreviations (Pvt., Ltd., Inc., Dr., Mr., e.g., i.e.)
    const semiParts = trimmedLine.split(/\s*;\s+/);
    for (const part of semiParts) {
      const sentences = part.split(/(?<!\b(?:Pvt|Ltd|Inc|Dr|Mr|Ms|Sr|Jr|St|Co|e\.g|i\.e|vs))\.\s+(?=[A-Z0-9])/);
      for (const s of sentences) {
        const item = s.trim();
        if (!item) continue;
        const capitalized = item[0].toUpperCase() + item.slice(1);
        chunks.push(capitalized);
      }
    }
  }

  return chunks;
}

export function exportJobsToCsv(jobs: Job[], filename = 'jobsforgeeks-jobs.csv'): void {
  const headers = [
    'ID',
    'Company',
    'Role Title',
    'Track',
    'Location',
    'Work Mode',
    'Experience',
    'Salary',
    'Source',
    'Match Score',
    'Skills',
    'Job URL',
    'Date Found (IST)',
  ];
  const escapeCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = jobs.map((j) =>
    [
      j.id,
      j.company,
      j.roleTitle,
      j.track,
      j.location,
      j.workMode,
      j.experience,
      j.salary,
      j.source,
      j.matchScore,
      j.skills.join(', '),
      j.jobUrl,
      j.dateFound,
    ]
      .map(escapeCell)
      .join(','),
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function enableDialogLightDismissFallback(dialog: HTMLDialogElement | null): (() => void) | undefined {
  if (!dialog) return undefined;
  if ('closedBy' in HTMLDialogElement.prototype) return undefined;

  let pressedOutside = false;
  const isOutside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  const onDown = (e: PointerEvent) => {
    pressedOutside = isOutside(e);
  };
  const onUp = (e: PointerEvent) => {
    if (pressedOutside && isOutside(e)) {
      dialog.close();
    }
    pressedOutside = false;
  };
  dialog.addEventListener('pointerdown', onDown);
  dialog.addEventListener('pointerup', onUp);
  return () => {
    dialog.removeEventListener('pointerdown', onDown);
    dialog.removeEventListener('pointerup', onUp);
  };
}

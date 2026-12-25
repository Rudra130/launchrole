import type { Job } from '../types';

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

export function exportJobsToCsv(jobs: Job[], filename = 'launchrole-jobs.csv'): void {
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

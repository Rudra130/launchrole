import { useState } from 'react';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import type { ApplicationStatus, Job, JobAlert, SavedJob, UserPlan } from '../types';
import { exportJobsToCsv, safeExternalUrl } from '../utils/format';

interface TrackerViewProps {
  jobs: Job[];
  savedJobs: Record<string, SavedJob>;
  alerts: JobAlert[];
  plan: UserPlan;
  onOpenDetail: (job: Job) => void;
  onUpdateSaved: (jobId: string, patch: Partial<SavedJob>) => void;
  onRemoveSaved: (jobId: string) => void;
  onDeleteAlert: (alertId: string) => void;
  onToggleAlert: (alertId: string) => void;
  onGoPricing: () => void;
  onGoExplore: () => void;
}

const STATUS_OPTIONS: ApplicationStatus[] = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'];

export function TrackerView({
  jobs,
  savedJobs,
  alerts,
  plan,
  onOpenDetail,
  onUpdateSaved,
  onRemoveSaved,
  onDeleteAlert,
  onToggleAlert,
  onGoPricing,
  onGoExplore,
}: TrackerViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ApplicationStatus>('All');

  const trackedEntries = Object.values(savedJobs)
    .map((s) => {
      const job = jobs.find((j) => j.id === s.jobId);
      return job ? { job, saved: s } : null;
    })
    .filter((entry): entry is { job: Job; saved: SavedJob } => entry !== null)
    .sort((a, b) => b.saved.updatedAt.localeCompare(a.saved.updatedAt));

  const visibleEntries =
    statusFilter === 'All'
      ? trackedEntries
      : trackedEntries.filter((e) => e.saved.status === statusFilter);

  const countByStatus = (st: ApplicationStatus) =>
    trackedEntries.filter((e) => e.saved.status === st).length;

  return (
    <section className="container page-section">
      <div className="page-header">
        <div>
          <h1>Saved</h1>
          <p>
            {trackedEntries.length} saved roles
            {plan === 'free' ? ` (${trackedEntries.length}/5 on Free)` : ''}.
          </p>
        </div>

        <div className="results-meta-actions">
          {plan === 'pro' ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={trackedEntries.length === 0}
              onClick={() => exportJobsToCsv(trackedEntries.map((e) => e.job), 'jobsforgeeks-saved.csv')}
            >
              Export CSV
            </button>
          ) : (
            <button type="button" className="text-link-btn" onClick={onGoPricing}>
              Upgrade for unlimited &amp; CSV
            </button>
          )}
        </div>
      </div>

      <div className="summary-grid">
        <div className="summary-card">
          <div className="summary-label">Total saved</div>
          <div className="summary-value">{trackedEntries.length}</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Applied</div>
          <div className="summary-value">{countByStatus('Applied')}</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Interviewing</div>
          <div className="summary-value">{countByStatus('Interviewing')}</div>
        </div>
        <div className="summary-card">
          <div className="summary-label">Offers</div>
          <div className="summary-value">{countByStatus('Offer')}</div>
        </div>
      </div>

      <div className="track-tabs" style={{ marginBlockEnd: '1rem' }}>
        {(['All', ...STATUS_OPTIONS] as const).map((st) => (
          <button
            key={st}
            type="button"
            className="tab-chip"
            aria-pressed={statusFilter === st}
            onClick={() => setStatusFilter(st)}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="board-frame">
        {visibleEntries.length === 0 ? (
          <div className="empty-state">
            <h2>No saved roles here</h2>
            <p>Bookmark roles from the jobs list to keep track of your applications.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onGoExplore}>
              Browse jobs
            </button>
          </div>
        ) : (
          <div className="job-list">
            {visibleEntries.map(({ job, saved }) => (
              <div key={job.id} className="tracker-row">
                <div>
                  <button
                    type="button"
                    className="tracker-title-btn"
                    onClick={() => onOpenDetail(job)}
                  >
                    {job.roleTitle}
                  </button>
                  <div className="tracker-meta">
                    {job.company} · {job.location}
                    {job.salaryDisclosed ? ` · ${job.salary.split('(')[0].trim()}` : ''}
                  </div>
                </div>

                <div>
                  <label htmlFor={`status-${job.id}`} className="visually-hidden">
                    Status for {job.roleTitle}
                  </label>
                  <select
                    id={`status-${job.id}`}
                    className="filter-select"
                    style={{ width: '100%' }}
                    value={saved.status}
                    onChange={(e) => {
                      const next = e.target.value as ApplicationStatus;
                      onUpdateSaved(job.id, {
                        status: next,
                        dateApplied:
                          next === 'Applied' && !saved.dateApplied
                            ? new Date().toISOString().slice(0, 10)
                            : saved.dateApplied,
                      });
                    }}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`notes-${job.id}`} className="visually-hidden">
                    Notes for {job.roleTitle}
                  </label>
                  <input
                    id={`notes-${job.id}`}
                    type="text"
                    className="notes-input"
                    placeholder="Notes..."
                    value={saved.notes}
                    onChange={(e) => onUpdateSaved(job.id, { notes: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <a
                    href={safeExternalUrl(job.jobUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="save-icon-btn"
                    aria-label={`Apply to ${job.roleTitle}`}
                  >
                    <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    className="save-icon-btn"
                    aria-label={`Remove ${job.roleTitle}`}
                    onClick={() => onRemoveSaved(job.id)}
                  >
                    <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="alerts-block">
        <div className="alerts-header">
          <h2>Alerts</h2>
          <button type="button" className="text-link-btn" onClick={onGoExplore}>
            + Create from filters
          </button>
        </div>

        {alerts.length === 0 ? (
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
            No saved alerts yet. Save any filter combination from the jobs page.
          </p>
        ) : (
          <div>
            {alerts.map((alert) => (
              <div key={alert.id} className="alert-row">
                <div>
                  <span style={{ fontWeight: 500 }}>{alert.name}</span>
                  <span style={{ color: 'var(--ink-muted)', marginInlineStart: '0.5rem', fontSize: '0.82rem' }}>
                    {alert.workMode} · {alert.frequency}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => onToggleAlert(alert.id)}
                  >
                    {alert.isActive ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="save-icon-btn"
                    aria-label={`Delete alert ${alert.name}`}
                    onClick={() => onDeleteAlert(alert.id)}
                  >
                    <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

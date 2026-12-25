import { useEffect, useRef } from 'react';
import { ArrowUpRight, Bookmark, X } from 'lucide-react';
import type { ApplicationStatus, Job, SavedJob } from '../types';
import {
  enableDialogLightDismissFallback,
  safeExternalUrl,
  splitIntoBullets,
} from '../utils/format';

interface JobDetailModalProps {
  job: Job | null;
  saved?: SavedJob;
  onClose: () => void;
  onToggleSave: (job: Job) => void;
  onUpdateSaved: (jobId: string, patch: Partial<SavedJob>) => void;
}

const STATUSES: ApplicationStatus[] = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'];

export function JobDetailModal({
  job,
  saved,
  onClose,
  onToggleSave,
  onUpdateSaved,
}: JobDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (job) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [job]);

  useEffect(() => {
    return enableDialogLightDismissFallback(dialogRef.current);
  }, []);

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onClose();
  };

  const externalHref = job ? safeExternalUrl(job.jobUrl) : '#';

  return (
    <dialog
      ref={dialogRef}
      id="job-detail-dialog"
      aria-labelledby="job-detail-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {job && (
        <>
          <div className="dialog-header">
            <div>
              <h1 id="job-detail-title" className="dialog-title">
                {job.roleTitle}
              </h1>
              <p className="dialog-subtitle">
                {job.company} · {job.track}
              </p>
            </div>
            <button
              type="button"
              className="dialog-close"
              aria-label="Close job details"
              onClick={() => dialogRef.current?.close()}
            >
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="dialog-body">
            <div className="detail-meta-grid">
              <div>
                <div className="detail-meta-label">Location</div>
                <div>{job.location} ({job.workMode})</div>
              </div>
              <div>
                <div className="detail-meta-label">Experience</div>
                <div>{job.experience}</div>
              </div>
              <div>
                <div className="detail-meta-label">Compensation</div>
                <div className="tabular" style={{ fontWeight: 600, color: job.salaryDisclosed ? 'var(--positive)' : 'var(--ink-secondary)' }}>
                  {job.salary}
                </div>
              </div>
              <div>
                <div className="detail-meta-label">Source</div>
                <div>{job.source}</div>
              </div>
            </div>

            {job.skills.length > 0 && (
              <div className="detail-block">
                <h2>Skills</h2>
                <div className="skills-row">
                  {job.skills.map((skill) => (
                    <span key={skill} className="skill-chip">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {job.responsibilities && (
              <div className="detail-block">
                <h2>Role details</h2>
                <ul className="detail-bullet-list">
                  {splitIntoBullets(job.responsibilities).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {job.fitNotes && (
              <div className="detail-block">
                <h2>Interview &amp; application notes</h2>
                <ul className="detail-bullet-list">
                  {splitIntoBullets(job.fitNotes).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {job.notes && (
              <div className="detail-block">
                <h2>Extra info</h2>
                <ul className="detail-bullet-list">
                  {splitIntoBullets(job.notes).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {saved && (
              <div className="detail-block" style={{ paddingBlockStart: '1rem', borderBlockStart: '1px solid var(--border-subtle)' }}>
                <h2>Your application status</h2>
                <div className="form-grid-2" style={{ marginBlockStart: '0.5rem' }}>
                  <div className="form-group" style={{ marginBlockEnd: 0 }}>
                    <label htmlFor="modal-status-select">Status</label>
                    <select
                      id="modal-status-select"
                      className="form-input"
                      value={saved.status}
                      onChange={(e) => {
                        const status = e.target.value as ApplicationStatus;
                        onUpdateSaved(job.id, {
                          status,
                          dateApplied:
                            status === 'Applied' && !saved.dateApplied
                              ? new Date().toISOString().slice(0, 10)
                              : saved.dateApplied,
                        });
                      }}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBlockEnd: 0 }}>
                    <label htmlFor="modal-applied-date">Date applied</label>
                    <input
                      id="modal-applied-date"
                      type="date"
                      className="form-input"
                      value={saved.dateApplied}
                      onChange={(e) => onUpdateSaved(job.id, { dateApplied: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group" style={{ marginBlockStart: '0.75rem', marginBlockEnd: 0 }}>
                  <label htmlFor="modal-tracker-notes">Notes</label>
                  <textarea
                    id="modal-tracker-notes"
                    className="form-textarea"
                    style={{ minBlockSize: '68px' }}
                    placeholder="Referral, assessment deadline, follow-up..."
                    value={saved.notes}
                    onChange={(e) => onUpdateSaved(job.id, { notes: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="dialog-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onToggleSave(job)}
            >
              <Bookmark
                size={15}
                strokeWidth={1.75}
                fill={saved ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              {saved ? 'Saved' : 'Save job'}
            </button>

            <a
              href={externalHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              Apply
              <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>
        </>
      )}
    </dialog>
  );
}

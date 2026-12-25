import { Bookmark } from 'lucide-react';
import type { Job, SavedJob } from '../types';
import { companyInitials, resolveJobExperienceLevel, trackShortLabel } from '../utils/format';

interface JobCardProps {
  job: Job;
  saved?: SavedJob;
  onOpenDetail: (job: Job) => void;
  onToggleSave: (job: Job) => void;
}

export function JobCard({ job, saved, onOpenDetail, onToggleSave }: JobCardProps) {
  const isSaved = Boolean(saved);
  const expLevel = resolveJobExperienceLevel(job);

  const displayDate = /^\d{4}-\d{2}-\d{2}$/.test(job.postedDate)
    ? job.postedDate.slice(5)
    : `${job.dateFound.slice(5)} · ${job.timeFound}`;

  return (
    <article className={`job-row ${job.isFeatured ? 'job-row-featured' : ''}`}>
      <div className="company-mark" aria-hidden="true">
        {companyInitials(job.company)}
      </div>

      <div className="job-row-main">
        <div className="job-row-title-line">
          <button
            type="button"
            className="job-row-title"
            onClick={() => onOpenDetail(job)}
          >
            {job.roleTitle}
          </button>
          <span className="exp-pill">{expLevel}</span>
          {job.isFeatured && <span className="featured-label">Featured</span>}
          {saved && saved.status !== 'Saved' && (
            <span className="saved-status-label">{saved.status}</span>
          )}
        </div>

        <div className="job-row-sub">
          <span className="job-company-name">{job.company}</span>
          <span className="sep" aria-hidden="true">·</span>
          <span>{job.location}</span>
          {job.workMode !== 'Not Specified' && (
            <>
              <span className="sep" aria-hidden="true">·</span>
              <span>{job.workMode}</span>
            </>
          )}
          <span className="sep" aria-hidden="true">·</span>
          <span>{trackShortLabel(job.track)}</span>
        </div>
      </div>

      <div className="job-row-right">
        {job.salaryDisclosed ? (
          <div className="job-salary">{job.salary.split('(')[0].trim()}</div>
        ) : (
          <div className="job-date">{job.source}</div>
        )}
        <div className="job-date">
          {job.salaryDisclosed ? `${job.source} · ` : ''}
          {displayDate}
        </div>
      </div>

      <button
        type="button"
        className="save-icon-btn"
        aria-pressed={isSaved}
        aria-label={isSaved ? `Remove ${job.roleTitle} from saved` : `Save ${job.roleTitle}`}
        onClick={() => onToggleSave(job)}
      >
        <Bookmark
          size={16}
          strokeWidth={1.75}
          fill={isSaved ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>
    </article>
  );
}

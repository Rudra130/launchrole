import { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Job } from '../types';

interface PostJobViewProps {
  onJobCreated: (job: Job) => void;
  onGoExplore: () => void;
}

const TRACK_OPTIONS = [
  'GenAI / Agentic AI',
  'Java / Spring Boot',
  'Full-Stack / SDE-1',
  'Backend (Python)',
];

const WORK_MODES = ['Remote', 'Hybrid', 'On-site'];

const EXPERIENCE_PRESETS = [
  'Fresher (0 yrs)',
  'Entry Level (0–2 yrs)',
  'Early Career (2–4 yrs)',
  'Senior (5–8 yrs)',
  'Manager (8+ yrs)',
];

export function PostJobView({ onJobCreated, onGoExplore }: PostJobViewProps) {
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [track, setTrack] = useState(TRACK_OPTIONS[1]);
  const [workMode, setWorkMode] = useState(WORK_MODES[0]);
  const [location, setLocation] = useState('Remote - India');
  const [experience, setExperience] = useState(EXPERIENCE_PRESETS[1]);
  const [salary, setSalary] = useState('');
  const [skills, setSkills] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [pkg, setPkg] = useState<'standard' | 'featured'>('featured');
  const [submitting, setSubmitting] = useState(false);
  const [submittedJob, setSubmittedJob] = useState<Job | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    const today = new Date();
    const skillArr = skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('employer_submissions').insert({
          company: company.trim(),
          role_title: roleTitle.trim(),
          track,
          location: location.trim(),
          work_mode: workMode,
          experience: experience.trim(),
          salary: salary.trim() || 'Not Disclosed',
          skills: skillArr,
          responsibilities: responsibilities.trim(),
          apply_url: applyUrl.trim(),
          contact_email: contactEmail.trim(),
          package: pkg,
          payment_status: pkg === 'featured' ? 'pending' : 'not_required',
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
      }

      const newJob: Job = {
        id: `EMP-${Date.now().toString().slice(-5)}`,
        dateFound: today.toISOString().slice(0, 10),
        timeFound: today.toTimeString().slice(0, 5),
        postedDate: 'Just posted',
        company: company.trim(),
        roleTitle: roleTitle.trim(),
        track,
        location: location.trim(),
        city: location.toLowerCase().includes('remote') ? 'Remote' : location.split(',')[0].trim(),
        workMode,
        experience: experience.trim(),
        salary: salary.trim() || 'Not Disclosed',
        salaryDisclosed: Boolean(salary.trim()),
        source: 'Direct',
        matchScore: pkg === 'featured' ? 9.8 : 9.2,
        skills: skillArr,
        responsibilities: responsibilities.trim(),
        fitNotes: 'Posted directly by the hiring team.',
        jobUrl: applyUrl.trim(),
        notes: '',
        isFeatured: pkg === 'featured',
        isEmployerPosted: true,
      };

      onJobCreated(newJob);
      setSubmittedJob(newJob);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedJob) {
    return (
      <section className="container page-section">
      <div className="board-frame">
        <div className="empty-state" style={{ maxInlineSize: '520px', marginInline: 'auto' }}>
          <h2>Listing submitted</h2>
          <p>
            <strong>{submittedJob.roleTitle}</strong> at {submittedJob.company}{' '}
            {isSupabaseConfigured
              ? 'has been saved for review.'
              : 'is now visible in your local job list.'}
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={onGoExplore}>
              View jobs
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSubmittedJob(null)}>
              Post another
            </button>
          </div>
        </div>
      </div>
      </section>
    );
  }

  return (
    <section className="container page-section">
      <div className="page-header">
        <div>
          <h1>Post a job</h1>
          <p>Reach freshers, entry-level, early-career, senior engineers, and managers on jobsforgeeks.in.</p>
        </div>
      </div>

      <form className="form-card" onSubmit={handleSubmit} aria-labelledby="post-form-heading">
        <h2 id="post-form-heading" className="visually-hidden">Job submission form</h2>

        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="emp-company">Company</label>
            <input
              id="emp-company"
              name="company"
              type="text"
              className="form-input"
              required
              placeholder="Acme Labs"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="emp-role">Role title</label>
            <input
              id="emp-role"
              name="roleTitle"
              type="text"
              className="form-input"
              required
              placeholder="SDE-1 (Java)"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
            />
          </div>
        </div>

        <fieldset className="form-fieldset">
          <legend>Track</legend>
          <div className="radio-line">
            {TRACK_OPTIONS.map((t) => (
              <label key={t} className="radio-opt">
                <input
                  type="radio"
                  name="track"
                  value={t}
                  checked={track === t}
                  onChange={() => setTrack(t)}
                />
                {t}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="form-fieldset">
          <legend>Work mode</legend>
          <div className="radio-line">
            {WORK_MODES.map((m) => (
              <label key={m} className="radio-opt">
                <input
                  type="radio"
                  name="workMode"
                  value={m}
                  checked={workMode === m}
                  onChange={() => setWorkMode(m)}
                />
                {m}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="emp-location">Location</label>
            <input
              id="emp-location"
              name="location"
              type="text"
              className="form-input"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="emp-exp">Experience level</label>
            <input
              id="emp-exp"
              name="experience"
              list="emp-exp-presets"
              type="text"
              className="form-input"
              required
              placeholder="e.g. Senior (5–8 yrs)"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
            />
            <datalist id="emp-exp-presets">
              {EXPERIENCE_PRESETS.map((preset) => (
                <option key={preset} value={preset} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="emp-salary">Salary (optional)</label>
            <input
              id="emp-salary"
              name="salary"
              type="text"
              className="form-input"
              placeholder="₹8L–₹14L/yr"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="emp-skills">Skills (comma-separated)</label>
            <input
              id="emp-skills"
              name="skills"
              type="text"
              className="form-input"
              required
              placeholder="Java, Spring Boot, SQL"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="emp-desc">Description</label>
          <textarea
            id="emp-desc"
            name="responsibilities"
            className="form-textarea"
            required
            minLength={25}
            placeholder="Role summary, requirements, and interview process..."
            value={responsibilities}
            onChange={(e) => setResponsibilities(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="emp-url">Application URL</label>
            <input
              id="emp-url"
              name="applyUrl"
              type="url"
              className="form-input"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              placeholder="https://..."
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="emp-email">Contact email</label>
            <input
              id="emp-email"
              name="contactEmail"
              type="email"
              className="form-input"
              autoComplete="email"
              required
              placeholder="hiring@company.com"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
            />
          </div>
        </div>

        <fieldset className="form-fieldset">
          <legend>Listing type</legend>
          <label className="pkg-option">
            <input
              type="radio"
              name="pkg"
              value="featured"
              checked={pkg === 'featured'}
              onChange={() => setPkg('featured')}
            />
            <div>
              <div style={{ fontWeight: 500 }}>Featured — ₹999 / 30 days</div>
              <div className="form-hint">Pinned at top of results and included in candidate alerts.</div>
            </div>
          </label>

          <label className="pkg-option">
            <input
              type="radio"
              name="pkg"
              value="standard"
              checked={pkg === 'standard'}
              onChange={() => setPkg('standard')}
            />
            <div>
              <div style={{ fontWeight: 500 }}>Standard — Free</div>
              <div className="form-hint">Added to the chronological feed after review.</div>
            </div>
          </label>
        </fieldset>

        {errorMsg && (
          <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBlockEnd: '0.75rem' }}>
            {errorMsg}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
          {submitting
            ? 'Submitting...'
            : pkg === 'featured'
              ? 'Submit featured job (₹999)'
              : 'Submit free listing'}
        </button>
      </form>
    </section>
  );
}

import { Eye, Send } from 'lucide-react';
import type { Job } from '../types';
import { companyInitials } from '../utils/format';

interface AggregatorHighlightsProps {
  featuredJob?: Job;
  totalRoles: number;
  sourceCount: number;
  onSelectJob?: (job: Job) => void;
  onExploreClick: () => void;
}

interface PortalTile {
  id: string;
  label: string;
  mark: string;
  bg: string;
  fg: string;
  serif?: boolean;
  italic?: boolean;
  accentDot?: boolean;
}

const PORTAL_TILES: PortalTile[] = [
  { id: 'greenhouse', label: 'Greenhouse', mark: 'g', bg: '#15a370', fg: '#ffffff' },
  { id: 'ashby', label: 'Ashby', mark: 'A', bg: '#3f3cbb', fg: '#ffffff', serif: true },
  { id: 'lever', label: 'Lever', mark: 'L', bg: '#56aba2', fg: '#d9faf5' },
  {
    id: 'workable',
    label: 'Workable',
    mark: 'w',
    bg: 'linear-gradient(135deg, #0d9488 0%, #1d4ed8 55%, #0f172a 100%)',
    fg: '#ffffff',
    italic: true,
  },
  { id: 'teamtailor', label: 'Teamtailor', mark: 't', bg: '#5b12a8', fg: '#ffffff' },
  { id: 'yc', label: 'Y Combinator', mark: 'Y', bg: '#f26522', fg: '#ffffff' },
  {
    id: 'wellfound',
    label: 'Wellfound',
    mark: 'w:',
    bg: '#ffffff',
    fg: '#111827',
    accentDot: true,
  },
];

function formatFreshLabel(job: Job): string {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(job.postedDate) ? job.postedDate : job.dateFound;
  if (datePart === today) {
    const match = job.timeFound.match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      const found = new Date(now);
      found.setHours(Number(match[1]), Number(match[2]), 0, 0);
      const diffHours = Math.max(1, Math.round((now.getTime() - found.getTime()) / 3_600_000));
      if (diffHours < 24 && found.getTime() <= now.getTime()) {
        return `${diffHours}h ago`;
      }
    }
    return 'Today';
  }
  const dt = new Date(`${datePart}T00:00:00`);
  if (!Number.isNaN(dt.getTime())) {
    const diffDays = Math.round((now.getTime() - dt.getTime()) / 86_400_000);
    if (diffDays === 1) return '1d ago';
    if (diffDays > 1 && diffDays <= 14) return `${diffDays}d ago`;
  }
  return 'Recent';
}

export function AggregatorHighlights({
  featuredJob,
  totalRoles,
  sourceCount,
  onSelectJob,
  onExploreClick,
}: AggregatorHighlightsProps) {
  const previewTitle = featuredJob?.roleTitle || 'Aggregating verified openings';
  const previewCompany = featuredJob?.company || 'JobsForGeeks Live Feed';
  const previewBadge = featuredJob ? formatFreshLabel(featuredJob) : 'Live';
  const monogramText = companyInitials(previewCompany).slice(0, 1);
  const logoStyle = {
    background: 'linear-gradient(135deg, #0d9488 0%, #0284c7 100%)',
    color: '#ffffff',
  };

  return (
    <section className="showcase-section" aria-label="How JobsForGeeks works">
      <div className="showcase-grid">
        {/* Card 1: Multi-ATS Aggregator Flow */}
        <article className="showcase-card">
          <div className="showcase-visual showcase-visual-sky">
            <div className="portal-row" role="list" aria-label="Aggregated job platforms">
              {PORTAL_TILES.map((tile) => (
                <div
                  key={tile.id}
                  className="portal-tile"
                  role="listitem"
                  title={tile.label}
                  aria-label={tile.label}
                >
                  <span
                    className={`portal-tile-inner${tile.serif ? ' is-serif' : ''}${
                      tile.italic ? ' is-italic' : ''
                    }${tile.accentDot ? ' is-bordered' : ''}`}
                    style={{ background: tile.bg, color: tile.fg }}
                    aria-hidden="true"
                  >
                    {tile.accentDot ? (
                      <>
                        w<span className="portal-wellfound-dot">:</span>
                      </>
                    ) : (
                      tile.mark
                    )}
                  </span>
                </div>
              ))}
            </div>

            <svg
              className="portal-connectors"
              viewBox="0 0 700 84"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M50 0 C50 56, 350 22, 350 84" />
              <path d="M150 0 C150 52, 350 24, 350 84" />
              <path d="M250 0 C250 48, 350 26, 350 84" />
              <path d="M350 0 L350 84" />
              <path d="M450 0 C450 48, 350 26, 350 84" />
              <path d="M550 0 C550 52, 350 24, 350 84" />
              <path d="M650 0 C650 56, 350 22, 350 84" />
            </svg>

            <button
              type="button"
              className="agg-preview-card"
              onClick={() => {
                if (featuredJob && onSelectJob) {
                  onSelectJob(featuredJob);
                } else {
                  onExploreClick();
                }
              }}
            >
              <span className="agg-preview-logo" style={logoStyle} aria-hidden="true">
                {monogramText}
              </span>
              <span className="agg-preview-text">
                <span className="agg-preview-company">{previewCompany}</span>
                <span className="agg-preview-role">{previewTitle}</span>
              </span>
              <span className="agg-preview-pill tabular">
                <span className="agg-preview-dot" aria-hidden="true" />
                {previewBadge}
              </span>
            </button>
          </div>

          <div className="showcase-copy">
            <h2 className="showcase-title">
              <span className="showcase-hl showcase-hl-sky">Every board:</span> one clean feed,
              fresh from the source.
            </h2>
            <p className="showcase-desc">
              We pull{' '}
              {totalRoles > 0 ? (
                <>
                  <strong>{totalRoles}</strong> active roles
                </>
              ) : (
                'fresh roles'
              )}{' '}
              across {sourceCount > 0 ? `${sourceCount} tracked sources` : 'official career pages'} —
              Greenhouse, Ashby, Lever, Workday, and startup boards — into a single searchable feed.
            </p>
          </div>
        </article>

        {/* Card 2: Hidden Jobs / Early Founder Signals */}
        <article className="showcase-card">
          <div className="showcase-visual showcase-visual-sun">
            <span className="hidden-badge">
              <Eye size={13} strokeWidth={2.2} aria-hidden="true" />
              Hidden jobs
            </span>

            <div className="signal-card-wrap">
              <div className="signal-card">
                <div className="signal-card-top">
                  <span className="signal-avatar" aria-hidden="true">
                    S
                  </span>
                  <div className="signal-meta">
                    <span className="signal-name">Startup Founder</span>
                    <span className="signal-handle">Example signal · X / LinkedIn · 2h</span>
                  </div>
                  <svg
                    className="signal-x-icon"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </div>
                <p className="signal-body">
                  Just closed our seed round. Now{' '}
                  <mark className="signal-highlight">hiring founding backend &amp; AI engineers</mark>.
                  DMs open — no job portal link yet.
                </p>
              </div>

              <button
                type="button"
                className="signal-action-pill"
                onClick={onExploreClick}
              >
                <span className="signal-action-icon" aria-hidden="true">
                  <Send size={12} strokeWidth={2.2} />
                </span>
                Reach hiring teams first
              </button>
            </div>
          </div>

          <div className="showcase-copy">
            <h2 className="showcase-title">
              <span className="showcase-hl showcase-hl-sun">Hidden jobs:</span> startups hiring
              before they post the job.
            </h2>
            <p className="showcase-desc">
              We track early founder hiring posts and fresh startup funding signals across India and
              Remote so you can pitch yourself before the public job ad goes live.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}

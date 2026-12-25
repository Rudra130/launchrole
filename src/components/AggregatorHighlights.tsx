import { ArrowRight, Globe, Layers, Radar, Rocket, Sparkles } from 'lucide-react';
import type { Job } from '../types';
import { companyInitials } from '../utils/format';

interface AggregatorHighlightsProps {
  featuredJob?: Job;
  totalRoles: number;
  sourceCount: number;
  onSelectJob?: (job: Job) => void;
  onExploreClick: () => void;
}

const PIPELINE_SOURCES = [
  { id: 'career', label: 'Career pages', Icon: Globe, y: 34, delay: '0s' },
  { id: 'ats', label: 'ATS feeds', Icon: Layers, y: 90, delay: '0.55s' },
  { id: 'startups', label: 'Startup boards', Icon: Rocket, y: 146, delay: '1.1s' },
  { id: 'signals', label: 'Hiring cues', Icon: Sparkles, y: 202, delay: '1.65s' },
];

const RADAR_SIGNALS = [
  {
    id: 'sig-1',
    tag: 'TEAM GROWTH',
    text: 'Seed-stage infra team adding backend engineers',
    className: 'radar-signal-1',
  },
  {
    id: 'sig-2',
    tag: 'NEW BOARD',
    text: 'Fresh engineering page detected before aggregators',
    className: 'radar-signal-2',
  },
  {
    id: 'sig-3',
    tag: 'EARLY WINDOW',
    text: 'Remote AI opening · low applicant volume',
    className: 'radar-signal-3',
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
  return 'Live';
}

export function AggregatorHighlights({
  featuredJob,
  totalRoles,
  sourceCount,
  onSelectJob,
  onExploreClick,
}: AggregatorHighlightsProps) {
  const roleTitle = featuredJob?.roleTitle || 'Fresh engineering roles';
  const company = featuredJob?.company || 'JobsForGeeks Feed';
  const freshLabel = featuredJob ? formatFreshLabel(featuredJob) : 'Live';
  const roleInitial = companyInitials(company).slice(0, 2);

  return (
    <section className="jfg-showcase" aria-label="How JobsForGeeks aggregates jobs">
      <div className="jfg-showcase-grid">
        {/* Card 1: Original Animated Vector Ingestion Pipeline */}
        <article className="jfg-sc-card">
          <div className="jfg-sc-stage jfg-sc-stage-pipeline">
            <div className="jfg-dot-grid" aria-hidden="true" />

            <div className="pipeline-layout">
              {/* Left: Source Nodes */}
              <div className="pipeline-sources" aria-hidden="true">
                {PIPELINE_SOURCES.map(({ id, label, Icon, delay }) => (
                  <div
                    key={id}
                    className="pipeline-source-chip"
                    style={{ animationDelay: delay }}
                  >
                    <span className="pipeline-source-icon">
                      <Icon size={12} strokeWidth={2.1} />
                    </span>
                    <span className="pipeline-source-text">{label}</span>
                  </div>
                ))}
              </div>

              {/* Center: Animated Vector Flow Paths + Rotating Hub */}
              <svg
                className="pipeline-svg"
                viewBox="0 0 180 236"
                fill="none"
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="jfgFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0f766e" stopOpacity="0.35" />
                    <stop offset="55%" stopColor="#14b8a6" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.95" />
                  </linearGradient>
                  <filter id="jfgGlow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {PIPELINE_SOURCES.map((src, idx) => {
                  const d = `M 4 ${src.y} C 56 ${src.y}, 54 118, 92 118`;
                  return (
                    <g key={src.id}>
                      <path d={d} className="pipeline-wire-base" />
                      <path
                        d={d}
                        stroke="url(#jfgFlowGrad)"
                        className="pipeline-wire-flow"
                        style={{ animationDelay: `${idx * 0.25}s` }}
                      />
                      <circle r="3.4" fill="#14b8a6" filter="url(#jfgGlow)">
                        <animateMotion
                          dur="2.8s"
                          begin={`${idx * 0.6}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                    </g>
                  );
                })}

                {/* Outbound stream to live card */}
                <path d="M 124 118 L 176 118" className="pipeline-wire-base" />
                <path
                  d="M 124 118 L 176 118"
                  stroke="url(#jfgFlowGrad)"
                  className="pipeline-wire-flow"
                />
                <circle r="3.6" fill="#f43f5e" filter="url(#jfgGlow)">
                  <animateMotion
                    dur="1.6s"
                    repeatCount="indefinite"
                    path="M 124 118 L 176 118"
                  />
                </circle>

                {/* Animated Hub Ring */}
                <g className="pipeline-hub-group" transform="translate(106 118)">
                  <circle r="22" className="pipeline-hub-pulse" />
                  <circle
                    r="18"
                    stroke="#0f766e"
                    strokeWidth="1.5"
                    strokeDasharray="6 5"
                    className="pipeline-hub-orbit"
                  />
                  <circle r="13.5" className="pipeline-hub-core" />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="pipeline-hub-label"
                  >
                    JFG
                  </text>
                </g>
              </svg>

              {/* Right: Live Normalized Output Card */}
              <button
                type="button"
                className="pipeline-output-card"
                onClick={() => {
                  if (featuredJob && onSelectJob) {
                    onSelectJob(featuredJob);
                  } else {
                    onExploreClick();
                  }
                }}
              >
                <div className="pipeline-output-top">
                  <span className="pipeline-output-badge tabular">
                    <span className="jfg-live-dot" aria-hidden="true" />
                    {freshLabel}
                  </span>
                  <span className="pipeline-output-meta tabular">
                    {totalRoles > 0 ? `${totalRoles} live` : 'Synced'}
                  </span>
                </div>
                <div className="pipeline-output-company-row">
                  <span className="pipeline-output-avatar" aria-hidden="true">
                    {roleInitial}
                  </span>
                  <span className="pipeline-output-company">{company}</span>
                </div>
                <span className="pipeline-output-role">{roleTitle}</span>
                <span className="pipeline-output-cta">
                  View role <ArrowRight size={12} strokeWidth={2.2} aria-hidden="true" />
                </span>
              </button>
            </div>
          </div>

          <div className="jfg-sc-copy">
            <h2 className="jfg-sc-title">
              <span className="jfg-sc-accent-teal">Multi-source feed:</span> every active role in
              one place.
            </h2>
            <p className="jfg-sc-desc">
              We normalize{' '}
              {totalRoles > 0 ? (
                <>
                  <strong>{totalRoles}</strong> fresh openings
                </>
              ) : (
                'fresh openings'
              )}{' '}
              from {sourceCount > 0 ? `${sourceCount} tracked sources` : 'official career pages'}{' '}
              — deduplicated and sorted latest-first, so you never juggle ten job boards.
            </p>
          </div>
        </article>

        {/* Card 2: Original Animated Vector Early-Signal Radar */}
        <article className="jfg-sc-card">
          <div className="jfg-sc-stage jfg-sc-stage-radar">
            <div className="radar-header-row">
              <span className="radar-pill">
                <Radar size={13} strokeWidth={2.2} aria-hidden="true" />
                Hiring signal radar
              </span>
              <span className="radar-status tabular">
                <span className="jfg-live-dot" aria-hidden="true" />
                Illustrative
              </span>
            </div>

            <div className="radar-canvas">
              {/* Animated SVG concentric radar & sweep beam */}
              <svg
                className="radar-svg"
                viewBox="0 0 260 200"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="jfgSweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#14b8a6" stopOpacity="0" />
                    <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.32" />
                  </linearGradient>
                </defs>
                <g transform="translate(130 100)">
                  <circle r="32" className="radar-ring" />
                  <circle r="60" className="radar-ring" />
                  <circle r="88" className="radar-ring" />
                  <line x1="-96" y1="0" x2="96" y2="0" className="radar-cross" />
                  <line x1="0" y1="-96" x2="0" y2="96" className="radar-cross" />
                  <g className="radar-sweep-arm">
                    <circle r="88" fill="transparent" />
                    <path d="M 0 0 L 88 0 A 88 88 0 0 0 62 -62 Z" fill="url(#jfgSweepGrad)" />
                    <line x1="0" y1="0" x2="88" y2="0" stroke="#2dd4bf" strokeWidth="1.5" />
                  </g>
                  <circle r="4" fill="#2dd4bf" />
                  <circle cx="-42" cy="-28" r="3.5" className="radar-blip radar-blip-1" />
                  <circle cx="48" cy="-16" r="3.5" className="radar-blip radar-blip-2" />
                  <circle cx="14" cy="44" r="3.5" className="radar-blip radar-blip-3" />
                </g>
              </svg>

              {/* Floating signal cards */}
              <div className="radar-signals" aria-hidden="true">
                {RADAR_SIGNALS.map((sig) => (
                  <div key={sig.id} className={`radar-signal-chip ${sig.className}`}>
                    <span className="radar-signal-tag">{sig.tag}</span>
                    <span className="radar-signal-text">{sig.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Original animated timing bar footer */}
            <div className="radar-meter">
              <div className="radar-meter-labels">
                <span>Apply window advantage</span>
                <span className="radar-meter-highlight">Early vs. late rush</span>
              </div>
              <div className="radar-meter-track" aria-hidden="true">
                <span className="radar-meter-fill" />
              </div>
              <button
                type="button"
                className="radar-action-btn"
                onClick={onExploreClick}
              >
                Explore fresh openings
                <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="jfg-sc-copy">
            <h2 className="jfg-sc-title">
              <span className="jfg-sc-accent-rose">Early signals:</span> spot openings before the
              rush.
            </h2>
            <p className="jfg-sc-desc">
              Fresh career pages, growing engineering teams, and startup hiring cues surface first
              so you can apply while applicant counts are still low — across India and Remote.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}

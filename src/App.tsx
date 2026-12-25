import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import rawSeedJobs from './data/seedJobs.json';
import rawSeedMeta from './data/seedMeta.json';
import { Navbar } from './components/Navbar';
import { JobCard } from './components/JobCard';
import { JobDetailModal } from './components/JobDetailModal';
import { AuthModal } from './components/AuthModal';
import { TrackerView } from './components/TrackerView';
import { PricingView } from './components/PricingView';
import { PostJobView } from './components/PostJobView';
import { LegalModal, type LegalDocId } from './components/LegalModal';
import {
  STORAGE_KEYS,
  fetchSupabaseJobs,
  fetchSupabaseProfile,
  insertAlertToSupabase,
  isSupabaseConfigured,
  readStorage,
  supabase,
  syncSavedJobToSupabase,
  writeStorage,
} from './lib/supabase';
import type {
  Job,
  JobAlert,
  SavedJob,
  SeedMeta,
  Track,
  UserPlan,
  UserProfile,
  ViewTab,
  WorkMode,
} from './types';
import { exportJobsToCsv, trackShortLabel } from './utils/format';

const seedJobs = rawSeedJobs as Job[];
const seedMeta = rawSeedMeta as SeedMeta;

const TRACK_PILLS: Track[] = [
  'All',
  'GenAI / Agentic AI',
  'Java / Spring Boot',
  'Full-Stack / SDE-1',
  'Backend (Python)',
];

const PAGE_SIZE = 30;

export function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('explore');
  const [jobs, setJobs] = useState<Job[]>(() => {
    const custom = readStorage<Job[]>(STORAGE_KEYS.customJobs, []);
    return [...custom, ...seedJobs];
  });
  const [dataSourceLabel, setDataSourceLabel] = useState<'local' | 'supabase'>(
    isSupabaseConfigured ? 'supabase' : 'local',
  );

  const [user, setUser] = useState<UserProfile | null>(() =>
    isSupabaseConfigured ? null : readStorage<UserProfile | null>(STORAGE_KEYS.user, null),
  );
  const [demoPlan, setDemoPlan] = useState<UserPlan>(() =>
    readStorage<UserPlan>(STORAGE_KEYS.plan, 'free'),
  );
  const [authOpen, setAuthOpen] = useState(false);

  const [savedJobs, setSavedJobs] = useState<Record<string, SavedJob>>(() =>
    readStorage<Record<string, SavedJob>>(STORAGE_KEYS.savedJobs, {}),
  );
  const [alerts, setAlerts] = useState<JobAlert[]>(() =>
    readStorage<JobAlert[]>(STORAGE_KEYS.alerts, []),
  );

  const [query, setQuery] = useState('');
  const [selectedTrack, setSelectedTrack] = useState<Track>('All');
  const [selectedWorkMode, setSelectedWorkMode] = useState<WorkMode>('All');
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedSource, setSelectedSource] = useState('All');
  const [salaryOnly, setSalaryOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'score'>('featured');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [activeJob, setActiveJob] = useState<Job | null>(null);
  const [activeLegal, setActiveLegal] = useState<LegalDocId | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | null>(null);

  const effectivePlan: UserPlan = user && !user.isDemoUser ? user.plan : demoPlan;

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2800);
  };

  useEffect(() => {
    writeStorage(STORAGE_KEYS.savedJobs, savedJobs);
  }, [savedJobs]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.alerts, alerts);
  }, [alerts]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.plan, demoPlan);
  }, [demoPlan]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      writeStorage(STORAGE_KEYS.user, user);
    }
  }, [user]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let mounted = true;

    fetchSupabaseJobs().then((rows) => {
      if (mounted && rows && rows.length > 0) {
        setJobs(rows);
        setDataSourceLabel('supabase');
      }
    });

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted || !data.session?.user) return;
      const profile = await fetchSupabaseProfile(
        data.session.user.id,
        data.session.user.email || '',
      );
      if (mounted) setUser(profile);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      if (!session?.user) {
        setUser(null);
        return;
      }
      const profile = await fetchSupabaseProfile(session.user.id, session.user.email || '');
      if (mounted) setUser(profile);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    jobs.forEach((j) => counts.set(j.city, (counts.get(j.city) || 0) + 1));
    return ['All', ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 10)];
  }, [jobs]);

  const sources = useMemo(() => {
    const set = new Set(jobs.map((j) => j.source));
    return ['All', ...Array.from(set).sort()];
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = jobs.filter((j) => {
      if (selectedTrack !== 'All' && j.track !== selectedTrack) return false;
      if (selectedWorkMode !== 'All' && j.workMode !== selectedWorkMode) return false;
      if (selectedCity !== 'All' && j.city !== selectedCity) return false;
      if (selectedSource !== 'All' && j.source !== selectedSource) return false;
      if (salaryOnly && !j.salaryDisclosed) return false;
      if (q) {
        const haystack = [
          j.company,
          j.roleTitle,
          j.track,
          j.location,
          j.city,
          j.workMode,
          j.salary,
          j.source,
          j.skills.join(' '),
          j.responsibilities,
        ]
          .join(' ')
          .toLowerCase();
        if (!q.split(/\s+/).every((term) => haystack.includes(term))) {
          return false;
        }
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'featured') {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        return `${b.dateFound} ${b.timeFound}`.localeCompare(`${a.dateFound} ${a.timeFound}`);
      }
      if (sortBy === 'newest') {
        return `${b.dateFound} ${b.timeFound}`.localeCompare(`${a.dateFound} ${a.timeFound}`);
      }
      return b.matchScore - a.matchScore;
    });
  }, [jobs, query, selectedTrack, selectedWorkMode, selectedCity, selectedSource, salaryOnly, sortBy]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, selectedTrack, selectedWorkMode, selectedCity, selectedSource, salaryOnly, sortBy]);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedTrack !== 'All' ||
    selectedWorkMode !== 'All' ||
    selectedCity !== 'All' ||
    selectedSource !== 'All' ||
    salaryOnly;

  const resetFilters = () => {
    setQuery('');
    setSelectedTrack('All');
    setSelectedWorkMode('All');
    setSelectedCity('All');
    setSelectedSource('All');
    setSalaryOnly(false);
    setSortBy('featured');
  };

  const handleToggleSave = (job: Job) => {
    setSavedJobs((prev) => {
      const next = { ...prev };
      if (next[job.id]) {
        delete next[job.id];
        showToast(`Removed ${job.company}`);
        if (user && !user.isDemoUser && job.dbId) {
          syncSavedJobToSupabase(user.id, job.dbId, null);
        }
        return next;
      }
      if (effectivePlan === 'free' && Object.keys(prev).length >= 5) {
        showToast('Free limit reached (5/5). Upgrade to Pro for unlimited.');
        setActiveTab('pricing');
        return prev;
      }
      const entry: SavedJob = {
        jobId: job.id,
        status: 'Saved',
        dateApplied: '',
        notes: '',
        updatedAt: new Date().toISOString(),
      };
      next[job.id] = entry;
      showToast(`Saved ${job.company}`);
      if (user && !user.isDemoUser && job.dbId) {
        syncSavedJobToSupabase(user.id, job.dbId, entry);
      }
      return next;
    });
  };

  const handleUpdateSaved = (jobId: string, patch: Partial<SavedJob>) => {
    setSavedJobs((prev) => {
      const existing = prev[jobId];
      if (!existing) return prev;
      const updated: SavedJob = { ...existing, ...patch, updatedAt: new Date().toISOString() };
      const job = jobs.find((j) => j.id === jobId);
      if (user && !user.isDemoUser && job?.dbId) {
        syncSavedJobToSupabase(user.id, job.dbId, updated);
      }
      return { ...prev, [jobId]: updated };
    });
  };

  const handleRemoveSaved = (jobId: string) => {
    setSavedJobs((prev) => {
      const next = { ...prev };
      delete next[jobId];
      const job = jobs.find((j) => j.id === jobId);
      if (user && !user.isDemoUser && job?.dbId) {
        syncSavedJobToSupabase(user.id, job.dbId, null);
      }
      return next;
    });
    showToast('Removed');
  };

  const handleSaveAlertFromFilters = () => {
    if (effectivePlan === 'free' && alerts.length >= 1) {
      showToast('Free plan allows 1 alert. Upgrade to Pro for unlimited.');
      setActiveTab('pricing');
      return;
    }
    const labelParts = [
      selectedTrack !== 'All' ? selectedTrack : 'All tracks',
      selectedCity !== 'All' ? selectedCity : 'India / Remote',
    ];
    const newAlert: JobAlert = {
      id: `alert-${Date.now()}`,
      name: labelParts.join(' · '),
      track: selectedTrack,
      city: selectedCity,
      workMode: selectedWorkMode,
      minScore: 9.0,
      frequency: effectivePlan === 'pro' ? 'instant' : 'daily',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    setAlerts((prev) => [newAlert, ...prev]);
    if (user && !user.isDemoUser) {
      insertAlertToSupabase(user.id, newAlert);
    }
    showToast(`Alert saved: ${newAlert.name}`);
  };

  const handleJobCreated = (job: Job) => {
    setJobs((prev) => [job, ...prev]);
    if (!isSupabaseConfigured) {
      const custom = readStorage<Job[]>(STORAGE_KEYS.customJobs, []);
      writeStorage(STORAGE_KEYS.customJobs, [job, ...custom]);
    }
    showToast(`Posted ${job.company}`);
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    showToast('Signed out');
  };

  const handleSetPlan = (next: UserPlan) => {
    setDemoPlan(next);
    if (user && user.isDemoUser) {
      setUser({ ...user, plan: next });
    }
    showToast(next === 'pro' ? 'Pro preview active' : 'Free preview active');
  };

  const displayedJobs = filteredJobs.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredJobs.length - visibleCount);

  return (
    <div className="app-shell">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        savedCount={Object.keys(savedJobs).length}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="app-main">
        {activeTab === 'explore' && (
          <div className="container">
            <section className="intro-section">
              <h1 className="intro-title">0–1 year software &amp; AI jobs in India</h1>
              <p className="intro-sub">
                Updated every 2 hours · Last sync {seedMeta.lastRunTimestamp}
              </p>

              <search>
                <form
                  className="search-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                  }}
                >
                  <div className="search-input-wrap">
                    <Search size={16} strokeWidth={1.75} className="search-icon" aria-hidden="true" />
                    <label htmlFor="job-search-input" className="visually-hidden">
                      Search jobs
                    </label>
                    <input
                      id="job-search-input"
                      name="q"
                      type="search"
                      className="search-input"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="Search role, company, or skill (Java, RAG, Noida...)"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>

                  <div className="filter-strip">
                    <div className="track-tabs" role="group" aria-label="Track filter">
                      {TRACK_PILLS.map((track) => (
                        <button
                          key={track}
                          type="button"
                          className="tab-chip"
                          aria-pressed={selectedTrack === track}
                          onClick={() => setSelectedTrack(track)}
                        >
                          {track === 'All' ? 'All' : trackShortLabel(track)}
                        </button>
                      ))}
                    </div>

                    <select
                      id="filter-city"
                      aria-label="City"
                      className="filter-select"
                      value={selectedCity}
                      onChange={(e) => setSelectedCity(e.target.value)}
                    >
                      {cities.map((c) => (
                        <option key={c} value={c}>
                          {c === 'All' ? 'Any city' : c}
                        </option>
                      ))}
                    </select>

                    <select
                      id="filter-mode"
                      aria-label="Work mode"
                      className="filter-select"
                      value={selectedWorkMode}
                      onChange={(e) => setSelectedWorkMode(e.target.value as WorkMode)}
                    >
                      <option value="All">Any mode</option>
                      <option value="Remote">Remote</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="On-site">On-site</option>
                    </select>

                    <select
                      id="filter-source"
                      aria-label="Source"
                      className="filter-select"
                      value={selectedSource}
                      onChange={(e) => setSelectedSource(e.target.value)}
                    >
                      {sources.map((s) => (
                        <option key={s} value={s}>
                          {s === 'All' ? 'All sources' : s}
                        </option>
                      ))}
                    </select>

                    <select
                      id="filter-sort"
                      aria-label="Sort by"
                      className="filter-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'featured' | 'newest' | 'score')}
                    >
                      <option value="featured">Best fit</option>
                      <option value="newest">Newest</option>
                      <option value="score">Highest score</option>
                    </select>

                    <label className="filter-check">
                      <input
                        type="checkbox"
                        checked={salaryOnly}
                        onChange={(e) => setSalaryOnly(e.target.checked)}
                      />
                      Salary listed
                    </label>
                  </div>
                </form>
              </search>
            </section>

            <section aria-label="Job listings">
              <div className="results-meta">
                <p role="status" aria-live="polite">
                  <strong>{filteredJobs.length}</strong> roles
                  {hasActiveFilters && (
                    <>
                      {' · '}
                      <button type="button" className="text-link-btn" onClick={resetFilters}>
                        Clear filters
                      </button>
                    </>
                  )}
                </p>

                <div className="results-meta-actions">
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={handleSaveAlertFromFilters}
                  >
                    Save alert
                  </button>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => {
                      if (effectivePlan === 'pro') {
                        exportJobsToCsv(filteredJobs, 'launchrole-jobs.csv');
                        showToast(`Exported ${filteredJobs.length} rows`);
                      } else {
                        showToast('CSV export is part of Pro (₹199/mo)');
                        setActiveTab('pricing');
                      }
                    }}
                  >
                    Export CSV
                  </button>
                </div>
              </div>

              {filteredJobs.length === 0 ? (
                <div className="empty-state">
                  <h2>No matching roles</h2>
                  <p>Try a broader keyword or clear your filters.</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="job-list">
                  {displayedJobs.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      saved={savedJobs[job.id]}
                      onOpenDetail={setActiveJob}
                      onToggleSave={handleToggleSave}
                    />
                  ))}
                </div>
              )}

              {remainingCount > 0 && (
                <div className="load-more-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  >
                    Load {Math.min(remainingCount, PAGE_SIZE)} more ({remainingCount} left)
                  </button>
                  {effectivePlan === 'free' && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => setActiveTab('pricing')}
                    >
                      Get instant alerts with Pro →
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'tracker' && (
          <TrackerView
            jobs={jobs}
            savedJobs={savedJobs}
            alerts={alerts}
            plan={effectivePlan}
            onOpenDetail={setActiveJob}
            onUpdateSaved={handleUpdateSaved}
            onRemoveSaved={handleRemoveSaved}
            onDeleteAlert={(id) => {
              setAlerts((prev) => prev.filter((a) => a.id !== id));
              showToast('Alert removed');
            }}
            onToggleAlert={(id) => {
              setAlerts((prev) =>
                prev.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a)),
              );
            }}
            onGoPricing={() => setActiveTab('pricing')}
            onGoExplore={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'pricing' && (
          <PricingView
            plan={effectivePlan}
            user={user}
            onSetPlan={handleSetPlan}
            onOpenAuth={() => setAuthOpen(true)}
            onGoPostJob={() => setActiveTab('post')}
            onNotify={showToast}
          />
        )}

        {activeTab === 'post' && (
          <PostJobView
            onJobCreated={handleJobCreated}
            onGoExplore={() => setActiveTab('explore')}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
            <span>LaunchRole</span>
            <button type="button" className="text-link-btn" onClick={() => setActiveLegal('privacy')}>
              Privacy
            </button>
            <button type="button" className="text-link-btn" onClick={() => setActiveLegal('terms')}>
              Terms
            </button>
            <button type="button" className="text-link-btn" onClick={() => setActiveLegal('refunds')}>
              Refunds
            </button>
            <button type="button" className="text-link-btn" onClick={() => setActiveLegal('contact')}>
              Contact
            </button>
          </div>
          <span>
            {dataSourceLabel === 'supabase'
              ? 'Supabase · Razorpay'
              : `Local dataset (${jobs.length} roles)`}
          </span>
        </div>
      </footer>

      <JobDetailModal
        job={activeJob}
        saved={activeJob ? savedJobs[activeJob.id] : undefined}
        onClose={() => setActiveJob(null)}
        onToggleSave={handleToggleSave}
        onUpdateSaved={handleUpdateSaved}
      />

      <LegalModal doc={activeLegal} onClose={() => setActiveLegal(null)} />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSignedIn={(profile) => {
          setUser(profile);
          showToast(`Signed in as ${profile.fullName}`);
        }}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { Check, Lock, RefreshCw, Search } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { JobCard } from './components/JobCard';
import { JobDetailModal } from './components/JobDetailModal';
import { AuthModal } from './components/AuthModal';
import { AggregatorHighlights } from './components/AggregatorHighlights';
import { ScrollProgressRail } from './components/ScrollProgressRail';
import { ProfileModal } from './components/ProfileModal';
import { TrackerView } from './components/TrackerView';
import { PricingView } from './components/PricingView';
import { PostJobView } from './components/PostJobView';
import { LegalModal, type LegalDocId } from './components/LegalModal';
import { isRazorpayLiveReady, startRazorpayCheckout } from './lib/razorpay';
import {
  fetchJobsFromApi,
  readJobsCache,
} from './lib/jobsApi';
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
  ExperienceLevel,
  Job,
  JobAlert,
  SavedJob,
  ThemeMode,
  Track,
  UserPlan,
  UserProfile,
  ViewTab,
  WorkMode,
} from './types';
import { exportJobsToCsv, resolveJobExperienceLevel, trackShortLabel } from './utils/format';

const JOBS_POLL_INTERVAL_MS = 2 * 60 * 1000;

const TRACK_PILLS: Track[] = [
  'All',
  'GenAI / Agentic AI',
  'Java / Spring Boot',
  'Full-Stack / SDE-1',
  'Backend (Python)',
];

const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  'All',
  'Fresher',
  'Entry Level',
  'Early Career',
  'Senior',
  'Manager',
];

const DATE_RANGE_OPTIONS: { value: string; label: string; days?: number }[] = [
  { value: 'all', label: 'Any date' },
  { value: 'today', label: 'Today', days: 0 },
  { value: '24h', label: 'Last 24 hours', days: 1 },
  { value: '3d', label: 'Last 3 days', days: 3 },
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '14d', label: 'Last 14 days', days: 14 },
];

function localIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getEffectiveJobDate(job: Job): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(job.postedDate) ? job.postedDate : job.dateFound;
}

function formatDateOptionLabel(iso: string): string {
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const THEME_STORAGE_KEY = 'jobsforgeeks.theme.v1';

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

const PAGE_SIZE = 30;
const FREE_PREVIEW_LIMIT = 5;

export function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('explore');
  const [jobs, setJobs] = useState<Job[]>(() => {
    const custom = readStorage<Job[]>(STORAGE_KEYS.customJobs, []);
    if (isSupabaseConfigured) return custom;
    const cached = readJobsCache();
    return cached ? [...custom, ...cached.jobs] : custom;
  });
  const [isLoadingJobs, setIsLoadingJobs] = useState<boolean>(() => {
    if (isSupabaseConfigured) return true;
    return !readJobsCache();
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    if (isSupabaseConfigured) return null;
    return readJobsCache()?.fetchedAt || null;
  });
  const [dataSourceLabel, setDataSourceLabel] = useState<'api' | 'supabase'>(
    isSupabaseConfigured ? 'supabase' : 'api',
  );

  const [user, setUser] = useState<UserProfile | null>(() =>
    isSupabaseConfigured ? null : readStorage<UserProfile | null>(STORAGE_KEYS.user, null),
  );
  const [demoPlan, setDemoPlan] = useState<UserPlan>(() =>
    readStorage<UserPlan>(STORAGE_KEYS.plan, 'free'),
  );
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [profileOpen, setProfileOpen] = useState(false);
  const [unlockPaying, setUnlockPaying] = useState(false);
  const promptedProfileRef = useRef<string | null>(null);

  const [savedJobs, setSavedJobs] = useState<Record<string, SavedJob>>(() =>
    readStorage<Record<string, SavedJob>>(STORAGE_KEYS.savedJobs, {}),
  );
  const [alerts, setAlerts] = useState<JobAlert[]>(() =>
    readStorage<JobAlert[]>(STORAGE_KEYS.alerts, []),
  );

  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [query, setQuery] = useState('');
  const [selectedTrack, setSelectedTrack] = useState<Track>('All');
  const [selectedExperience, setSelectedExperience] = useState<ExperienceLevel>('All');
  const [selectedDate, setSelectedDate] = useState('all');
  const [selectedWorkMode, setSelectedWorkMode] = useState<WorkMode>('All');
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedSource, setSelectedSource] = useState('All');
  const [salaryOnly, setSalaryOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'featured' | 'score'>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [activeJob, setActiveJob] = useState<Job | null>(null);
  const [activeLegal, setActiveLegal] = useState<LegalDocId | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | null>(null);

  const effectivePlan: UserPlan = user && !user.isDemoUser ? user.plan : demoPlan;

  const applyTheme = (nextTheme: ThemeMode) => {
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // ignore storage errors
    }
    setTheme(nextTheme);
  };

  const handleToggleTheme = (event: MouseEvent<HTMLButtonElement>) => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };

    if (!doc.startViewTransition || prefersReducedMotion) {
      applyTheme(nextTheme);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const root = document.documentElement;
    root.setAttribute('data-theme-transitioning', 'true');

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        root.setAttribute('data-theme', nextTheme);
        setTheme(nextTheme);
      });
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch {
        // ignore storage errors
      }
    });

    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 560,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {
        // fallback if transition is interrupted
      });

    transition.finished
      .catch(() => {
        // ignore aborted transition
      })
      .finally(() => {
        root.removeAttribute('data-theme-transitioning');
      });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2800);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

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

  const syncFromJobsApi = useCallback(async (manual = false) => {
    setIsSyncing(true);
    setSyncError('');
    try {
      const result = await fetchJobsFromApi(manual);
      const custom = readStorage<Job[]>(STORAGE_KEYS.customJobs, []);
      setJobs([...custom, ...result.jobs]);
      setLastSyncedAt(result.fetchedAt);
      setDataSourceLabel('api');
      if (manual) {
        showToast(`Synced ${result.jobs.length} live jobs`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load jobs right now.';
      setSyncError(msg);
      if (manual) {
        showToast(msg);
      }
    } finally {
      setIsLoadingJobs(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      let mounted = true;

      fetchSupabaseJobs().then((rows) => {
        if (!mounted) return;
        if (rows && rows.length > 0) {
          setJobs(rows);
          setDataSourceLabel('supabase');
          setLastSyncedAt(new Date().toISOString());
        }
        setIsLoadingJobs(false);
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
        if (mounted) {
          setUser(profile);
          if (!profile.profileCompleted && promptedProfileRef.current !== profile.id) {
            promptedProfileRef.current = profile.id;
            setProfileOpen(true);
          }
        }
      });

      return () => {
        mounted = false;
        listener.subscription.unsubscribe();
      };
    }

    // Fetch sanitized jobs strictly from server-side /api/jobs (no upstream URLs exposed).
    void syncFromJobsApi(false);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromJobsApi(false);
      }
    }, JOBS_POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncFromJobsApi(false);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [syncFromJobsApi]);

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    jobs.forEach((j) => counts.set(j.city, (counts.get(j.city) || 0) + 1));
    return ['All', ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 10)];
  }, [jobs]);

  const sources = useMemo(() => {
    const set = new Set(jobs.map((j) => j.source));
    return ['All', ...Array.from(set).sort()];
  }, [jobs]);

  const availableDates = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => {
      const d = getEffectiveJobDate(j);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) set.add(d);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rangeOpt = DATE_RANGE_OPTIONS.find((opt) => opt.value === selectedDate);
    let minDateIso = '';
    if (rangeOpt?.days !== undefined) {
      const anchor = lastSyncedAt
        ? new Date(lastSyncedAt)
        : availableDates[0]
          ? new Date(`${availableDates[0]}T00:00:00`)
          : null;
      if (anchor && !Number.isNaN(anchor.getTime())) {
        anchor.setDate(anchor.getDate() - rangeOpt.days);
        minDateIso = localIsoDate(anchor);
      }
    }
    const isExactDate = /^\d{4}-\d{2}-\d{2}$/.test(selectedDate);

    const list = jobs.filter((j) => {
      if (selectedTrack !== 'All' && j.track !== selectedTrack) return false;
      if (
        selectedExperience !== 'All' &&
        resolveJobExperienceLevel(j) !== selectedExperience
      ) {
        return false;
      }
      if (selectedDate !== 'all') {
        const effDate = getEffectiveJobDate(j);
        if (isExactDate && effDate !== selectedDate) return false;
        if (minDateIso && effDate < minDateIso) return false;
      }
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

    const jobSeq = (id: string) => {
      const m = (id || '').match(/(\d+)$/);
      return m ? Number(m[1]) : 0;
    };

    const compareLatest = (a: Job, b: Job) => {
      const foundCmp = `${b.dateFound} ${b.timeFound}`.localeCompare(`${a.dateFound} ${a.timeFound}`);
      if (foundCmp !== 0) return foundCmp;
      const aIso = /^\d{4}-\d{2}-\d{2}$/.test(a.postedDate) ? a.postedDate : '';
      const bIso = /^\d{4}-\d{2}-\d{2}$/.test(b.postedDate) ? b.postedDate : '';
      if (bIso !== aIso) return bIso.localeCompare(aIso);
      return jobSeq(b.id) - jobSeq(a.id);
    };

    return list.sort((a, b) => {
      if (sortBy === 'newest') {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return compareLatest(a, b);
      }
      if (sortBy === 'featured') {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        return compareLatest(a, b);
      }
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return compareLatest(a, b);
    });
  }, [jobs, query, selectedTrack, selectedExperience, selectedDate, selectedWorkMode, selectedCity, selectedSource, salaryOnly, sortBy, lastSyncedAt, availableDates]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, selectedTrack, selectedExperience, selectedDate, selectedWorkMode, selectedCity, selectedSource, salaryOnly, sortBy]);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedTrack !== 'All' ||
    selectedExperience !== 'All' ||
    selectedDate !== 'all' ||
    selectedWorkMode !== 'All' ||
    selectedCity !== 'All' ||
    selectedSource !== 'All' ||
    salaryOnly;

  const resetFilters = () => {
    setQuery('');
    setSelectedTrack('All');
    setSelectedExperience('All');
    setSelectedDate('all');
    setSelectedWorkMode('All');
    setSelectedCity('All');
    setSelectedSource('All');
    setSalaryOnly(false);
    setSortBy('newest');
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
      selectedExperience !== 'All' ? selectedExperience : 'All levels',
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

  const openAuthModal = (mode: 'signin' | 'signup' = 'signin') => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const handleUnlockFullAccess = async () => {
    if (!user) {
      openAuthModal('signup');
      showToast('Sign in or create an account to unlock all openings for ₹149.');
      return;
    }
    if (isRazorpayLiveReady && !user.isDemoUser) {
      setUnlockPaying(true);
      await startRazorpayCheckout({
        purpose: 'pro_monthly',
        description: 'JobsForGeeks Full Access (₹149/month)',
        prefillEmail: user.email,
        prefillName: user.fullName,
        onSuccess: () => {
          setUnlockPaying(false);
          setDemoPlan('pro');
          setUser((prev) => (prev ? { ...prev, plan: 'pro' } : prev));
          showToast('Payment verified! Full access unlocked.');
        },
        onError: (msg) => {
          setUnlockPaying(false);
          showToast(msg);
        },
      });
    } else {
      setActiveTab('pricing');
    }
  };

  const handleSetPlan = (next: UserPlan) => {
    setDemoPlan(next);
    if (user && user.isDemoUser) {
      setUser({ ...user, plan: next });
    }
    showToast(next === 'pro' ? 'Full access preview active' : 'Free preview active');
  };

  const hasFullAccess = effectivePlan === 'pro';
  const displayedJobs = hasFullAccess
    ? filteredJobs.slice(0, visibleCount)
    : filteredJobs.slice(0, FREE_PREVIEW_LIMIT);
  const lockedCount = hasFullAccess
    ? 0
    : Math.max(0, filteredJobs.length - FREE_PREVIEW_LIMIT);
  const remainingCount = hasFullAccess
    ? Math.max(0, filteredJobs.length - visibleCount)
    : 0;

  return (
    <div className="app-shell">
      <ScrollProgressRail />
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        savedCount={Object.keys(savedJobs).length}
        user={user}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenAuth={openAuthModal}
        onOpenProfile={() => setProfileOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="app-main">
        {activeTab === 'explore' && (
          <div className="container">
            <section className="hero-section">
              <p className="hero-tagline">
                <span className="hero-tagline-dot" aria-hidden="true" />
                You prepare. We search.
              </p>
              <h1 className="hero-title">
                Every tech job,
                <br />
                <span className="hero-underline-wrap">
                  without the noise.
                  <svg
                    className="hero-swoosh"
                    viewBox="0 0 280 14"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 10.5C58 4 152 3.5 278 8.5"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p className="hero-sub">
                Fresh software, AI, and engineering openings across India and Remote — from fresher and entry level to senior and manager roles.
              </p>

              <search style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                <form
                  className="hero-search-pill"
                  onSubmit={(e) => {
                    e.preventDefault();
                    document.getElementById('jobs-board')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <Search size={18} strokeWidth={1.85} className="hero-search-icon" aria-hidden="true" />
                  <label htmlFor="job-search-input" className="visually-hidden">
                    Search jobs
                  </label>
                  <input
                    id="job-search-input"
                    name="q"
                    type="search"
                    className="hero-search-input"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Search role, company, or skill (PayPal, Java, AI...)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Search
                  </button>
                </form>
              </search>

              {!hasFullAccess && (
                <div className="hero-helper-row">
                  <span className="hero-helper-badge">5</span>
                  <span>
                    Top 5 latest roles free ·{' '}
                    <button
                      type="button"
                      className="text-link-btn"
                      style={{ color: 'var(--ink)', fontWeight: 600 }}
                      onClick={() => void handleUnlockFullAccess()}
                    >
                      Unlock all for ₹149
                    </button>
                  </span>
                </div>
              )}
            </section>

            <section id="jobs-board" className="board-frame" aria-label="Job listings">
              <div className="board-controls">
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
                      id="filter-experience"
                      aria-label="Experience level"
                      className="filter-select"
                      value={selectedExperience}
                      onChange={(e) => setSelectedExperience(e.target.value as ExperienceLevel)}
                    >
                      {EXPERIENCE_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl === 'All' ? 'All experience' : lvl}
                        </option>
                      ))}
                    </select>

                    <select
                      id="filter-date"
                      aria-label="Date posted or found"
                      className="filter-select"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                    >
                      <optgroup label="Range">
                        {DATE_RANGE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                      {availableDates.length > 0 && (
                        <optgroup label="Specific date">
                          {availableDates.map((iso) => (
                            <option key={iso} value={iso}>
                              {formatDateOptionLabel(iso)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>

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
                      onChange={(e) => setSortBy(e.target.value as 'newest' | 'featured' | 'score')}
                    >
                      <option value="newest">Latest first</option>
                      <option value="featured">Best fit</option>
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
              </div>

              <div className="results-meta">
                <p role="status" aria-live="polite">
                  {hasFullAccess ? (
                    <>
                      <strong>{filteredJobs.length}</strong> roles
                    </>
                  ) : (
                    <>
                      Showing top <strong>{Math.min(FREE_PREVIEW_LIMIT, filteredJobs.length)}</strong> of{' '}
                      <strong>{filteredJobs.length}</strong> fresh roles
                    </>
                  )}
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
                  {dataSourceLabel === 'api' && (
                    <button
                      type="button"
                      className="text-link-btn sync-refresh-btn"
                      disabled={isSyncing}
                      onClick={() => void syncFromJobsApi(true)}
                    >
                      <RefreshCw
                        size={13}
                        strokeWidth={2}
                        className={isSyncing ? 'spin' : undefined}
                        aria-hidden="true"
                      />
                      {isSyncing ? 'Syncing...' : 'Sync now'}
                    </button>
                  )}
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
                        exportJobsToCsv(filteredJobs, 'jobsforgeeks-jobs.csv');
                        showToast(`Exported ${filteredJobs.length} rows`);
                      } else {
                        showToast('CSV export is part of Full Access (₹149/mo)');
                        setActiveTab('pricing');
                      }
                    }}
                  >
                    Export CSV
                  </button>
                </div>
              </div>

              {isLoadingJobs && jobs.length === 0 ? (
                <div className="empty-state" role="status" aria-live="polite">
                  <h2>Loading live roles…</h2>
                  <p>Fetching the latest openings.</p>
                </div>
              ) : syncError && jobs.length === 0 ? (
                <div className="empty-state" role="alert">
                  <h2>Could not load live jobs</h2>
                  <p>{syncError}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void syncFromJobsApi(true)}
                  >
                    Retry
                  </button>
                </div>
              ) : filteredJobs.length === 0 ? (
                <div className="empty-state">
                  <h2>No matching roles</h2>
                  <p>
                    Try a broader keyword, clear your filters, or post a role for this experience level.
                  </p>
                  <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                      Clear filters
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveTab('post')}
                    >
                      Post a job
                    </button>
                  </div>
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

              {lockedCount > 0 && (
                <div className="paywall-section">
                  <div className="paywall-lock-badge">
                    <Lock size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span className="tabular">{lockedCount} more openings locked</span>
                  </div>
                  <h2 className="paywall-title">Unlock every live opening.</h2>
                  <p className="paywall-sub">
                    Free accounts preview the top 5 latest roles. Get instant access to all{' '}
                    {filteredJobs.length} fresh listings, unlimited saved roles, alerts, and CSV export.
                  </p>
                  <div className="paywall-perks">
                    <span className="paywall-perk">
                      <Check size={14} strokeWidth={2.4} aria-hidden="true" /> All fresher to manager roles
                    </span>
                    <span className="paywall-perk">
                      <Check size={14} strokeWidth={2.4} aria-hidden="true" /> Updated every 2 hours
                    </span>
                    <span className="paywall-perk">
                      <Check size={14} strokeWidth={2.4} aria-hidden="true" /> Direct company apply links
                    </span>
                  </div>
                  <div className="paywall-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={unlockPaying}
                      onClick={() => void handleUnlockFullAccess()}
                    >
                      {unlockPaying
                        ? 'Opening Razorpay...'
                        : user
                          ? 'Unlock all for ₹149'
                          : 'Sign in to unlock — ₹149'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-lg"
                      onClick={() => setActiveTab('pricing')}
                    >
                      Compare plans
                    </button>
                  </div>
                  <p className="paywall-trust-note">
                    Secure payment via Razorpay (UPI, cards, netbanking)
                  </p>
                </div>
              )}
            </section>

            {remainingCount > 0 && (
              <div className="load-more-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                >
                  Load {Math.min(remainingCount, PAGE_SIZE)} more ({remainingCount} left)
                </button>
              </div>
            )}

            <AggregatorHighlights
              featuredJob={filteredJobs[0] || jobs[0]}
              totalRoles={jobs.length}
              sourceCount={Math.max(0, sources.length - 1)}
              onSelectJob={setActiveJob}
              onExploreClick={() => {
                if (hasFullAccess) {
                  document.getElementById('jobs-board')?.scrollIntoView({ behavior: 'smooth' });
                } else {
                  void handleUnlockFullAccess();
                }
              }}
            />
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
          <div className="footer-links">
            <span className="footer-brand">jobsforgeeks.in</span>
            <span className="footer-tagline">You prepare. We search.</span>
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
          <span className="tabular">
            {dataSourceLabel === 'supabase'
              ? `Live Supabase · ${jobs.length} roles`
              : `Live feed · ${jobs.length} roles${
                  lastSyncedAt
                    ? ` · Updated ${new Date(lastSyncedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''
                }`}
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
        key={authMode}
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
        onSignedIn={(profile) => {
          setUser(profile);
          showToast(`Signed in as ${profile.fullName}`);
          if (!profile.profileCompleted) {
            promptedProfileRef.current = profile.id;
            setProfileOpen(true);
          }
        }}
      />

      <ProfileModal
        key={user?.id || 'guest'}
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onSaved={(updated) => {
          setUser(updated);
          showToast('Profile saved');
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

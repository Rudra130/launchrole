import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';
import { enableDialogLightDismissFallback } from '../utils/format';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'signin' | 'signup';
  onClose: () => void;
  onSignedIn: (profile: UserProfile) => void;
}

const EXPERIENCE_OPTIONS = [
  'Fresher (0 yrs)',
  '0–1 year',
  '1–3 years',
  '3–5 years',
  '5–8 years',
  '8+ years',
];

function parseTechStack(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);
}

export function AuthModal({ open, initialMode = 'signin', onClose, onSignedIn }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [experienceYears, setExperienceYears] = useState(EXPERIENCE_OPTIONS[0]);
  const [techStack, setTechStack] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    return enableDialogLightDismissFallback(dialogRef.current);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);

    const stackArr = parseTechStack(techStack);

    try {
      if (isSupabaseConfigured && supabase) {
        if (mode === 'signup') {
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: window.location.origin,
              data: {
                full_name: fullName.trim(),
                phone: phone.trim(),
                college_name: collegeName.trim(),
                company_name: companyName.trim(),
                experience_years: experienceYears,
                tech_stack: stackArr,
                profile_completed: true,
              },
            },
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
          if (data.user && !data.session) {
            setInfoMsg('Check your Gmail inbox to verify your email, then sign in.');
            return;
          }
          if (data.user) {
            onSignedIn({
              id: data.user.id,
              email: data.user.email || email.trim(),
              fullName: fullName.trim() || email.split('@')[0],
              phone: phone.trim(),
              collegeName: collegeName.trim(),
              companyName: companyName.trim(),
              experienceYears,
              techStack: stackArr,
              profileCompleted: true,
              plan: 'free',
              isDemoUser: false,
            });
            dialogRef.current?.close();
          }
        } else {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
          if (data.user) {
            onSignedIn({
              id: data.user.id,
              email: data.user.email || email.trim(),
              fullName:
                (data.user.user_metadata?.full_name as string | undefined) ||
                email.split('@')[0],
              plan: 'free',
              profileCompleted: false,
              isDemoUser: false,
            });
            dialogRef.current?.close();
          }
        }
      } else {
        onSignedIn({
          id: `demo-${Date.now()}`,
          email: email.trim(),
          fullName: fullName.trim() || email.trim().split('@')[0],
          phone: phone.trim(),
          collegeName: collegeName.trim(),
          companyName: companyName.trim(),
          experienceYears,
          techStack: stackArr,
          profileCompleted: mode === 'signup',
          plan: 'free',
          isDemoUser: true,
        });
        dialogRef.current?.close();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleOAuth = async () => {
    setErrorMsg('');
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { access_type: 'offline', prompt: 'select_account' },
        },
      });
      if (error) setErrorMsg(error.message);
    } else {
      onSignedIn({
        id: 'demo-google',
        email: 'user@jobsforgeeks.in',
        fullName: 'Google Preview',
        profileCompleted: false,
        plan: 'free',
        isDemoUser: true,
      });
      dialogRef.current?.close();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="auth-dialog"
      className={mode === 'signup' ? '' : 'dialog-narrow'}
      aria-labelledby="auth-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        setErrorMsg('');
        setInfoMsg('');
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div>
          <h1 id="auth-dialog-title" className="dialog-title">
            {mode === 'signin' ? 'Welcome back' : 'Create your account'}
          </h1>
          <p className="dialog-subtitle">
            {mode === 'signin'
              ? 'Sign in with Google or Gmail + password.'
              : 'Preview top 5 roles free — unlock full access anytime for ₹149.'}
          </p>
        </div>
        <button
          type="button"
          className="dialog-close"
          aria-label="Close sign in dialog"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        <button
          type="button"
          className="btn btn-secondary btn-lg"
          style={{ width: '100%' }}
          onClick={handleGoogleOAuth}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.07.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.27v3.09A12 12 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.29a7.18 7.18 0 0 1 0-4.58V6.62H1.27a12 12 0 0 0 0 10.76l4.01-3.09Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.09c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          Continue with Google
        </button>

        <div style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
          or with Gmail / email &amp; password
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <>
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="auth-fullname">Full name</label>
                  <input
                    id="auth-fullname"
                    name="fullName"
                    type="text"
                    className="form-input"
                    autoComplete="name"
                    required
                    placeholder="Rudra Tiwari"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="auth-phone">Phone number</label>
                  <input
                    id="auth-phone"
                    name="phone"
                    type="tel"
                    className="form-input"
                    autoComplete="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="auth-college">College name</label>
                  <input
                    id="auth-college"
                    name="collegeName"
                    type="text"
                    className="form-input"
                    required
                    placeholder="IIT / NIT / College name"
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="auth-company">Company (optional)</label>
                  <input
                    id="auth-company"
                    name="companyName"
                    type="text"
                    className="form-input"
                    placeholder="Current company or Student"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="auth-exp">Years of experience</label>
                  <select
                    id="auth-exp"
                    name="experienceYears"
                    className="form-input"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                  >
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="auth-stack">Tech stack</label>
                  <input
                    id="auth-stack"
                    name="techStack"
                    type="text"
                    className="form-input"
                    required
                    placeholder="Java, Python, React, AI..."
                    value={techStack}
                    onChange={(e) => setTechStack(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          <div className="form-group">
            <label htmlFor="auth-email">Gmail / Email</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              className="form-input"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              autoFocus
              placeholder="you@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="auth-password">Password</label>
            <div className="password-wrap">
              <input
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                minLength={6}
                required
                placeholder="Min 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? (
                  <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.84rem', marginBlockEnd: '0.75rem' }}>
              {errorMsg}
            </p>
          )}
          {infoMsg && (
            <p role="status" style={{ color: 'var(--positive)', fontSize: '0.84rem', marginBlockEnd: '0.75rem' }}>
              {infoMsg}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={busy}>
            {busy
              ? 'Please wait...'
              : mode === 'signin'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
          {mode === 'signin' ? 'New here? ' : 'Already have an account? '}
          <button
            type="button"
            className="text-link-btn"
            style={{ color: 'var(--ink)', fontWeight: 600 }}
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            {mode === 'signin' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </div>
    </dialog>
  );
}

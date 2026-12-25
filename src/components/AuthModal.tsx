import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';
import { enableDialogLightDismissFallback } from '../utils/format';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn: (profile: UserProfile) => void;
}

export function AuthModal({ open, onClose, onSignedIn }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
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
      setErrorMsg('');
      setInfoMsg('');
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

    try {
      if (isSupabaseConfigured && supabase) {
        if (mode === 'signup') {
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { data: { full_name: fullName.trim() } },
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
          if (data.user && !data.session) {
            setInfoMsg('Check your inbox to verify your email, then sign in.');
            return;
          }
          if (data.user) {
            onSignedIn({
              id: data.user.id,
              email: data.user.email || email,
              fullName: fullName.trim() || email.split('@')[0],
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
              email: data.user.email || email,
              fullName:
                (data.user.user_metadata?.full_name as string | undefined) ||
                email.split('@')[0],
              plan: 'free',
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
        options: { redirectTo: window.location.origin },
      });
      if (error) setErrorMsg(error.message);
    } else {
      onSignedIn({
        id: 'demo-google',
        email: 'user@launchrole.in',
        fullName: 'Local Preview',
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
      className="dialog-narrow"
      aria-labelledby="auth-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div>
          <h1 id="auth-dialog-title" className="dialog-title">
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </h1>
          {!isSupabaseConfigured && (
            <p style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginBlockStart: '0.2rem' }}>
              Local mode until Supabase keys are configured.
            </p>
          )}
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
          Continue with Google
        </button>

        <div style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          or
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="form-group">
              <label htmlFor="auth-fullname">Name</label>
              <input
                id="auth-fullname"
                name="fullName"
                type="text"
                className="form-input"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="auth-email">Email</label>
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
                {showPassword ? <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={16} strokeWidth={1.75} aria-hidden="true" />}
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
            {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
          {mode === 'signin' ? 'No account yet? ' : 'Already have an account? '}
          <button
            type="button"
            className="text-link-btn"
            style={{ color: 'var(--ink)' }}
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setErrorMsg('');
            }}
          >
            {mode === 'signin' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>
    </dialog>
  );
}

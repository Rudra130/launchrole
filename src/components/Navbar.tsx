import { useState, type MouseEvent } from 'react';
import { GraduationCap, Menu, Moon, Sun, User, X } from 'lucide-react';
import type { ThemeMode, UserProfile, ViewTab } from '../types';

interface NavbarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  savedCount: number;
  user: UserProfile | null;
  theme: ThemeMode;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: ViewTab; label: string }[] = [
  { id: 'explore', label: 'Jobs' },
  { id: 'tracker', label: 'Saved' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'post', label: 'Post a job' },
];

export function Navbar({
  activeTab,
  onSelectTab,
  savedCount,
  user,
  theme,
  onToggleTheme,
  onOpenAuth,
  onOpenProfile,
  onSignOut,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (tab: ViewTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const isDark = theme === 'dark';

  return (
    <header className="site-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand-btn"
          id="brand-home-btn"
          onClick={() => handleNav('explore')}
        >
          <span className="brand-mark-dot" aria-hidden="true" />
          <span className="brand-wordmark">JobsForGeeks</span>
        </button>

        <nav className="nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              id={`nav-${item.id}-btn`}
              type="button"
              className="nav-btn"
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => handleNav(item.id)}
            >
              <span>{item.label}</span>
              {item.id === 'tracker' && savedCount > 0 && (
                <span className="nav-count" aria-label={`${savedCount} saved jobs`}>
                  {savedCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="alumni-nav-pill"
            onClick={() => handleNav('pricing')}
          >
            <GraduationCap size={14} strokeWidth={2.2} aria-hidden="true" />
            IITian Alumni
          </button>

          <button
            type="button"
            id="theme-toggle-btn"
            className="theme-toggle-btn"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDark}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={onToggleTheme}
          >
            {isDark ? (
              <Sun size={17} strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <Moon size={17} strokeWidth={1.9} aria-hidden="true" />
            )}
          </button>

          {user ? (
            <>
              <button
                type="button"
                className="user-menu-btn"
                title={`Edit profile (${user.email})`}
                onClick={onOpenProfile}
              >
                <User size={14} strokeWidth={2} aria-hidden="true" />
                <span className="user-name-text">{user.fullName || user.email}</span>
                {user.plan === 'pro' && <span className="plan-pill">Pro</span>}
              </button>
              <button
                type="button"
                id="sign-out-btn"
                className="login-text-btn"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                id="open-login-btn"
                className="login-text-btn"
                onClick={() => onOpenAuth('signin')}
              >
                Log in
              </button>
              <button
                type="button"
                id="open-auth-btn"
                className="btn btn-dark btn-sm"
                onClick={() => onOpenAuth('signup')}
              >
                Get started
              </button>
            </>
          )}

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X size={18} strokeWidth={1.85} aria-hidden="true" />
            ) : (
              <Menu size={18} strokeWidth={1.85} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav id="mobile-nav-panel" className="mobile-nav-panel" aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-btn"
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => handleNav(item.id)}
            >
              <span>{item.label}</span>
              {item.id === 'tracker' && savedCount > 0 && (
                <span className="nav-count">{savedCount}</span>
              )}
            </button>
          ))}
          {!user && (
            <button
              type="button"
              className="nav-btn"
              onClick={() => {
                setMobileOpen(false);
                onOpenAuth('signin');
              }}
            >
              <span>Log in</span>
            </button>
          )}
        </nav>
      )}
    </header>
  );
}

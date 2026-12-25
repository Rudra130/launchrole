import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { UserProfile, ViewTab } from '../types';

interface NavbarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  savedCount: number;
  user: UserProfile | null;
  onOpenAuth: () => void;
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
  onOpenAuth,
  onSignOut,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (tab: ViewTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <button
          type="button"
          className="brand-btn"
          id="brand-home-btn"
          onClick={() => handleNav('explore')}
        >
          <span className="brand-square" aria-hidden="true">L</span>
          <span>LaunchRole</span>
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
          {user ? (
            <>
              <span className="user-label" title={user.email}>
                <span className="user-name-text">{user.fullName || user.email}</span>
                {user.plan === 'pro' && <span className="plan-text">Pro</span>}
              </span>
              <button
                type="button"
                id="sign-out-btn"
                className="text-link-btn"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </>
          ) : (
            <button
              type="button"
              id="open-auth-btn"
              className="btn btn-primary btn-sm"
              onClick={onOpenAuth}
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={18} strokeWidth={1.75} aria-hidden="true" /> : <Menu size={18} strokeWidth={1.75} aria-hidden="true" />}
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
        </nav>
      )}
    </header>
  );
}

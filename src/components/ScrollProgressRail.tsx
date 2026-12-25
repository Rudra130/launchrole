import { useCallback, useEffect, useRef, useState } from 'react';

interface ScrollProgressRailProps {
  isSignedIn: boolean;
  isModalOpen: boolean;
  onLaunchSignup: () => void;
}

export function ScrollProgressRail({
  isSignedIn,
  isModalOpen,
  onLaunchSignup,
}: ScrollProgressRailProps) {
  const fillRef = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const rocketWrapRef = useRef<HTMLDivElement>(null);
  const hasAutoLaunchedRef = useRef(false);
  const launchingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const stateRef = useRef({ isSignedIn, isModalOpen, onLaunchSignup });

  const [isLaunching, setIsLaunching] = useState(false);
  const [isPrimed, setIsPrimed] = useState(false);

  useEffect(() => {
    stateRef.current = { isSignedIn, isModalOpen, onLaunchSignup };
  }, [isSignedIn, isModalOpen, onLaunchSignup]);

  const triggerLaunch = useCallback((openSignup: boolean) => {
    if (launchingRef.current) return;
    launchingRef.current = true;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      launchingRef.current = false;
      if (openSignup && !stateRef.current.isSignedIn) {
        stateRef.current.onLaunchSignup();
      }
      return;
    }

    setIsLaunching(true);

    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (openSignup && !stateRef.current.isSignedIn) {
        stateRef.current.onLaunchSignup();
      }
    }, 680);

    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      setIsLaunching(false);
      launchingRef.current = false;
    }, 1500);
  }, []);

  useEffect(() => {
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;

      if (fillRef.current) {
        fillRef.current.style.transform = `scaleY(${progress})`;
      }
      if (dotRef.current) {
        dotRef.current.style.top = `${progress * 100}%`;
        dotRef.current.style.opacity = progress > 0.005 && progress < 0.94 ? '1' : '0';
      }

      const primed = maxScroll > 300 && progress >= 0.85;
      setIsPrimed((prev) => (prev === primed ? prev : primed));

      if (
        maxScroll > 300 &&
        progress >= 0.985 &&
        !hasAutoLaunchedRef.current &&
        !stateRef.current.isSignedIn &&
        !stateRef.current.isModalOpen
      ) {
        hasAutoLaunchedRef.current = true;
        triggerLaunch(true);
      }
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
    resizeObserver?.observe(document.body);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, [triggerLaunch]);

  const handleRocketClick = () => {
    if (isSignedIn) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    triggerLaunch(true);
  };

  return (
    <div className="scroll-rail" aria-hidden={false}>
      <div className="scroll-rail-track" aria-hidden="true">
        <span ref={fillRef} className="scroll-rail-fill" />
        <span ref={dotRef} className="scroll-rail-dot" />
      </div>

      <div
        ref={rocketWrapRef}
        className={`scroll-rocket-dock${isPrimed ? ' is-primed' : ''}${
          isLaunching ? ' is-launching' : ''
        }`}
      >
        <button
          type="button"
          className="scroll-rocket-btn"
          aria-label={isSignedIn ? 'Back to top' : 'Launch signup'}
          title={isSignedIn ? 'Back to top' : 'Create free account'}
          onClick={handleRocketClick}
        >
          <svg
            className="scroll-rocket-svg"
            width="24"
            height="32"
            viewBox="0 0 24 32"
            fill="none"
            aria-hidden="true"
          >
            {/* Exhaust flame */}
            <path
              className="rocket-flame-outer"
              d="M9 22.5 C9 26.5, 12 31.5, 12 31.5 C12 31.5, 15 26.5, 15 22.5 Z"
              fill="#f43f5e"
            />
            <path
              className="rocket-flame-inner"
              d="M10.4 22.5 C10.4 25, 12 28.2, 12 28.2 C12 28.2, 13.6 25, 13.6 22.5 Z"
              fill="#fde047"
            />
            {/* Side fins */}
            <path d="M7.4 17.5 L3.6 21.8 L7.4 21.4 Z" fill="#0f766e" />
            <path d="M16.6 17.5 L20.4 21.8 L16.6 21.4 Z" fill="#0f766e" />
            {/* Body */}
            <path
              d="M12 1.8 C15.2 6, 16.8 11.4, 16.8 17.2 L16.8 21.6 L7.2 21.6 L7.2 17.2 C7.2 11.4, 8.8 6, 12 1.8 Z"
              fill="currentColor"
            />
            {/* Nose cone highlight */}
            <path
              d="M12 1.8 C13.8 4.2, 14.9 6.8, 15.5 9.2 L8.5 9.2 C9.1 6.8, 10.2 4.2, 12 1.8 Z"
              fill="#f43f5e"
            />
            {/* Window */}
            <circle cx="12" cy="13.8" r="2.7" fill="#e0f2fe" stroke="#0f766e" strokeWidth="1.2" />
            {/* Engine nozzle */}
            <rect x="9.3" y="21.4" width="5.4" height="1.8" rx="0.8" fill="#0f766e" />
          </svg>
        </button>
        <span className="rocket-smoke-ring" aria-hidden="true" />
      </div>
    </div>
  );
}

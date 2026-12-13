import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'gc-theme';

// First visit follows the device; after that the user's choice is remembered. index.html applies it before first paint.
const initial = (): Theme =>
  (document.documentElement.dataset.theme as Theme | undefined) ??
  (localStorage.getItem(KEY) as Theme | null) ??
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const listeners = new Set<(t: Theme) => void>();
let current: Theme = initial();

function apply(t: Theme) {
  current = t;
  document.documentElement.dataset.theme = t;
  localStorage.setItem(KEY, t);
  listeners.forEach((l) => l(t));
}

export function useTheme() {
  const [theme, setTheme] = useState(current);
  useEffect(() => { listeners.add(setTheme); return () => { listeners.delete(setTheme); }; }, []);
  return { theme, toggle: () => apply(current === 'dark' ? 'light' : 'dark') };
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button type="button" className={`theme-toggle ${className}`} onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        {dark
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
          : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
      </svg>
    </button>
  );
}

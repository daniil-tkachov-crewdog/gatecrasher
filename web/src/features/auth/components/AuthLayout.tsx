import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../../lib/theme';

const ROWS: [string, string, string, string][] = [
  ['Senior Product Designer', 'Lumen Labs', 'Applied', 'done'],
  ['Design Lead', 'Northwind', 'Tailoring CV', 'busy'],
  ['UX Researcher', 'Halcyon Health', 'Found', 'found'],
];

// Split auth screen: form on the left, product panel on the right (hidden on phones).
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site a-page">
      <div className="a-main">
        <div className="a-top">
          <Link to="/" className="s-logo">Gatecrasher</Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Link to="/" className="a-back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
            Back to home
          </Link>
          <ThemeToggle />
          </div>
        </div>
        <div className="a-center">
          <div className="a-box">
            {children}
            <p className="a-terms">
              By continuing you agree to our <Link to="/terms" className="s-link">Terms of Use</Link> and <Link to="/privacy" className="s-link">Privacy Policy</Link>.
            </p>
          </div>
        </div>
      </div>
      <div className="a-side" aria-hidden="true">
        <div className="a-panel">
          <div className="a-panel__glow" />
          <h2>Your job search, on autopilot.</h2>
          <div className="a-panel__runs">
            {ROWS.map(([role, co, s, tone]) => (
              <div key={role} className="l-run">
                <span className="l-avatar">{co[0]}</span>
                <div className="l-run__text"><div className="l-run__role">{role}</div><div className="l-run__meta">{co}</div></div>
                <span className={`l-badge l-badge--${tone}`}>{s}</span>
              </div>
            ))}
          </div>
          <p>Finds open roles on company websites, tailors your CV to every job, and submits the applications for you.</p>
        </div>
      </div>
    </div>
  );
}

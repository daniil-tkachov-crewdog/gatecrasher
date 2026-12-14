import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../../lib/theme';
import { useHrefVisible, useLabels, useLayout } from '../../../lib/ui';

const ROWS: [string, string, string, string][] = [
  ['Senior Product Designer', 'Lumen Labs', 'Applied', 'done'],
  ['Design Lead', 'Northwind', 'Tailoring CV', 'busy'],
  ['UX Researcher', 'Halcyon Health', 'Found', 'found'],
];

// Split auth screen: form on the left, product panel on the right (hidden on phones).
export function AuthLayout({ children }: { children: ReactNode }) {
  const L = useLabels('signIn');
  const { logo } = useLayout();
  const visible = useHrefVisible();
  const terms = visible('/terms');
  const privacy = visible('/privacy');
  return (
    <div className="site a-page">
      <div className="a-main">
        <div className="a-top">
          <Link to="/" className="s-logo">{logo}</Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Link to="/" className="a-back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
            {L.backHome}
          </Link>
          <ThemeToggle />
          </div>
        </div>
        <div className="a-center">
          <div className="a-box">
            {children}
            {(terms || privacy) && (
              <p className="a-terms">
                {L.termsPrefix} {terms && <Link to="/terms" className="s-link">{L.termsLink}</Link>}
                {terms && privacy && ` ${L.termsAnd} `}
                {privacy && <Link to="/privacy" className="s-link">{L.privacyLink}</Link>}.
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="a-side" aria-hidden="true">
        <div className="a-panel">
          <div className="a-panel__glow" />
          <h2>{L.panelTitle}</h2>
          <div className="a-panel__runs">
            {ROWS.map(([role, co, s, tone]) => (
              <div key={role} className="l-run">
                <span className="l-avatar">{co[0]}</span>
                <div className="l-run__text"><div className="l-run__role">{role}</div><div className="l-run__meta">{co}</div></div>
                <span className={`l-badge l-badge--${tone}`}>{s}</span>
              </div>
            ))}
          </div>
          <p>{L.panelText}</p>
        </div>
      </div>
    </div>
  );
}

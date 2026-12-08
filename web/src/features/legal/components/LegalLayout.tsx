import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter } from '../../landing/components/SiteFooter';

export const LAST_UPDATED = '8 December 2026';

export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="landing">
      <header className="landing-header">
        <Link to="/" className="brand">Gatecrasher</Link>
        <Link to="/sign-in" className="gc-btn gc-btn--ghost">Sign in</Link>
      </header>
      <article className="legal">
        <h1>{title}</h1>
        <p className="legal__updated">Last updated: {LAST_UPDATED}</p>
        {children}
      </article>
      <SiteFooter />
    </div>
  );
}

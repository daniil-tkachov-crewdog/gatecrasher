import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SiteHeader } from '../../landing/components/SiteHeader';
import { SiteFooter } from '../../landing/components/SiteFooter';

export const LAST_UPDATED = '8 December 2026';

const DOCS: [string, string][] = [['Privacy Policy', '/privacy'], ['Terms of Use', '/terms']];

export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  const { pathname } = useLocation();
  const article = useRef<HTMLElement>(null);
  const [toc, setToc] = useState<{ id: string; label: string }[]>([]);

  // Build the "On this page" list from the section headings.
  useEffect(() => {
    const heads = Array.from(article.current?.querySelectorAll('h2') ?? []);
    heads.forEach((h, i) => { h.id = `s${i + 1}`; });
    setToc(heads.map((h) => ({ id: h.id, label: h.textContent ?? '' })));
  }, [pathname]);

  return (
    <div className="site">
      <SiteHeader />
      <section className="s-wrap g-head">
        <div className="g-tabs">
          {DOCS.map(([label, to]) => <Link key={to} to={to} className={`s-chip${pathname === to ? ' s-chip--on' : ''}`}>{label}</Link>)}
        </div>
        <h1 className="s-display s-h1">{title}</h1>
        <p className="g-updated">Last updated: {LAST_UPDATED}</p>
      </section>
      <section className="s-wrap g-body">
        <nav className="g-toc" aria-label="On this page">
          <span>On this page</span>
          {toc.map((t) => <a key={t.id} href={`#${t.id}`}>{t.label}</a>)}
        </nav>
        <article ref={article} className="g-article">{children}</article>
      </section>
      <SiteFooter />
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../../lib/theme';

type Key = 'how' | 'features' | 'pricing' | 'faq';

const LINKS: [string, string, Key][] = [
  ['How it works', '/#how', 'how'],
  ['Features', '/#features', 'features'],
  ['Pricing', '/pricing', 'pricing'],
  ['FAQ', '/#faq', 'faq'],
];

const NavLink = ({ href, className, onClick, children }: { href: string; className?: string | undefined; onClick?: () => void; children: string }) =>
  href.startsWith('/#')
    ? <a href={href} className={className} onClick={onClick}>{children}</a>
    : <Link to={href} className={className} onClick={onClick}>{children}</Link>;

export function SiteHeader({ active }: { active?: Key }) {
  const [menu, setMenu] = useState(false);
  const close = () => setMenu(false);
  return (
    <header className="s-header">
      <div className="s-wrap s-header__bar">
        <Link to="/" className="s-logo">Gatecrasher</Link>
        <nav className="s-header__nav">
          {LINKS.map(([label, href, key]) => <NavLink key={key} href={href} className={key === active ? 'is-active' : undefined}>{label}</NavLink>)}
        </nav>
        <div className="s-header__actions">
          <ThemeToggle />
          <Link to="/sign-in" className="s-btn s-btn--ghost">Sign in</Link>
          <Link to="/app/dashboard" className="s-btn s-btn--dark">Get started free</Link>
        </div>
        <div className="s-header__mobile">
          <ThemeToggle />
          <Link to="/app/dashboard" className="s-btn s-btn--dark">Get started</Link>
          <button type="button" className="s-iconbtn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <path d={menu ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} />
            </svg>
          </button>
        </div>
      </div>
      {menu && (
        <nav className="s-header__menu">
          {LINKS.map(([label, href, key]) => <NavLink key={key} href={href} onClick={close}>{label}</NavLink>)}
          <Link to="/sign-in" className="s-btn s-btn--block" onClick={close}>Sign in</Link>
        </nav>
      )}
    </header>
  );
}

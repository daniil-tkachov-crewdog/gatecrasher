import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from '../../../lib/theme';
import { SmartLink } from '../../../lib/markdown';
import { useHrefVisible, useLayout } from '../../../lib/ui';

// Header links, logo and buttons come from Admin → UI → Header & footer; links to hidden pages are left out.
export function SiteHeader() {
  const [menu, setMenu] = useState(false);
  const layout = useLayout();
  const visible = useHrefVisible();
  const { pathname } = useLocation();
  const links = layout.headerLinks.filter((l) => visible(l.href));
  const signIn = visible('/sign-in');
  const close = () => setMenu(false);
  return (
    <header className="s-header">
      <div className="s-wrap s-header__bar">
        <Link to="/" className="s-logo">{layout.logo}</Link>
        <nav className="s-header__nav">
          {links.map((l, i) => <SmartLink key={i} href={l.href} className={l.href === pathname ? 'is-active' : undefined}>{l.label}</SmartLink>)}
        </nav>
        <div className="s-header__actions">
          <ThemeToggle />
          {signIn && layout.signIn && <Link to="/sign-in" className="s-btn s-btn--ghost">{layout.signIn}</Link>}
          {layout.cta.label && <SmartLink href={layout.cta.href} className="s-btn s-btn--dark">{layout.cta.label}</SmartLink>}
        </div>
        <div className="s-header__mobile">
          <ThemeToggle />
          {layout.mobileCta && <SmartLink href={layout.cta.href} className="s-btn s-btn--dark">{layout.mobileCta}</SmartLink>}
          <button type="button" className="s-iconbtn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <path d={menu ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} />
            </svg>
          </button>
        </div>
      </div>
      {menu && (
        <nav className="s-header__menu">
          {links.map((l, i) => <SmartLink key={i} href={l.href} onClick={close}>{l.label}</SmartLink>)}
          {signIn && layout.signIn && <Link to="/sign-in" className="s-btn s-btn--block" onClick={close}>{layout.signIn}</Link>}
        </nav>
      )}
    </header>
  );
}

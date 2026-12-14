import { Link } from 'react-router-dom';
import { SmartLink } from '../../../lib/markdown';
import { fill, useHrefVisible, useLayout } from '../../../lib/ui';

// Footer columns and text come from Admin → UI → Header & footer; links to hidden pages are left out.
export function SiteFooter() {
  const layout = useLayout();
  const visible = useHrefVisible();
  const cols = layout.footerColumns.map((c) => ({ ...c, links: c.links.filter((l) => visible(l.href)) })).filter((c) => c.links.length);
  return (
    <footer className="s-wrap s-footer">
      <div className="s-footer__top">
        <div style={{ maxWidth: 320 }}>
          <Link to="/" className="s-logo">{layout.logo}</Link>
          {layout.footerTagline && <p className="s-footer__tag">{layout.footerTagline}</p>}
        </div>
        <div className="s-footer__cols">
          {cols.map((c, i) => (
            <div key={i} className="s-footer__col">
              <span>{c.title}</span>
              {c.links.map((l, j) => <SmartLink key={j} href={l.href}>{l.label}</SmartLink>)}
            </div>
          ))}
        </div>
      </div>
      <div className="s-footer__copy">{fill(layout.copyright, { year: new Date().getFullYear() })}</div>
    </footer>
  );
}

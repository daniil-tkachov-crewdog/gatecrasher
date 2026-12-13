import { Link } from 'react-router-dom';

const COLS: [string, [string, string][]][] = [
  ['Product', [['How it works', '/#how'], ['Features', '/#features'], ['Pricing', '/pricing']]],
  ['Company', [['Contact us', '/contact'], ['Sign in', '/sign-in']]],
  ['Legal', [['Privacy Policy', '/privacy'], ['Terms of Use', '/terms']]],
];

export function SiteFooter() {
  return (
    <footer className="s-wrap s-footer">
      <div className="s-footer__top">
        <div style={{ maxWidth: 320 }}>
          <Link to="/" className="s-logo">Gatecrasher</Link>
          <p className="s-footer__tag">Your job search, on autopilot.</p>
        </div>
        <div className="s-footer__cols">
          {COLS.map(([title, links]) => (
            <div key={title} className="s-footer__col">
              <span>{title}</span>
              {links.map(([label, to]) => to.startsWith('/#') ? <a key={to} href={to}>{label}</a> : <Link key={to} to={to}>{label}</Link>)}
            </div>
          ))}
        </div>
      </div>
      <div className="s-footer__copy">© {new Date().getFullYear()} Gatecrasher</div>
    </footer>
  );
}

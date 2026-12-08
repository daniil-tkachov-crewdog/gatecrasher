import { Link } from 'react-router-dom';

const LINKS = [
  ['Pricing', '/pricing'],
  ['Privacy Policy', '/privacy'],
  ['Terms of Use', '/terms'],
  ['Contact us', '/contact'],
] as const;

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>© {new Date().getFullYear()} Gatecrasher</span>
      <nav className="site-footer__links">
        {LINKS.map(([label, to]) => <Link key={to} to={to}>{label}</Link>)}
      </nav>
    </footer>
  );
}

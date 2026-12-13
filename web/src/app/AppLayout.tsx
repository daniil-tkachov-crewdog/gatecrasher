import { NavLink, Outlet, Link } from 'react-router-dom';
import { Button, Icon, type IconName } from '@gatecrasher/design';
import { signOut, useAuth } from '../features/auth/AuthProvider';
import { useAccount } from '../features/account/accountStore';
import { ThemeToggle } from '../lib/theme';

/** Tokens left; turns red at 15 or fewer. */
const LOW_TOKENS = 15;

function TokenCounter() {
  const { account } = useAccount();
  if (!account) return null;
  const low = account.tokens <= LOW_TOKENS;
  return (
    <Link to="account" className={`token-counter${low ? ' token-counter--low' : ''}`} title="Tokens left">
      {account.tokens} {account.tokens === 1 ? 'token' : 'tokens'}
    </Link>
  );
}

const NAV: readonly (readonly [string, string, IconName])[] = [
  ['dashboard', 'Dashboard', 'dashboard'],
  ['logs', 'Logs', 'logs'],
  ['browser', 'Browser', 'browser'],
  ['cv', 'CV', 'cv'],
  ['database', 'Database', 'database'],
  ['account', 'Account', 'account'],
  ['settings', 'Settings', 'settings'],
];

export function AppLayout() {
  const { session } = useAuth();
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link to="/" className="brand app-sidebar__brand">Gatecrasher</Link>
        <nav aria-label="Main">
          {NAV.map(([path, label, icon]) => (
            <NavLink key={path} to={path} className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}>
              <Icon name={icon} size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="app-sidebar__user">
          <div className="app-user" title={session?.user.email}>{session?.user.email}</div>
          <Button variant="ghost" className="app-signout" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </aside>
      <main className="app-main"><div className="app-topbar"><ThemeToggle /><TokenCounter /></div><div className="app-main__inner"><Outlet /></div></main>
    </div>
  );
}

import { NavLink, Outlet, Link } from 'react-router-dom';
import { Button, Icon, type IconName } from '@gatecrasher/design';
import { signOut, useAuth } from '../features/auth/AuthProvider';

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
      <main className="app-main"><div className="app-main__inner"><Outlet /></div></main>
    </div>
  );
}

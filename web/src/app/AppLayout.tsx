import { NavLink, Outlet, Link } from 'react-router-dom';
import { Button } from '@gatecrasher/design';
import { signOut, useAuth } from '../features/auth/AuthProvider';

const NAV = [
  ['dashboard', 'Dashboard'],
  ['logs', 'Logs'],
  ['browser', 'Browser'],
  ['cv', 'CV'],
  ['database', 'Database'],
  ['account', 'Account'],
  ['settings', 'Settings'],
] as const;

export function AppLayout() {
  const { session } = useAuth();
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link to="/" className="brand">Gatecrasher</Link>
        <nav>
          {NAV.map(([path, label]) => (
            <NavLink key={path} to={path} className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="app-user">{session?.user.email}</div>
        <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
      </aside>
      <main className="app-main"><Outlet /></main>
    </div>
  );
}

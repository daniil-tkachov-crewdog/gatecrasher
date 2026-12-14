import { NavLink, Outlet, Link } from 'react-router-dom';
import { Button, Icon, type IconName } from '@gatecrasher/design';
import { AdminGate } from './AdminGate';
import { ThemeToggle } from '../../lib/theme';

const NAV: readonly (readonly [string, string, IconName])[] = [
  ['dashboard', 'Dashboard', 'dashboard'],
  ['workflow', 'Workflow', 'sync'],
  ['extension', 'Extension', 'extension'],
  ['ui', 'UI', 'browser'],
  ['users', 'Users', 'account'],
  ['settings', 'Settings', 'settings'],
];

export function AdminLayout() {
  return (
    <AdminGate>
      {(signOut) => (
        <div className="app-shell">
          <aside className="app-sidebar">
            <Link to="/admin" className="brand app-sidebar__brand">Gatecrasher Admin</Link>
            <nav aria-label="Admin">
              {NAV.map(([path, label, icon]) => (
                <NavLink key={path} to={path} className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}>
                  <Icon name={icon} size={20} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="app-sidebar__user">
              <div className="app-user">Admin</div>
              <Button variant="ghost" className="app-signout" onClick={signOut}>Sign out</Button>
            </div>
          </aside>
          <main className="app-main"><div className="app-topbar"><ThemeToggle /></div><div className="app-main__inner"><Outlet /></div></main>
        </div>
      )}
    </AdminGate>
  );
}

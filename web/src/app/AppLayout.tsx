import { NavLink, Outlet, Link } from 'react-router-dom';
import { Button, Icon, type IconName } from '@gatecrasher/design';
import { signOut, useAuth } from '../features/auth/AuthProvider';
import { useAccount } from '../features/account/accountStore';
import type { UiLabelPage } from '@gatecrasher/scripts/contracts';
import { ThemeToggle } from '../lib/theme';
import { useIsHidden, useUi } from '../lib/ui';

/** Tokens left; turns red at 15 or fewer. */
const LOW_TOKENS = 15;

function TokenCounter() {
  const { account } = useAccount();
  const isHidden = useIsHidden();
  if (!account) return null;
  const cls = `token-counter${account.tokens <= LOW_TOKENS ? ' token-counter--low' : ''}`;
  const text = `${account.tokens} ${account.tokens === 1 ? 'token' : 'tokens'}`;
  if (isHidden('account')) return <span className={cls} title="Tokens left">{text}</span>;
  return <Link to="account" className={cls} title="Tokens left">{text}</Link>;
}

/** Sidebar: [route, page id, icon]. Labels come from Admin → UI; hidden pages are left out. */
const NAV: readonly (readonly [string, 'dashboard' | 'extension' | 'logs' | 'browser' | 'cv' | 'database' | 'account' | 'settings', IconName])[] = [
  ['dashboard', 'dashboard', 'dashboard'],
  ['extension', 'extension', 'extension'],
  ['logs', 'logs', 'logs'],
  ['browser', 'browser', 'browser'],
  ['cv', 'cv', 'cv'],
  ['database', 'database', 'database'],
  ['account', 'account', 'account'],
  ['settings', 'settings', 'settings'],
];

export function AppLayout() {
  const { session } = useAuth();
  const { labels } = useUi();
  const isHidden = useIsHidden();
  const nav = NAV.filter(([, id]) => !isHidden(id)).map(([path, id, icon]) => [path, labels[id satisfies UiLabelPage].nav, icon] as const);
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link to="/" className="brand app-sidebar__brand">Gatecrasher</Link>
        <nav aria-label="Main">
          {nav.map(([path, label, icon]) => (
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

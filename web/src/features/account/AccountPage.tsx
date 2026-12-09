// Account tab: menu of sections; each opens on its own route.
import { Link } from 'react-router-dom';
import { Icon, PageHeader } from '@gatecrasher/design';

const MENU: { to: string; label: string; description: string }[] = [
];

export function AccountPage() {
  return (
    <>
      <PageHeader title="Account" />
      <div className="gc-stack" style={{ gap: 12 }}>
        {MENU.map((m) => (
          <Link key={m.to} to={m.to} className="gc-menu-item">
            <span>
              <span className="gc-menu-item__label">{m.label}</span>
              <span className="gc-muted gc-menu-item__desc">{m.description}</span>
            </span>
            <span className="gc-muted"><Icon name="forward" size={20} /></span>
          </Link>
        ))}
      </div>
    </>
  );
}

// Account tab: menu of sections (Personal Information, Storage); each opens on its own route.
import { Link } from 'react-router-dom';
import { Icon, PageHeader } from '@gatecrasher/design';

const MENU = [
  { to: 'personal', label: 'Personal Information', description: 'Answers to personal questions in application forms.' },
  { to: 'storage', label: 'Storage', description: 'Generated CVs, workflow reports and website accounts.' },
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

// Settings tab: menu of sections (Applications, Email Connector, Personal Information, Storage); each opens on its own route.
import { Link } from 'react-router-dom';
import { Icon, PageHeader } from '@gatecrasher/design';
import { useIsHidden, useLabels } from '../../lib/ui';

export function SettingsPage() {
  const L = useLabels('settings');
  const isHidden = useIsHidden();
  const MENU = [
    { to: 'applications', label: L.applications, description: L.applicationsDesc },
    { to: 'email', label: L.email, description: L.emailDesc },
    { to: 'personal', label: L.personal, description: L.personalDesc },
    { to: 'storage', label: L.storage, description: L.storageDesc },
  ].filter((m) => !isHidden(m.to as 'applications' | 'email' | 'personal' | 'storage'));
  return (
    <>
      <PageHeader title={L.title} />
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

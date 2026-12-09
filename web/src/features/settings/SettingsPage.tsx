// Settings tab: menu of sections (Workflow, AI connectors, Email Connector, Personal Information, Storage); each opens on its own route.
import { Link } from 'react-router-dom';
import { Icon, PageHeader } from '@gatecrasher/design';

const MENU = [
  { to: 'workflow', label: 'Workflow', description: 'How the app finds jobs, generates CVs and applies.' },
  { to: 'ai', label: 'AI connectors', description: 'Your OpenAI API key and model.' },
  { to: 'email', label: 'Email Connector', description: 'Mailbox used for verification emails.' },
  { to: 'personal', label: 'Personal Information', description: 'Answers to personal questions in application forms.' },
  { to: 'storage', label: 'Storage', description: 'Workflow reports and website accounts.' },
];

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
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

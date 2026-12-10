// Settings → Applications: the user's own items used while applying (website account email / password, CV retention,
// SMTP server for email applications). How each workflow step works is set by the admin (Admin → Workflow).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Icon, PageHeader, Switch, TextField } from '@gatecrasher/design';
import { CV_RETENTION_OPTIONS, type ApplicationsSettings as Settings, type CvRetention } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { Hint, OptionSelect, SaveBar } from './common';

/** Runs a save, keeps a busy flag and the error message. */
function useSave() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, run };
}

function AccountCard({ settings, mailbox, onSaved }: { settings: Settings; mailbox: string; onSaved: (s: Settings) => void }) {
  const [email, setEmail] = useState(settings.account.email);
  const [generatePassword, setGeneratePassword] = useState(settings.account.generatePassword);
  const [password, setPassword] = useState('');
  const { saving, error, run } = useSave();
  const has = settings.account.hasPassword;
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>Website accounts</h2>
        <p className="gc-muted" style={{ margin: 0 }}>
          Used when a website asks you to sign up or log in before applying. Accounts and their passwords are saved in Settings → Storage → Accounts.
        </p>
        <div className="gc-field">
          <TextField label="Email address" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mailbox || 'you@example.com'} />
          <Hint>
            Leave empty to use your Email Connector address{mailbox ? ` (${mailbox})` : ''}. Verification emails are read from the mailbox in Settings → Email Connector
            {mailbox ? '' : ' — none is connected: sites that verify by email will need your help'}.
          </Hint>
        </div>
        <div className="gc-field">
          <TextField
            label="Account password"
            type="password"
            autoComplete="new-password"
            value={password}
            disabled={generatePassword}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={generatePassword ? 'A unique password is generated for each account' : has ? '•••••••• (saved — type to replace)' : 'Same password for every new account'}
          />
          <Hint>Stored encrypted and never sent to the AI. Use a strong one (upper and lower case, a number and a symbol) so most websites accept it.</Hint>
        </div>
        <Switch label="Generate a unique password for each account" checked={generatePassword} onChange={(e) => setGeneratePassword(e.target.checked)} />
        <SaveBar
          saving={saving}
          error={error}
          onSave={() => run(async () => {
            onSaved(await api.settings.saveAccount({ email: email.trim(), password, generatePassword }));
            setPassword('');
          })}
        />
      </div>
    </Card>
  );
}

function CvCard({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [retention, setRetention] = useState<CvRetention>(settings.pdfCv.retention);
  const { saving, error, run } = useSave();
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>Customised CVs</h2>
        <OptionSelect label="Keep customised CVs for" value={retention} options={CV_RETENTION_OPTIONS} onChange={setRetention} />
        <Hint>The PDF CVs made for each job are kept in the CV tab for this long, then deleted.</Hint>
        <SaveBar saving={saving} error={error} onSave={() => run(async () => onSaved(await api.settings.saveCvRetention({ retention })))} />
      </div>
    </Card>
  );
}

function SmtpCard({ settings, mailbox, onSaved }: { settings: Settings; mailbox: string; onSaved: (s: Settings) => void }) {
  const [host, setHost] = useState(settings.apply.smtpHost);
  const [port, setPort] = useState(String(settings.apply.smtpPort));
  const { saving, error, run } = useSave();
  const portOk = /^\d+$/.test(port.trim()) && Number(port) >= 1 && Number(port) <= 65535;
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>Email applications</h2>
        <p className="gc-muted" style={{ margin: 0 }}>
          When a job advert asks to apply by email, the app sends your CV and a cover letter from your own mailbox
          {mailbox ? ` (${mailbox})` : ' — no mailbox is connected in Settings → Email Connector'}.
        </p>
        <div className="gc-row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div style={{ flex: 3 }}>
            <TextField label="SMTP server (optional)" value={host} placeholder="From your Email Connector provider" onChange={(e) => setHost(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <TextField label="Port" type="number" min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} />
          </div>
        </div>
        <Hint>Leave the server empty for Gmail, Outlook, Yahoo and iCloud. For "Other (IMAP)" mailboxes, enter your provider's SMTP server (port 465 = SSL, 587 = STARTTLS).</Hint>
        <SaveBar saving={saving} error={error} disabled={!portOk} onSave={() => run(async () => onSaved(await api.settings.saveSmtp({ smtpHost: host.trim(), smtpPort: Number(port) })))} />
      </div>
    </Card>
  );
}

export function ApplicationsSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [mailbox, setMailbox] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.settings.applications().then(setSettings, (e: Error) => setError(e.message));
    api.settings.email().then((i) => setMailbox(i.email), () => undefined);
  }, []);

  return (
    <>
      <PageHeader title="Applications" description="Your details used while applying." actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link>} />
      {error && <p className="gc-error-text">{error}</p>}
      {settings && (
        <div className="gc-stack" style={{ gap: 16 }}>
          <AccountCard settings={settings} mailbox={mailbox} onSaved={setSettings} />
          <CvCard settings={settings} onSaved={setSettings} />
          <SmtpCard settings={settings} mailbox={mailbox} onSaved={setSettings} />
        </div>
      )}
    </>
  );
}

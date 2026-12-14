// Settings → Applications: the user's own items used while applying (website account email / password, CV retention,
// SMTP server for email applications). How each workflow step works is set by the admin (Admin → Workflow).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Icon, PageHeader, Switch, TextField } from '@gatecrasher/design';
import { CV_RETENTION_OPTIONS, type ApplicationsSettings as Settings, type CvRetention } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { Hint, OptionSelect, SaveBar } from './common';
import { fill, useLabels } from '../../../lib/ui';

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
  const L = useLabels('applications');
  const has = settings.account.hasPassword;
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>{L.accountsTitle}</h2>
        <p className="gc-muted" style={{ margin: 0 }}>
          {L.accountsText}
        </p>
        <div className="gc-field">
          <TextField label={L.emailLabel} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mailbox || L.emailPlaceholder} />
          <Hint>
            {fill(L.emailHint, { mailbox: mailbox ? ` (${mailbox})` : '' })}
            {mailbox ? '' : L.noMailboxHint}.
          </Hint>
        </div>
        <div className="gc-field">
          <TextField
            label={L.passwordLabel}
            type="password"
            autoComplete="new-password"
            value={password}
            disabled={generatePassword}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={generatePassword ? L.passwordGenerated : has ? L.passwordSaved : L.passwordSame}
          />
          <Hint>{L.passwordHint}</Hint>
        </div>
        <Switch label={L.generate} checked={generatePassword} onChange={(e) => setGeneratePassword(e.target.checked)} />
        <SaveBar
          saving={saving}
          error={error}
          label={L.save} savingLabel={L.saving}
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
  const L = useLabels('applications');
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>{L.cvTitle}</h2>
        <OptionSelect label={L.keepFor} value={retention} options={CV_RETENTION_OPTIONS} onChange={setRetention} />
        <Hint>{L.cvHint}</Hint>
        <SaveBar saving={saving} error={error} label={L.save} savingLabel={L.saving} onSave={() => run(async () => onSaved(await api.settings.saveCvRetention({ retention })))} />
      </div>
    </Card>
  );
}

function SmtpCard({ settings, mailbox, onSaved }: { settings: Settings; mailbox: string; onSaved: (s: Settings) => void }) {
  const [host, setHost] = useState(settings.apply.smtpHost);
  const [port, setPort] = useState(String(settings.apply.smtpPort));
  const { saving, error, run } = useSave();
  const L = useLabels('applications');
  const portOk = /^\d+$/.test(port.trim()) && Number(port) >= 1 && Number(port) <= 65535;
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>{L.smtpTitle}</h2>
        <p className="gc-muted" style={{ margin: 0 }}>
          {L.smtpText}
          {mailbox ? ` (${mailbox})` : L.smtpNoMailbox}.
        </p>
        <div className="gc-row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div style={{ flex: 3 }}>
            <TextField label={L.smtpServer} value={host} placeholder={L.smtpPlaceholder} onChange={(e) => setHost(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <TextField label={L.port} type="number" min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} />
          </div>
        </div>
        <Hint>{L.smtpHint}</Hint>
        <SaveBar saving={saving} error={error} label={L.save} savingLabel={L.saving} disabled={!portOk} onSave={() => run(async () => onSaved(await api.settings.saveSmtp({ smtpHost: host.trim(), smtpPort: Number(port) })))} />
      </div>
    </Card>
  );
}

export function ApplicationsSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [mailbox, setMailbox] = useState('');
  const [error, setError] = useState<string | null>(null);
  const L = useLabels('applications');

  useEffect(() => {
    api.settings.applications().then(setSettings, (e: Error) => setError(e.message));
    api.settings.email().then((i) => setMailbox(i.email), () => undefined);
  }, []);

  return (
    <>
      <PageHeader title={L.title} description={L.description} actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />{L.back}</Link>} />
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

// Settings → Email Connector: provider, email + app password, Save (checks and syncs), Sync now, Disconnect, newest inbox
// messages. Ported from Job Spammer EmailConnectorSettings.tsx. The password is stored encrypted on the server.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, Icon, PageHeader, TextField } from '@gatecrasher/design';
import { EMAIL_PROVIDERS, type EmailConnectorInfo, type EmailProvider } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { Hint, StatusDot } from './common';

const SYNC_EVERY_MS = 5 * 60_000;
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function EmailConnectorSettings() {
  const [info, setInfo] = useState<EmailConnectorInfo | null>(null);
  const [provider, setProvider] = useState<EmailProvider>('gmail');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('993');
  const [busy, setBusy] = useState<'save' | 'sync' | 'disconnect' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  const run = async (what: 'save' | 'sync' | 'disconnect') => {
    setBusy(what);
    setError(null);
    try {
      if (what === 'save') {
        setInfo(await api.settings.saveEmail({ provider, email, password, host, port: Number(port) || 993 }));
        setPassword('');
      } else if (what === 'sync') {
        setInfo(await api.settings.syncEmail());
      } else {
        setInfo(await api.settings.disconnectEmail());
        setEmail('');
        setPassword('');
        setHost('');
        setPort('993');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  // Load the saved mailbox, sync if the last sync is old, then every few minutes while this page is open.
  useEffect(() => {
    api.settings.email().then((i) => {
      setInfo(i);
      if (i.email) {
        setProvider(i.provider);
        setEmail(i.email);
        setHost(i.host);
        setPort(String(i.port));
      }
      if (i.hasPassword && (!i.lastSyncAt || Date.now() - i.lastSyncAt > SYNC_EVERY_MS)) void run('sync');
    }, (e: Error) => setError(e.message));
    const t = setInterval(() => {
      if (!busyRef.current) api.settings.email().then((i) => { if (i.hasPassword && i.status === 'connected') void run('sync'); }, () => undefined);
    }, SYNC_EVERY_MS);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const p = EMAIL_PROVIDERS.find((o) => o.value === provider) ?? EMAIL_PROVIDERS[0]!;
  const custom = provider === 'custom';
  const hasSaved = !!info?.hasPassword;
  const canSave = !busy && email.trim() !== '' && (password.trim() !== '' || hasSaved) && (!custom || host.trim() !== '');
  const syncing = busy === 'sync';

  return (
    <>
      <PageHeader
        title="Email Connector"
        description="Mailbox used for verification emails, such as verification codes."
        actions={<Link to=".." className="gc-btn"><Icon name="back" />Back</Link>}
      />
      <div className="gc-stack" style={{ gap: 24 }}>
        <Card title="Mailbox" actions={<StatusDot status={busy === 'save' || syncing ? 'checking' : info?.status ?? 'missing'} title={info?.message} />}>
          <div className="gc-stack">
            <div className="gc-field">
              <label>Provider</label>
              <div className="gc-row" style={{ gap: 8 }}>
                {EMAIL_PROVIDERS.map((o) => (
                  <button key={o.value} type="button" aria-pressed={provider === o.value} className={`gc-pill ${provider === o.value ? 'gc-pill--active' : ''}`} onClick={() => setProvider(o.value)}>
                    {o.label}
                  </button>
                ))}
              </div>
              <Hint>{p.help}</Hint>
            </div>
            <TextField label="Email address" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" />
            <TextField
              label="App password"
              type="password"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={hasSaved ? 'Saved — type a new one to replace it' : 'e.g. abcd efgh ijkl mnop'}
            />
            {custom && (
              <div className="gc-grid-2">
                <TextField label="IMAP server" value={host} onChange={(e) => setHost(e.target.value)} placeholder="imap.example.com" />
                <TextField label="Port (SSL/TLS)" inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} />
              </div>
            )}
            {info?.message && <Hint>{info.message}</Hint>}
            {error && <span className="gc-error-text">{error}</span>}
            <div className="gc-row" style={{ gap: 8, justifyContent: hasSaved ? 'space-between' : 'flex-end' }}>
              {hasSaved && <Button variant="danger" disabled={!!busy} onClick={() => void run('disconnect')}>Disconnect</Button>}
              <Button variant="primary" disabled={!canSave} onClick={() => void run('save')}>{busy === 'save' ? 'Connecting…' : 'Save'}</Button>
            </div>
          </div>
        </Card>

        {hasSaved && (
          <Card
            title="Inbox"
            description={`${info?.lastSyncAt ? `Last synced ${when(info.lastSyncAt)}` : 'Not synced yet'} · syncs when you open this page and every 5 minutes while it's open`}
            actions={<Button disabled={!!busy} onClick={() => void run('sync')}>{syncing ? 'Syncing…' : 'Sync now'}</Button>}
          >
            {info?.messages.length ? (
              <ul className="gc-mail-list">
                {info.messages.map((m) => (
                  <li key={m.uid}>
                    <div className="gc-mail-list__main">
                      <div className="gc-mail-list__subject">{m.subject}</div>
                      <div className="gc-muted gc-mail-list__from">{m.from}</div>
                    </div>
                    <span className="gc-muted gc-mail-list__date">{m.date ? when(m.date) : ''}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>No messages synced.</EmptyState>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

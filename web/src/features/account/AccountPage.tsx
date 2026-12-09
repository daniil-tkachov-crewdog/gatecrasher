// Account tab: name + email, change password, workflow statistics, plan, pause subscription, delete account.
// Plan and tokens are placeholders until the payment provider is wired up.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, Modal, PageHeader, Stat, TextField } from '@gatecrasher/design';
import { api, type AccountOverview } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { signOut } from '../auth/AuthProvider';
import { refreshAccount, setAccount, useAccount } from './accountStore';

// Wording from the Pricing page.
const PLAN_INFO: Record<AccountOverview['plan'], { name: string; price: string; features: string }> = {
  free: { name: 'Free', price: '£0 forever', features: '3 tokens per month · Tokens reset every month' },
  pro: { name: 'Pro', price: '£39 / month', features: '200 tokens per month · Tokens reset every month · £0.195 per token' },
  custom: { name: 'Custom tokens', price: '£0.25 per token', features: '1 token = 1 full application' },
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function ProfileCard({ account }: { account: AccountOverview }) {
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [busy, setBusy] = useState<'name' | 'email' | null>(null);
  const [msg, setMsg] = useState<{ field: 'name' | 'email'; ok: boolean; text: string } | null>(null);

  useEffect(() => setName(account.name), [account.name]);
  useEffect(() => setEmail(account.email), [account.email]);

  const saveName = async () => {
    setBusy('name');
    setMsg(null);
    try {
      await api.account.saveName(name);
      setAccount({ ...account, name: name.trim() });
      setMsg({ field: 'name', ok: true, text: 'Saved' });
    } catch (e) {
      setMsg({ field: 'name', ok: false, text: errText(e) });
    }
    setBusy(null);
  };

  // Changes the login email; Supabase keeps public.users.email in sync once the change is confirmed.
  const saveEmail = async () => {
    setBusy('email');
    setMsg(null);
    const { data, error } = await supabase.auth.updateUser({ email: email.trim() });
    setBusy(null);
    if (error) return setMsg({ field: 'email', ok: false, text: error.message });
    if (data.user?.email === email.trim()) {
      await refreshAccount();
      setMsg({ field: 'email', ok: true, text: 'Saved' });
    } else {
      setMsg({ field: 'email', ok: true, text: 'Check your inbox to confirm the new email' });
    }
  };

  const note = (field: 'name' | 'email') =>
    msg?.field === field && <span className={msg.ok ? 'gc-text--success' : 'gc-error-text'}>{msg.text}</span>;

  return (
    <Card>
      <div className="gc-stack" style={{ gap: 16 }}>
        <div className="account-field">
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <Button onClick={() => void saveName()} disabled={busy !== null || name.trim() === account.name}>{busy === 'name' ? 'Saving…' : 'Save'}</Button>
        </div>
        {note('name')}
        <div className="account-field">
          <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Button onClick={() => void saveEmail()} disabled={busy !== null || !email.trim() || email.trim() === account.email}>{busy === 'email' ? 'Saving…' : 'Save'}</Button>
        </div>
        {note('email')}
        <div>
          <Link to="password" className="gc-btn">Change password</Link>
        </div>
      </div>
    </Card>
  );
}

function PlanCard({ account }: { account: AccountOverview }) {
  const info = PLAN_INFO[account.plan];
  return (
    <Card
      title="Your plan"
      actions={account.plan === 'free' ? <Link to="/pricing" className="gc-btn gc-btn--primary">Upgrade to Pro</Link> : undefined}
    >
      <div className="gc-stack" style={{ gap: 4 }}>
        <div className="account-plan__name">{info.name} plan</div>
        <div className="gc-muted">{info.price}</div>
        <div className="gc-muted">{info.features}</div>
        {account.plan === 'pro' && account.pausedUntil && (
          <div className="gc-text--warning">Paused until {formatDate(account.pausedUntil)}</div>
        )}
      </div>
    </Card>
  );
}

export function AccountPage() {
  const { account, error } = useAccount();
  const [confirm, setConfirm] = useState<'pause' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setConfirm(null);
    setActionError(null);
  };

  const pause = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api.account.pauseSubscription();
      await refreshAccount();
      setConfirm(null);
    } catch (e) {
      setActionError(errText(e));
    }
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api.account.deleteAccount();
      setAccount(null);
      await signOut();
    } catch (e) {
      setActionError(errText(e));
      setBusy(false);
    }
  };

  if (!account) {
    return (
      <>
        <PageHeader title="Account" />
        <EmptyState>{error ?? 'Loading…'}</EmptyState>
      </>
    );
  }

  const paused = Boolean(account.pausedUntil);
  return (
    <>
      <PageHeader title="Account" />
      <div className="gc-stack" style={{ gap: 20 }}>
        <ProfileCard account={account} />

        <Card title="Statistics">
          <div className="admin-stats">
            <Stat label="Workflows run" value={account.stats.workflows} />
            <Stat label="Successful applications" value={account.stats.submitted} />
            <Stat label="Unsuccessful applications" value={account.stats.unsuccessful} />
            <Stat label="Workflow errors" value={account.stats.errors} />
          </div>
        </Card>

        <PlanCard account={account} />

        <div className="gc-stack account-danger" style={{ gap: 12 }}>
          {account.plan === 'pro' && (
            <div className="gc-stack" style={{ gap: 4 }}>
              <div><Button onClick={() => setConfirm('pause')} disabled={paused}>{paused ? 'Subscription paused' : 'Pause your subscription'}</Button></div>
              <span className="gc-muted">The pause lasts 1 month only, then your subscription resumes automatically.</span>
            </div>
          )}
          <div><Button variant="danger" onClick={() => setConfirm('delete')}>Delete your account</Button></div>
        </div>
      </div>

      {confirm === 'pause' && (
        <Modal
          title="Pause your subscription?"
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={busy}>Cancel</Button>
              <Button variant="primary" onClick={() => void pause()} disabled={busy}>{busy ? 'Pausing…' : 'Pause for 1 month'}</Button>
            </>
          }
        >
          <p>Your subscription will be paused for 1 month only, then it resumes automatically.</p>
          {actionError && <p className="gc-error-text">{actionError}</p>}
        </Modal>
      )}
      {confirm === 'delete' && (
        <Modal
          title="Delete your account?"
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={() => void remove()} disabled={busy}>{busy ? 'Deleting…' : 'Delete permanently'}</Button>
            </>
          }
        >
          <p>This permanently deletes your account and all your data: CVs, reports, logs, settings, website accounts and workflow history. This cannot be undone.</p>
          {actionError && <p className="gc-error-text">{actionError}</p>}
        </Modal>
      )}
    </>
  );
}

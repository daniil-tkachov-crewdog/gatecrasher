// Account tab: name + email, change password, workflow statistics, plan, pause subscription, delete account.
// Plan comes from Stripe (set by the server's webhook); "Manage subscription" opens Stripe's customer portal.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, Modal, PageHeader, Stat, TextField } from '@gatecrasher/design';
import { api, type AccountOverview } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { signOut } from '../auth/AuthProvider';
import { refreshAccount, setAccount, useAccount } from './accountStore';
import { fill, useIsHidden, useLabels } from '../../lib/ui';


const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function ProfileCard({ account }: { account: AccountOverview }) {
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [busy, setBusy] = useState<'name' | 'email' | null>(null);
  const [msg, setMsg] = useState<{ field: 'name' | 'email'; ok: boolean; text: string } | null>(null);
  const L = useLabels('account');
  const canChangePassword = !useIsHidden()('changePassword');

  useEffect(() => setName(account.name), [account.name]);
  useEffect(() => setEmail(account.email), [account.email]);

  const saveName = async () => {
    setBusy('name');
    setMsg(null);
    try {
      await api.account.saveName(name);
      setAccount({ ...account, name: name.trim() });
      setMsg({ field: 'name', ok: true, text: L.saved });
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
      setMsg({ field: 'email', ok: true, text: L.saved });
    } else {
      setMsg({ field: 'email', ok: true, text: L.confirmEmail });
    }
  };

  const note = (field: 'name' | 'email') =>
    msg?.field === field && <span className={msg.ok ? 'gc-text--success' : 'gc-error-text'}>{msg.text}</span>;

  return (
    <Card>
      <div className="gc-stack" style={{ gap: 16 }}>
        <div className="account-field">
          <TextField label={L.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <Button onClick={() => void saveName()} disabled={busy !== null || name.trim() === account.name}>{busy === 'name' ? L.saving : L.save}</Button>
        </div>
        {note('name')}
        <div className="account-field">
          <TextField label={L.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Button onClick={() => void saveEmail()} disabled={busy !== null || !email.trim() || email.trim() === account.email}>{busy === 'email' ? L.saving : L.save}</Button>
        </div>
        {note('email')}
        {canChangePassword && (
          <div>
            <Link to="password" className="gc-btn">{L.changePassword}</Link>
          </div>
        )}
      </div>
    </Card>
  );
}

function PlanCard({ account }: { account: AccountOverview }) {
  const L = useLabels('account');
  const pricingHidden = useIsHidden()('pricing');
  const info = {
    free: { name: L.planFreeName, price: L.planFreePrice, features: L.planFreeFeatures },
    pro: { name: L.planProName, price: L.planProPrice, features: L.planProFeatures },
    custom: { name: L.planCustomName, price: L.planCustomPrice, features: L.planCustomFeatures },
  }[account.plan];
  const [params, setParams] = useSearchParams();
  const justPaid = params.get('checkout') === 'success';
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Back from Stripe Checkout: the webhook may land a moment later, so refresh a few times.
  useEffect(() => {
    if (!justPaid || account.plan === 'pro') return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      void refreshAccount();
      if (n >= 10) clearInterval(t);
    }, 2000);
    return () => clearInterval(t);
  }, [justPaid, account.plan]);

  const manage = async () => {
    setOpening(true);
    setError(null);
    try {
      window.location.href = (await api.billing.portal()).url;
    } catch (e) {
      setError(errText(e));
      setOpening(false);
    }
  };

  const { periodEnd, cancelAtPeriodEnd, hasCustomer } = account.billing;
  const actions =
    account.plan === 'free' && !pricingHidden ? (
      <Link to="/pricing" className="gc-btn gc-btn--primary">{L.upgrade}</Link>
    ) : hasCustomer ? (
      <Button onClick={() => void manage()} disabled={opening}>{opening ? L.opening : L.manage}</Button>
    ) : undefined;
  return (
    <Card title={L.planTitle} actions={actions}>
      <div className="gc-stack" style={{ gap: 4 }}>
        {justPaid && (
          <div className="gc-alert" role="status" onClick={() => setParams({}, { replace: true })}>{L.checkoutSuccess}</div>
        )}
        <div className="account-plan__name">{fill(L.planName, { name: info.name })}</div>
        <div className="gc-muted">{info.price}</div>
        <div className="gc-muted">{info.features}</div>
        {account.plan === 'pro' && periodEnd && !account.pausedUntil && (
          <div className={cancelAtPeriodEnd ? 'gc-text--warning' : 'gc-muted'}>
            {fill(cancelAtPeriodEnd ? L.endsOn : L.renews, { date: formatDate(periodEnd) })}
          </div>
        )}
        {account.plan === 'pro' && account.pausedUntil && (
          <div className="gc-text--warning">{fill(L.pausedUntil, { date: formatDate(account.pausedUntil) })}</div>
        )}
        {error && <p className="gc-error-text">{error}</p>}
      </div>
    </Card>
  );
}

export function AccountPage() {
  const { account, error } = useAccount();
  const [confirm, setConfirm] = useState<'pause' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const L = useLabels('account');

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
        <PageHeader title={L.title} />
        <EmptyState>{error ?? L.loading}</EmptyState>
      </>
    );
  }

  const paused = Boolean(account.pausedUntil);
  return (
    <>
      <PageHeader title={L.title} />
      <div className="gc-stack" style={{ gap: 20 }}>
        <ProfileCard account={account} />

        <Card title={L.statsTitle}>
          <div className="admin-stats">
            <Stat label={L.statWorkflows} value={account.stats.workflows} />
            <Stat label={L.statSubmitted} value={account.stats.submitted} />
            <Stat label={L.statUnsuccessful} value={account.stats.unsuccessful} />
            <Stat label={L.statErrors} value={account.stats.errors} />
          </div>
        </Card>

        <PlanCard account={account} />

        <div className="gc-stack account-danger" style={{ gap: 12 }}>
          {account.plan === 'pro' && (
            <div className="gc-stack" style={{ gap: 4 }}>
              <div><Button onClick={() => setConfirm('pause')} disabled={paused}>{paused ? L.paused : L.pause}</Button></div>
              <span className="gc-muted">{L.pauseHint}</span>
            </div>
          )}
          <div><Button variant="danger" onClick={() => setConfirm('delete')}>{L.delete}</Button></div>
        </div>
      </div>

      {confirm === 'pause' && (
        <Modal
          title={L.pauseTitle}
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={busy}>{L.cancel}</Button>
              <Button variant="primary" onClick={() => void pause()} disabled={busy}>{busy ? L.pausing : L.pauseConfirm}</Button>
            </>
          }
        >
          <p>{L.pauseText}</p>
          {actionError && <p className="gc-error-text">{actionError}</p>}
        </Modal>
      )}
      {confirm === 'delete' && (
        <Modal
          title={L.deleteTitle}
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={busy}>{L.cancel}</Button>
              <Button variant="danger" onClick={() => void remove()} disabled={busy}>{busy ? L.deleting : L.deleteConfirm}</Button>
            </>
          }
        >
          <p>{L.deleteText}</p>
          {actionError && <p className="gc-error-text">{actionError}</p>}
        </Modal>
      )}
    </>
  );
}

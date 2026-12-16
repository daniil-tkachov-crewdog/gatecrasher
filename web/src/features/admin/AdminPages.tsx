import { useEffect, useState } from 'react';
import { Button, Card, EmptyState, PageHeader, Stat } from '@gatecrasher/design';
import type { AdminAiSettings } from '@gatecrasher/scripts/contracts';
import { ModelSelect, StatusDot } from '../settings/components/common';
import { adminApi, type AdminAiInfo, type AdminUser, type UserPlan } from './adminApi';
import { Loading, SaveRow, Tick, useStep } from './StepForms';

function useUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.users().then(setUsers, (e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load users'));
  }, []);
  return { users, setUsers, error, setError };
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString() : '—');

export function AdminDashboardPage() {
  const { users, error } = useUsers();
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const count = (f: (u: AdminUser) => boolean) => (users ? users.filter(f).length : '…');
  return (
    <div className="gc-stack">
      <PageHeader title="Dashboard" description="Overview of Gatecrasher." />
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <div className="admin-stats">
        <Card><Stat label="Total users" value={users ? users.length : '…'} /></Card>
        <Card><Stat label="New this week" value={count((u) => Date.parse(u.createdAt) > weekAgo)} /></Card>
        <Card><Stat label="Active this week" value={count((u) => !!u.lastSignInAt && Date.parse(u.lastSignInAt) > weekAgo)} /></Card>
        <Card><Stat label="Unconfirmed" value={count((u) => !u.confirmed)} /></Card>
      </div>
    </div>
  );
}

const PLAN_LABEL: Record<UserPlan, string> = { freemium: 'Free', pro: 'Pro', custom: 'Custom tokens' };

export function AdminUsersPage() {
  const { users, setUsers, error, setError } = useUsers();
  const setPlan = async (id: string, plan: 'freemium' | 'pro') => {
    setError(null);
    try {
      const r = await adminApi.setPlan(id, plan);
      setUsers((list) => list && list.map((u) => (u.id === id ? { ...u, plan: r.plan } : u)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the plan');
    }
  };
  return (
    <div className="gc-stack">
      <PageHeader title="Users" description={users ? `${users.length} registered users.` : 'All registered users.'} />
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      {!users ? <Card><EmptyState>Loading…</EmptyState></Card> : users.length === 0 ? <Card><EmptyState>No users yet.</EmptyState></Card> : (
        <div className="admin-grid">
          <table>
            <thead>
              <tr><th>Email</th><th>Name</th><th>Plan</th><th>Applications this month</th><th>Created</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td title={u.email}>{u.email}</td>
                  <td title={u.name}>{u.name || <span className="admin-grid__null">NULL</span>}</td>
                  <td>
                    <select className={`admin-plan admin-plan--${u.plan}`} value={u.plan} onChange={(e) => void setPlan(u.id, e.target.value as 'freemium' | 'pro')} aria-label={`Plan of ${u.email}`}>
                      {u.plan === 'custom' && <option value="custom" disabled>{PLAN_LABEL.custom}</option>}
                      <option value="freemium">{PLAN_LABEL.freemium}</option>
                      <option value="pro">{PLAN_LABEL.pro}</option>
                    </select>
                  </td>
                  <td>{u.submittedThisMonth}</td>
                  <td title={u.createdAt}>{fmt(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** AI key state (Render env var AI_API_KEY) with a Check button, and the default model / web search of every AI call. */
function AiCard() {
  const [info, setInfo] = useState<AdminAiInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = useStep<AdminAiSettings>('ai');
  useEffect(() => {
    adminApi.ai().then(setInfo, (e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, []);
  const check = async () => {
    setChecking(true);
    setError(null);
    try {
      setInfo(await adminApi.checkAi());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check failed');
    } finally {
      setChecking(false);
    }
  };
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>AI</h2>
        <p className="gc-muted" style={{ margin: 0 }}>
          Every user's workflow uses the keys set on the server as environment variables (Render): <code>AI_API_KEY</code> for ChatGPT (OpenAI) and <code>GEMINI_API_KEY</code> for Gemini (Google). Change them there.
        </p>
        {info && (
          <>
            <div className="gc-row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <span>ChatGPT</span>
              <StatusDot status={checking ? 'checking' : info.status} title={info.message || undefined} />
              <code>{info.keySet ? info.maskedKey : 'AI_API_KEY is not set'}</code>
            </div>
            {info.message && <p className="gc-muted" style={{ margin: 0 }}>{info.message}</p>}
            <div className="gc-row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <span>Gemini</span>
              <StatusDot status={checking ? 'checking' : info.gemini.status} title={info.gemini.message || undefined} />
              <code>{info.gemini.keySet ? info.gemini.maskedKey : 'GEMINI_API_KEY is not set'}</code>
            </div>
            {info.gemini.message && <p className="gc-muted" style={{ margin: 0 }}>{info.gemini.message}</p>}
            {(info.keySet || info.gemini.keySet) && (
              <div><Button onClick={() => void check()} disabled={checking}>{checking ? 'Checking…' : 'Check keys'}</Button></div>
            )}
          </>
        )}
        {error && <p className="gc-alert gc-alert--danger">{error}</p>}
        {!s.value ? <Loading error={s.error} /> : (
          <>
            <div className="gc-field">
              <ModelSelect label="Default model" noDefault value={s.value.model} onChange={(model) => s.setValue({ ...s.value!, model })} models={info?.models ?? []} defaultModel="" />
              <span className="gc-hint">Used by every AI call whose step model is "Default model".</span>
            </div>
            <ul className="admin-ticks">
              <Tick label="Web search by default" hint="AI calls set to the admin default may search the web" checked={s.value.webSearch} onChange={(webSearch) => s.setValue({ ...s.value!, webSearch })} />
            </ul>
            <SaveRow dirty={JSON.stringify(s.value) !== JSON.stringify(s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(s.value!)} onCancel={s.cancel} />
          </>
        )}
      </div>
    </Card>
  );
}

export function AdminSettingsPage() {
  return (
    <div className="gc-stack">
      <PageHeader title="Settings" description="Admin settings." />
      <AiCard />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Card, EmptyState, PageHeader, Stat } from '@gatecrasher/design';
import { adminApi, type AdminUser, type UserPlan } from './adminApi';

function useUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.users().then(setUsers, (e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load users'));
  }, []);
  return { users, error };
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

const PLAN_LABEL: Record<UserPlan, string> = { freemium: 'Freemium', pro: 'Pro', custom: 'Custom tokens' };

export function AdminUsersPage() {
  const { users, error } = useUsers();
  return (
    <div className="gc-stack">
      <PageHeader title="Users" description={users ? `${users.length} registered users.` : 'All registered users.'} />
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      {!users ? <Card><EmptyState>Loading…</EmptyState></Card> : users.length === 0 ? <Card><EmptyState>No users yet.</EmptyState></Card> : (
        <div className="admin-grid">
          <table>
            <thead>
              <tr><th>Email</th><th>Name</th><th>Status</th><th>Created</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td title={u.email}>{u.email}</td>
                  <td title={u.name}>{u.name || <span className="admin-grid__null">NULL</span>}</td>
                  <td><span className={`admin-plan admin-plan--${u.plan}`}>{PLAN_LABEL[u.plan]}</span></td>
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

export function AdminSettingsPage() {
  return (
    <div className="gc-stack">
      <PageHeader title="Settings" description="Admin settings." />
      <Card><EmptyState>Nothing here yet.</EmptyState></Card>
    </div>
  );
}

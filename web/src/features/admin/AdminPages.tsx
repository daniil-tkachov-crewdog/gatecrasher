import { useEffect, useState } from 'react';
import { Card, EmptyState, PageHeader, Stat, Table } from '@gatecrasher/design';
import { adminApi, type AdminUser } from './adminApi';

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

export function AdminWorkflowPage() {
  return (
    <div className="gc-stack">
      <PageHeader title="Workflow" description="Workflow controls for all users." />
      <Card><EmptyState>Nothing here yet.</EmptyState></Card>
    </div>
  );
}

export function AdminUsersPage() {
  const { users, error } = useUsers();
  return (
    <div className="gc-stack">
      <PageHeader title="Users" description={users ? `${users.length} registered users.` : 'All registered users.'} />
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <Card>
        {!users ? <EmptyState>Loading…</EmptyState> : users.length === 0 ? <EmptyState>No users yet.</EmptyState> : (
          <Table
            columns={['Email', 'Name', 'Signed up', 'Last sign-in', 'Confirmed']}
            rows={users.map((u) => [u.email, u.name || '—', fmt(u.createdAt), fmt(u.lastSignInAt), u.confirmed ? 'Yes' : 'No'])}
          />
        )}
      </Card>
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

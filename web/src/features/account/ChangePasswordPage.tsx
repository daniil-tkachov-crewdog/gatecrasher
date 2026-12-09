// Account → Change password: checks the current password, then sets the new one.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Icon, PageHeader, TextField } from '@gatecrasher/design';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthProvider';

export function ChangePasswordPage() {
  const { session } = useAuth();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (password !== confirm) return setError('New passwords do not match.');
    if (password === current) return setError('The new password must be different from the current one.');
    const email = session?.user.email;
    if (!email) return setError('Not signed in.');
    setBusy(true);
    const check = await supabase.auth.signInWithPassword({ email, password: current });
    if (check.error) {
      setBusy(false);
      return setError('Current password is incorrect.');
    }
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setCurrent('');
    setPassword('');
    setConfirm('');
    setDone(true);
  };

  return (
    <>
      <PageHeader title="Change password" actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link>} />
      <Card>
        <form className="gc-stack" onSubmit={submit} style={{ maxWidth: 420 }}>
          <TextField label="Current password" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          <TextField label="New password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <TextField label="Confirm new password" type="password" required minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          {error && <p className="gc-alert gc-alert--danger">{error}</p>}
          {done && <p className="gc-text--success">Password updated.</p>}
          <div><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Please wait…' : 'Update password'}</Button></div>
        </form>
      </Card>
    </>
  );
}

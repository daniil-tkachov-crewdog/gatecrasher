// Account → Change password: checks the current password, then sets the new one.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Icon, PageHeader, TextField } from '@gatecrasher/design';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLabels } from '../../lib/ui';

export function ChangePasswordPage() {
  const { session } = useAuth();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const L = useLabels('changePassword');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (password !== confirm) return setError(L.mismatch);
    if (password === current) return setError(L.same);
    const email = session?.user.email;
    if (!email) return setError(L.notSignedIn);
    setBusy(true);
    const check = await supabase.auth.signInWithPassword({ email, password: current });
    if (check.error) {
      setBusy(false);
      return setError(L.incorrect);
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
      <PageHeader title={L.title} actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />{L.back}</Link>} />
      <Card>
        <form className="gc-stack" onSubmit={submit} style={{ maxWidth: 420 }}>
          <TextField label={L.current} type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          <TextField label={L.newPassword} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <TextField label={L.confirm} type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          {error && <p className="gc-alert gc-alert--danger">{error}</p>}
          {done && <p className="gc-text--success">{L.updated}</p>}
          <div><Button type="submit" variant="primary" disabled={busy}>{busy ? L.wait : L.submit}</Button></div>
        </form>
      </Card>
    </>
  );
}

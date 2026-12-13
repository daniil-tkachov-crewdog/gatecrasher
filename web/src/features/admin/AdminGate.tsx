// Login wall for /admin: checks the saved admin token, otherwise shows the admin login form.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, TextField } from '@gatecrasher/design';
import { adminApi, adminToken } from './adminApi';
import { ThemeToggle } from '../../lib/theme';

type State = 'checking' | 'signed-out' | 'signed-in';

export function AdminGate({ children }: { children: (signOut: () => void) => ReactNode }) {
  const [state, setState] = useState<State>(adminToken.get() ? 'checking' : 'signed-out');

  useEffect(() => {
    if (state !== 'checking') return;
    adminApi.me().then(() => setState('signed-in'), () => { adminToken.clear(); setState('signed-out'); });
  }, [state]);

  const signOut = () => { adminToken.clear(); setState('signed-out'); };

  if (state === 'checking') return null;
  if (state === 'signed-in') return <>{children(signOut)}</>;
  return <AdminLogin onSignedIn={() => setState('signed-in')} />;
}

function AdminLogin({ onSignedIn }: { onSignedIn: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await adminApi.login(username, password);
      adminToken.set(token);
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="app-topbar"><ThemeToggle /></div>
      <Link to="/" className="brand">Gatecrasher</Link>
      <div className="gc-card auth-card">
        <h1>Admin</h1>
        <p>Restricted area. Sign in to continue.</p>
        <form className="gc-stack" onSubmit={submit}>
          <TextField label="Username" required value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          <TextField label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          {error && <p className="gc-alert gc-alert--danger">{error}</p>}
          <Button type="submit" variant="primary" disabled={busy} style={{ marginTop: 4 }}>{busy ? 'Please wait…' : 'Sign in'}</Button>
        </form>
      </div>
      <Link to="/" className="auth-back">Back to home</Link>
    </div>
  );
}

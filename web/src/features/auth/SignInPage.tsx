import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button, TextField } from '@gatecrasher/design';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthProvider';

type Mode = 'sign-in' | 'sign-up';

export function SignInPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/app';
  const [mode, setMode] = useState<Mode>('sign-in');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (session) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const res =
      mode === 'sign-in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    setBusy(false);
    if (res.error) return setError(res.error.message);
    if (res.data.session) navigate(from, { replace: true });
    else setNotice('Check your email to confirm your account, then sign in.');
  };

  const signIn = mode === 'sign-in';
  return (
    <div className="auth-wrap">
      <Link to="/" className="brand">Gatecrasher</Link>
      <div className="gc-card auth-card">
        <h1>{signIn ? 'Sign in' : 'Create account'}</h1>
        <p>{signIn ? 'Welcome back to Gatecrasher.' : 'Start applying with Gatecrasher.'}</p>
        <form className="gc-stack" onSubmit={submit}>
          {!signIn && <TextField label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />}
          <TextField label="Email" type="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <TextField label="Password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={signIn ? 'current-password' : 'new-password'} />
          {error && <p className="gc-alert gc-alert--danger">{error}</p>}
          {notice && <p className="gc-alert">{notice}</p>}
          <Button type="submit" variant="primary" disabled={busy} style={{ marginTop: 4 }}>{busy ? 'Please wait…' : signIn ? 'Sign in' : 'Create account'}</Button>
          <Button onClick={() => { setMode(signIn ? 'sign-up' : 'sign-in'); setError(null); setNotice(null); }}>
            {signIn ? 'Create account' : 'I already have an account'}
          </Button>
        </form>
      </div>
      <Link to="/" className="auth-back">Back to home</Link>
    </div>
  );
}

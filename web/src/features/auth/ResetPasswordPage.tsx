// Landing page for the password reset email link: Supabase signs the user in from the link, then they set a new password here.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, TextField } from '@gatecrasher/design';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthProvider';

export function ResetPasswordPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    navigate('/app', { replace: true });
  };

  return (
    <div className="auth-wrap">
      <Link to="/" className="brand">Gatecrasher</Link>
      <div className="gc-card auth-card">
        <h1>Set a new password</h1>
        {loading ? (
          <p>Checking your reset link…</p>
        ) : !session ? (
          <>
            <p>This reset link is invalid or has expired.</p>
            <Link to="/sign-in" className="gc-btn gc-btn--primary" style={{ marginTop: 24, width: '100%' }}>Back to sign in</Link>
          </>
        ) : (
          <>
            <p>Choose a new password for your account.</p>
            <form className="gc-stack" onSubmit={submit}>
              <TextField label="New password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <TextField label="Confirm password" type="password" required minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
              {error && <p className="gc-alert gc-alert--danger">{error}</p>}
              <Button type="submit" variant="primary" disabled={busy} style={{ marginTop: 4 }}>{busy ? 'Please wait…' : 'Update password'}</Button>
            </form>
          </>
        )}
      </div>
      <Link to="/" className="auth-back">Back to home</Link>
    </div>
  );
}

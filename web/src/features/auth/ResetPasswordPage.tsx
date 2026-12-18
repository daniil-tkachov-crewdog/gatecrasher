// Landing page for the password reset email link: Supabase signs the user in from the link, then they set a new password here.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthProvider';
import { AuthLayout } from './components/AuthLayout';
import { useLabels } from '../../lib/ui';

export function ResetPasswordPage() {
  const { session, loading } = useAuth();
  const L = useLabels('resetPassword');
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError(L.mismatch);
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    navigate('/app', { replace: true });
  };

  return (
    <AuthLayout>
      <h1>{L.title}</h1>
      {loading ? (
        <p className="a-sub"><span className="l-dot" />{L.checking}</p>
      ) : !session ? (
        <>
          <p className="a-sub">{L.invalid}</p>
          <Link to="/sign-in" className="s-btn s-btn--dark s-btn--tall s-btn--block">{L.backToSignIn}</Link>
        </>
      ) : (
        <>
          <p className="a-sub">{L.sub}</p>
          <form className="s-form" onSubmit={submit}>
            <label className="s-field">{L.newPassword}
              <input className="s-input" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </label>
            <label className="s-field">{L.confirmPassword}
              <input className="s-input" type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            </label>
            {error && <p className="s-alert s-alert--danger">{error}</p>}
            <button type="submit" className="s-btn s-btn--dark s-btn--tall" disabled={busy} style={{ marginTop: 4 }}>{busy ? L.wait : L.submit}</button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}

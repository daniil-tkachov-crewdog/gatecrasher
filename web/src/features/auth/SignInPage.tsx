import { Link } from 'react-router-dom';
import { Button, Card, TextField } from '@gatecrasher/design';

export function SignInPage() {
  return (
    <div className="auth-wrap">
      <Card title="Sign in" description="Welcome back to Gatecrasher.">
        <form className="gc-stack" onSubmit={(e) => e.preventDefault()}>
          <TextField label="Email" type="email" placeholder="you@example.com" />
          <TextField label="Password" type="password" />
          <Button type="submit" variant="primary">Sign in</Button>
          <Button>Create account</Button>
          <Link to="/" style={{ color: 'var(--muted)', textAlign: 'center' }}>Back to home</Link>
        </form>
      </Card>
    </div>
  );
}

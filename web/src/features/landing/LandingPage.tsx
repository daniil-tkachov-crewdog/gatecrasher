import { Link } from 'react-router-dom';
import { Button } from '@gatecrasher/design';

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-header">
        <span className="brand">Gatecrasher</span>
        <Link to="/sign-in"><Button variant="ghost">Sign in</Button></Link>
      </header>
      <section className="landing-hero">
        <h1>Your job search, on autopilot.</h1>
        <p>
          Gatecrasher finds open roles directly on company websites, tailors your CV to every job,
          and submits the applications for you.
        </p>
        <Link to="/app/dashboard"><Button variant="primary" size="lg">Get started</Button></Link>
      </section>
      <footer className="landing-footer">© Gatecrasher</footer>
    </div>
  );
}

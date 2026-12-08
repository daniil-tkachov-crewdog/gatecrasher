import { Link } from 'react-router-dom';
import { SiteFooter } from './components/SiteFooter';

const STEPS = [
  ['Find', 'Open roles are found directly on company websites.'],
  ['Tailor', 'Your CV is tailored to every job.'],
  ['Apply', 'Applications are submitted for you.'],
] as const;

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-header">
        <span className="brand">Gatecrasher</span>
        <nav className="landing-header__nav">
          <Link to="/pricing" className="gc-btn gc-btn--ghost">Pricing</Link>
          <Link to="/sign-in" className="gc-btn gc-btn--ghost">Sign in</Link>
        </nav>
      </header>
      <section className="landing-hero">
        <h1>Your job search, on autopilot.</h1>
        <p>Gatecrasher finds open roles directly on company websites, tailors your CV to every job, and submits the applications for you.</p>
        <div className="landing-hero__cta"><Link to="/app/dashboard" className="gc-btn gc-btn--primary gc-btn--lg">Get started</Link><Link to="/pricing" className="gc-btn gc-btn--lg">See pricing</Link></div>
      </section>
      <section className="landing-steps">
        {STEPS.map(([title, text], i) => (
          <div key={title} className="gc-card">
            <div className="landing-steps__num">{i + 1}</div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </section>
      <SiteFooter />
    </div>
  );
}

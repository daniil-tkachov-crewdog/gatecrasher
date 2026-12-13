import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { PricingPlans } from '../pricing/components/PricingPlans';

const Chevron = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
);
const FeatureIcon = ({ d, children }: { d?: string; children?: ReactNode }) => (
  <span className="s-icon-tile">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{d ? <path d={d} /> : children}</svg>
  </span>
);

// Live run demo in the hero (illustrative only).
const STAGES = [
  { label: 'Found', tone: 'found' },
  { label: 'Tailoring CV', tone: 'busy' },
  { label: 'Filling form', tone: 'busy' },
  { label: 'Applied', tone: 'done' },
] as const;
const SEQ = [0, 1, 2, 3, 3, 3];
const DEMO_RUNS: [string, string, string, number][] = [
  ['Senior Product Designer', 'Lumen Labs', 'careers.lumen.io', 0],
  ['Design Lead', 'Northwind', 'northwind.com/careers', 2],
  ['UX Researcher', 'Halcyon Health', 'jobs.halcyon.health', 4],
  ['Product Designer II', 'Foxglove', 'foxglove.dev/jobs', 1],
  ['Staff Designer', 'Tessellate', 'tessellate.io/careers', 3],
];

const FIND_ROWS = [
  ['Senior Product Designer', 'careers.lumen.io/jobs/4821', '2d ago'],
  ['Design Lead', 'northwind.com/careers/design-lead', '5h ago'],
  ['UX Researcher', 'jobs.halcyon.health/ux-r', '1d ago'],
];
const FORM_ROWS = [
  ['Full name', 'Alex Morgan'],
  ['Email', 'alex.morgan@email.com'],
  ['CV', 'Alex_Morgan_LumenLabs.pdf'],
  ['Why Lumen Labs?', 'I have spent five years building design…'],
];
const COMPARE = [
  ['Where roles come from', 'Company career sites', 'Aggregated listings', 'Wherever you look'],
  ['CV per application', 'Tailored to each job', 'One CV for everything', 'Tailored, if you have time'],
  ['Who fills in the form', 'Gatecrasher', 'You, or one-click apply', 'You'],
  ['Record of what was sent', 'Full log and live view', 'Limited', 'Your memory'],
];
const LOGS = [
  ['09:41', 'Found 12 roles on careers.lumen.io', 'Done', 'var(--success)'],
  ['09:42', 'Tailored CV for Senior Product Designer', 'Done', 'var(--success)'],
  ['09:44', 'Submitted application to Lumen Labs', 'Done', 'var(--success)'],
  ['09:45', 'Northwind form asks for a portfolio link', 'Needs you', 'var(--warning)'],
];
const COMPANIES = ['Lumen Labs', 'Northwind', 'Halcyon Health', 'Foxglove', 'Tessellate', 'Arcadia'];
const MAILS = [
  ['Lumen Labs', '10:12', 'Thanks for applying. Are you free for a call this week?', true],
  ['Foxglove', 'Yesterday', 'Your application for Product Designer II has been received', false],
  ['Tessellate', 'Mon', 'Next steps: portfolio review', true],
] as const;
const FAQS = [
  ['What counts as one token?', 'One token is one full application: finding the role, tailoring your CV to it, filling in the form and submitting it.'],
  ['Where do the jobs come from?', 'Open roles are found directly on company websites and their careers pages, not reposted from job boards. You can also add your own list of target companies.'],
  ['Can I see what was sent?', 'Yes. Every step is written to your logs, and the live browser view lets you watch applications as they happen.'],
  ['Do unused tokens roll over?', 'Free and Pro tokens reset every month. Custom tokens are a one-time purchase and are kept until you spend them.'],
  ['Can I cancel Pro?', 'Yes, you can cancel any time.'],
];

function LiveRun() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((t) => t + 1), 1500);
    return () => clearInterval(iv);
  }, []);
  const rows = DEMO_RUNS.map(([role, co, url, off]) => ({ role, co, url, ...STAGES[SEQ[(tick + off) % SEQ.length] ?? 0]! }));
  const active = rows.find((r) => r.label === 'Filling form') ?? rows.find((r) => r.label === 'Tailoring CV') ?? rows[0]!;
  const pct = [18, 46, 72, 94][tick % 4] ?? 0;

  return (
    <div className="l-demo" aria-hidden="true">
      <div className="l-demo__glow" />
      <div className="l-demo__frame">
        <div className="l-demo__top">
          <div className="l-demo__status"><span className="l-dot l-dot--ring" />Run in progress</div>
          <span className="l-demo__tokens">{186 - Math.floor(tick / 6)} tokens</span>
        </div>
        <div className="l-browser">
          <div className="l-browser__bar">
            <div className="l-browser__lights"><span /><span /><span /></div>
            <div className="l-url">{active.url}/apply</div>
          </div>
          <div className="l-browser__progress">
            <div className="l-browser__step"><span>{active.label} · {active.co}</span><span>{pct}%</span></div>
            <div className="l-bar"><div style={{ width: `${pct}%` }} /></div>
          </div>
        </div>
        <ul className="l-runs">
          {rows.map((r) => (
            <li key={r.role} className={`l-run${r.tone === 'busy' ? ' l-run--active' : ''}`}>
              <span className="l-avatar">{r.co[0]}</span>
              <div className="l-run__text">
                <div className="l-run__role">{r.role}</div>
                <div className="l-run__meta">{r.co} · {r.url}</div>
              </div>
              <span className={`l-badge l-badge--${r.tone}`}>{r.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <div className="l-faq__list">
      {FAQS.map(([q, a], i) => (
        <div key={q} className={`l-faq__item${open === i ? ' is-open' : ''}`}>
          <button type="button" className="l-faq__q" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            {q}
            <span className="l-faq__icon">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            </span>
          </button>
          {open === i && <p className="l-faq__a">{a}</p>}
        </div>
      ))}
    </div>
  );
}

export function LandingPage() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <div className="site">
      <SiteHeader />

      <section className="s-wrap l-hero">
        <div className="l-hero__copy">
          <div className="l-pill"><span>New</span>Watch every application live</div>
          <h1 className="s-display">Your job search, on autopilot.</h1>
          <p className="s-lead l-hero__lead">Gatecrasher finds open roles directly on company websites, tailors your CV to every job, and submits the applications for you.</p>
          <div className="l-hero__cta">
            <Link to="/app/dashboard" className="s-btn s-btn--dark s-btn--lg">Start applying free<Chevron /></Link>
            <a href="#how" className="s-btn s-btn--lg">See how it works</a>
          </div>
          <div className="l-hero__ticks">
            <span><span className="s-tick">✓</span>3 free applications every month</span>
            <span><span className="s-tick">✓</span>No card required</span>
          </div>
        </div>
        <LiveRun />
      </section>

      <section className="l-strip">
        <div className="s-wrap l-strip__inner">
          <p>Applies on the career sites companies already use</p>
          <div className="l-strip__names">
            {['Greenhouse', 'Lever', 'Workday', 'Ashby', 'SmartRecruiters', 'Teamtailor'].map((n) => <span key={n}>{n}</span>)}
          </div>
        </div>
      </section>

      <section id="how" className="s-wrap l-section">
        <div className="l-section__head">
          <div style={{ maxWidth: 680 }}>
            <p className="s-eyebrow">How it works</p>
            <h2 className="s-display s-h2">Three steps. You only do the first one.</h2>
          </div>
          <p className="l-section__aside">Tell Gatecrasher what you're looking for and upload your CV. It handles the rest and logs every step.</p>
        </div>
        <div className="l-steps">
          <div className="s-card l-step">
            <div className="l-step__head">
              <div className="l-step__title"><span>1</span><h3>Find</h3></div>
              <p>Open roles are found directly on company websites, not reposted from job boards.</p>
            </div>
            <div className="l-step__demo">
              {FIND_ROWS.map(([role, url, age]) => (
                <div key={url} className="l-mini">
                  <div><div className="l-mini__main">{role}</div><div className="l-mini__mono">{url}</div></div>
                  <span className="s-muted" style={{ flexShrink: 0, fontSize: 12 }}>{age}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="s-card l-step">
            <div className="l-step__head">
              <div className="l-step__title"><span>2</span><h3>Tailor</h3></div>
              <p>Your CV is tailored to every job, matching the language of the posting.</p>
            </div>
            <div className="l-step__demo l-step__demo--pad">
              <div className="l-cv">
                <div style={{ fontWeight: 600, fontSize: 14 }}>Alex Morgan</div>
                <div className="s-muted" style={{ fontSize: 12 }}>Senior Product Designer</div>
                <hr />
                <p>Led <span className="l-mark">design systems</span> work across 4 product teams.</p>
                <p>Ran <span className="l-mark">user research</span> that shaped the onboarding flow.</p>
                <p className="s-muted">Shipped <span className="l-mark">B2B SaaS</span> features end to end.</p>
              </div>
              <div className="l-note"><span className="l-dot" />3 keywords matched to Lumen Labs posting</div>
            </div>
          </div>
          <div className="s-card l-step">
            <div className="l-step__head">
              <div className="l-step__title"><span>3</span><h3>Apply</h3></div>
              <p>Applications are submitted for you. Forms filled, CV attached, sent.</p>
            </div>
            <div className="l-step__demo">
              {FORM_ROWS.map(([k, v]) => (
                <div key={k} className="l-mini">
                  <div><div className="l-mini__key">{k}</div><div className="l-mini__main">{v}</div></div>
                  <span className="l-mini__check">✓</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="l-dark-wrap">
        <div className="l-dark">
          <div className="l-dark__head">
            <h2 className="s-display s-h2">Job boards are where applications wait in line.</h2>
            <p>Gatecrasher goes around them: straight to the company's own careers page, with a CV written for that role.</p>
          </div>
          <div className="l-compare">
            <div className="l-compare__grid">
              <div className="is-key" />
              <div className="is-us l-compare__brand">Gatecrasher</div>
              <div className="is-head">Job boards</div>
              <div className="is-head">Doing it yourself</div>
              {COMPARE.map(([k, g, b, m]) => (
                <div key={k} style={{ display: 'contents' }}>
                  <div className="is-key is-row">{k}</div>
                  <div className="is-us is-row">{g}</div>
                  <div className="is-row">{b}</div>
                  <div className="is-row">{m}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="s-wrap l-section">
        <div style={{ maxWidth: 720 }}>
          <p className="s-eyebrow">Features</p>
          <h2 className="s-display s-h2">Autopilot, with the cockpit window open.</h2>
        </div>
        <div className="l-features">
          <div className="s-card l-feature--wide">
            <div>
              <FeatureIcon><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></FeatureIcon>
              <h3 style={{ marginTop: 20, fontWeight: 600, letterSpacing: '-.03em' }}>Live browser view</h3>
              <p>Watch Gatecrasher work in real time. See each careers page it opens, each field it fills, and each form it submits.</p>
            </div>
            <div className="l-live">
              <div className="l-live__bar">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#62625D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#62625D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
                <div className="l-url">careers.lumen.io/jobs/senior-product-designer/apply</div>
                <span className="l-live__rec">LIVE</span>
              </div>
              <div className="l-placeholder" style={{ aspectRatio: '16 / 9' }}><span>screen recording of live view</span></div>
            </div>
          </div>

          <div className="s-card l-feature">
            <FeatureIcon d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
            <h3>Every step logged</h3>
            <p>A timestamped record of what was found, what was sent, and anything that needs your attention.</p>
            <ul className="l-logs">
              {LOGS.map(([t, m, s, c]) => (
                <li key={t}><span>{t}</span><span>{m}</span><span style={{ color: c }}>{s}</span></li>
              ))}
            </ul>
          </div>

          <div className="s-card l-feature">
            <FeatureIcon><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></FeatureIcon>
            <h3>CVs in your style</h3>
            <p>Upload your CV or build one from scratch, pick a layout, and every tailored version keeps it.</p>
            <div className="l-cvstyles">
              {['Classic', 'Modern', 'Compact'].map((n, i) => (
                <div key={n} className={i === 0 ? 'is-on' : undefined}><div className="l-placeholder">cv preview</div><span>{n}</span></div>
              ))}
            </div>
          </div>

          <div className="s-card l-feature">
            <FeatureIcon><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></FeatureIcon>
            <h3>Your target companies</h3>
            <p>Add the companies you care about by URL or import a list. Gatecrasher watches their careers pages.</p>
            <div className="l-companies">
              {COMPANIES.map((c) => <span key={c}>{c}</span>)}
              <span className="is-add">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>Add source
              </span>
            </div>
          </div>

          <div className="s-card l-feature">
            <FeatureIcon d="M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4" />
            <h3>Replies in one place</h3>
            <p>Connect your email and Gatecrasher matches recruiter replies to the applications they belong to.</p>
            <ul className="l-mails">
              {MAILS.map(([from, t, s, hot]) => (
                <li key={from}>
                  <span className="l-dot" style={hot ? undefined : { background: 'var(--faint)' }} />
                  <div><div className="l-mails__top"><span>{from}</span><span>{t}</span></div><div className="l-mails__body">{s}</div></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="pricing" className="s-wrap l-section l-pricing">
        <div style={{ textAlign: 'center', maxWidth: 720, margin: '0 auto' }}>
          <p className="s-eyebrow">Pricing</p>
          <h2 className="s-display s-h2">Simple pricing</h2>
          <p className="s-muted" style={{ marginTop: 16, fontSize: 17 }}>1 token = 1 full application: job search, tailored CV, form filling and submission.</p>
        </div>
        <PricingPlans headingLevel="h3" />
      </section>

      <section id="faq" className="s-wrap l-section l-faq">
        <div>
          <p className="s-eyebrow">FAQ</p>
          <h2 className="s-display s-h2">Questions, answered.</h2>
          <p className="s-muted" style={{ marginTop: 16, fontSize: 16 }}>Something else? <Link to="/contact" className="s-link" style={{ color: 'var(--text)' }}>Contact us</Link>.</p>
        </div>
        <Faq />
      </section>

      <section className="l-dark-wrap">
        <div className="l-cta">
          <h2 className="s-display">Stop filling in forms. Start getting replies.</h2>
          <p>Your first 3 applications are on us, every month.</p>
          <Link to="/app/dashboard" className="s-btn s-btn--dark s-btn--lg">Get started free<Chevron /></Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

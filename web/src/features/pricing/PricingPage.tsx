import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter } from '../landing/components/SiteFooter';

// Token model: 1 token = 1 full application (job search, tailored CV, form filling and submission).
// Not wired to a payment provider yet.
const TOKEN_PRICE = 0.25;
const MIN_TOKENS = 20;
const QUICK_AMOUNTS = [20, 50, 100, 200, 500];

const TOKEN_MEANS = 'job search, tailored CV, form filling and submission';

interface Plan {
  name: string;
  tagline: string;
  price: string;
  per: string;
  note: string;
  cta: string;
  featured?: boolean;
  features: string[];
}

const PLANS: Plan[] = [
  {
    name: 'Free',
    tagline: 'Try Gatecrasher on a few roles.',
    price: '£0',
    per: 'forever',
    note: 'No card required',
    cta: 'Start for free',
    features: ['3 tokens per month', '1 token = 1 full application', 'Tokens reset every month'],
  },
  {
    name: 'Pro',
    tagline: 'For an active job search.',
    price: '£39',
    per: '/ month',
    note: '£0.195 per token · cancel any time',
    cta: 'Choose Pro',
    featured: true,
    features: ['200 tokens per month', '1 token = 1 full application', 'Tokens reset every month', 'Best price per token'],
  },
];

const gbp = (n: number) => `£${n.toFixed(2)}`;

export function PricingPage() {
  const [tokens, setTokens] = useState(100);
  const [picked, setPicked] = useState<string | null>(null);
  const valid = Number.isInteger(tokens) && tokens >= MIN_TOKENS;

  return (
    <div className="landing">
      <header className="landing-header">
        <Link to="/" className="brand">Gatecrasher</Link>
        <Link to="/sign-in" className="gc-btn gc-btn--ghost">Sign in</Link>
      </header>

      <section className="pricing-hero">
        <h1>Simple pricing</h1>
        <p>1 token = 1 full application: {TOKEN_MEANS}.</p>
      </section>

      <section className="pricing-plans">
        {PLANS.map((plan) => (
          <div key={plan.name} className={`gc-card pricing-plan${plan.featured ? ' pricing-plan--featured' : ''}`}>
            <div className="pricing-plan__head">
              <h2>{plan.name}</h2>
              {plan.featured && <span className="pricing-plan__badge">Most popular</span>}
            </div>
            <p className="pricing-plan__tagline">{plan.tagline}</p>
            <div className="pricing-plan__price">
              <span className="pricing-plan__amount">{plan.price}</span>
              <span className="pricing-plan__per">{plan.per}</span>
            </div>
            <p className="pricing-plan__billed">{plan.note}</p>
            <button type="button" className={`gc-btn ${plan.featured ? 'gc-btn--primary' : ''}`} onClick={() => setPicked(plan.name)}>
              {plan.cta}
            </button>
            <ul className="pricing-plan__features">
              {plan.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </div>
        ))}

        <div className="gc-card pricing-plan">
          <div className="pricing-plan__head">
            <h2>Custom tokens</h2>
          </div>
          <p className="pricing-plan__tagline">Pay once, use whenever you need.</p>
          <div className="pricing-plan__price">
            <span className="pricing-plan__amount">{valid ? gbp(tokens * TOKEN_PRICE) : '—'}</span>
            <span className="pricing-plan__per">one-time</span>
          </div>
          <p className="pricing-plan__billed">{gbp(TOKEN_PRICE)} per token · minimum {MIN_TOKENS} ({gbp(MIN_TOKENS * TOKEN_PRICE)})</p>
          <label className="pricing-tokens">
            <span>Tokens</span>
            <input
              className="gc-input"
              type="number"
              min={MIN_TOKENS}
              step={1}
              value={Number.isNaN(tokens) ? '' : tokens}
              onChange={(e) => setTokens(e.target.valueAsNumber)}
            />
          </label>
          <div className="pricing-quick">
            {QUICK_AMOUNTS.map((n) => (
              <button key={n} type="button" className={`gc-tab${tokens === n ? ' gc-tab--active' : ''}`} onClick={() => setTokens(n)}>{n}</button>
            ))}
          </div>
          {!valid && <p className="gc-hint pricing-tokens__error">Minimum {MIN_TOKENS} tokens, whole numbers only.</p>}
          <button type="button" className="gc-btn" disabled={!valid} onClick={() => setPicked(`${tokens} tokens`)}>
            Buy {valid ? `${tokens} tokens` : 'tokens'}
          </button>
          <ul className="pricing-plan__features">
            <li>1 token = 1 full application</li>
            <li>Tokens kept until spent</li>
            <li>No subscription</li>
          </ul>
        </div>
      </section>

      {picked && (
        <p className="gc-alert pricing-note" role="status">
          Payments aren't live yet — {picked} will be available soon.
        </p>
      )}

      <SiteFooter />
    </div>
  );
}

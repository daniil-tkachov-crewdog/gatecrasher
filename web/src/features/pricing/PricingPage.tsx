import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter } from '../landing/components/SiteFooter';

type Billing = 'monthly' | 'yearly';

interface Plan {
  name: string;
  tagline: string;
  monthly: number;
  features: string[];
  cta: string;
  featured?: boolean;
}

// Draft plans: prices and limits are placeholders until billing is decided.
const PLANS: Plan[] = [
  {
    name: 'Free',
    tagline: 'Try Gatecrasher on a few roles.',
    monthly: 0,
    cta: 'Start for free',
    features: [
      '10 applications per month',
      'Job search on up to 25 companies',
      '1 tailored CV style',
      'Bring your own AI key',
      'Community support',
    ],
  },
  {
    name: 'Pro',
    tagline: 'For an active job search.',
    monthly: 19,
    cta: 'Choose Pro',
    featured: true,
    features: [
      '150 applications per month',
      'Job search on up to 500 companies',
      'All CV styles',
      'Automatic account creation & email verification',
      'Email support',
    ],
  },
  {
    name: 'Max',
    tagline: 'Apply everywhere, at full speed.',
    monthly: 49,
    cta: 'Choose Max',
    features: [
      'Unlimited applications',
      'Unlimited company search',
      'All CV styles + cover letters',
      'Parallel workflow runs',
      'Priority support',
    ],
  },
];

const YEARLY_DISCOUNT = 0.2;

function price(plan: Plan, billing: Billing) {
  if (plan.monthly === 0) return 0;
  return billing === 'yearly' ? Math.round(plan.monthly * (1 - YEARLY_DISCOUNT)) : plan.monthly;
}

export function PricingPage() {
  const [billing, setBilling] = useState<Billing>('monthly');
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <div className="landing">
      <header className="landing-header">
        <Link to="/" className="brand">Gatecrasher</Link>
        <Link to="/sign-in" className="gc-btn gc-btn--ghost">Sign in</Link>
      </header>

      <section className="pricing-hero">
        <h1>Simple pricing</h1>
        <p>Start free. Upgrade when your job search picks up speed.</p>
        <div className="pricing-toggle" role="group" aria-label="Billing period">
          {(['monthly', 'yearly'] as const).map((b) => (
            <button key={b} type="button" className={`gc-tab${billing === b ? ' gc-tab--active' : ''}`} aria-pressed={billing === b} onClick={() => setBilling(b)}>
              {b === 'monthly' ? 'Monthly' : `Yearly · save ${YEARLY_DISCOUNT * 100}%`}
            </button>
          ))}
        </div>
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
              <span className="pricing-plan__amount">${price(plan, billing)}</span>
              <span className="pricing-plan__per">{plan.monthly === 0 ? 'forever' : '/ month'}</span>
            </div>
            <p className="pricing-plan__billed">
              {plan.monthly === 0 ? 'No card required' : billing === 'yearly' ? `$${price(plan, billing) * 12} billed yearly` : 'Billed monthly'}
            </p>
            {/* Not wired to a payment provider yet. */}
            <button type="button" className={`gc-btn ${plan.featured ? 'gc-btn--primary' : ''}`} onClick={() => setPicked(plan.name)}>
              {plan.cta}
            </button>
            <ul className="pricing-plan__features">
              {plan.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </div>
        ))}
      </section>

      {picked && (
        <p className="gc-alert pricing-note" role="status">
          Payments aren't live yet — the {picked} plan will be available soon.
        </p>
      )}

      <SiteFooter />
    </div>
  );
}

import { useState } from 'react';

// Token model: 1 token = 1 full application (job search, tailored CV, form filling and submission).
// Not wired to a payment provider yet.
const TOKEN_PRICE = 0.25;
const MIN_TOKENS = 20;
const QUICK_AMOUNTS = [20, 50, 100, 200, 500];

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

export function PricingPlans({ headingLevel = 'h2' }: { headingLevel?: 'h2' | 'h3' }) {
  const [tokens, setTokens] = useState(100);
  const [picked, setPicked] = useState<string | null>(null);
  const valid = Number.isInteger(tokens) && tokens >= MIN_TOKENS;
  const base = Number.isInteger(tokens) ? tokens : MIN_TOKENS;
  const H = headingLevel;

  return (
    <>
      <div className="p-plans">
        {PLANS.map((plan) => (
          <div key={plan.name} className={`s-card p-plan${plan.featured ? ' s-card--dark' : ''}`}>
            <div className="p-plan__head">
              <H>{plan.name}</H>
              {plan.featured && <span className="p-plan__badge">Most popular</span>}
            </div>
            <p className="p-plan__tagline">{plan.tagline}</p>
            <div className="p-plan__price">
              <span className="p-plan__amount">{plan.price}</span>
              <span className="p-plan__per">{plan.per}</span>
            </div>
            <p className="p-plan__note">{plan.note}</p>
            <button type="button" className={`s-btn s-btn--block ${plan.featured ? 's-btn--acc' : ''}`} onClick={() => setPicked(plan.name)}>
              {plan.cta}
            </button>
            <ul className="p-plan__features">
              {plan.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </div>
        ))}

        <div className="s-card p-plan">
          <div className="p-plan__head"><H>Custom tokens</H></div>
          <p className="p-plan__tagline">Pay once, use whenever you need.</p>
          <div className="p-plan__price">
            <span className="p-plan__amount">{valid ? gbp(tokens * TOKEN_PRICE) : '—'}</span>
            <span className="p-plan__per">one-time</span>
          </div>
          <p className="p-plan__note">{gbp(TOKEN_PRICE)} per token · minimum {MIN_TOKENS} ({gbp(MIN_TOKENS * TOKEN_PRICE)})</p>
          <label className="p-tokens">
            <span>Tokens</span>
            <div className="p-stepper">
              <button type="button" className="s-iconbtn" aria-label="Fewer tokens" onClick={() => setTokens(Math.max(MIN_TOKENS, base - 10))}>−</button>
              <input
                className={valid ? undefined : 'is-invalid'}
                type="number"
                min={MIN_TOKENS}
                step={1}
                value={Number.isNaN(tokens) ? '' : tokens}
                onChange={(e) => setTokens(e.target.valueAsNumber)}
              />
              <button type="button" className="s-iconbtn" aria-label="More tokens" onClick={() => setTokens(base + 10)}>+</button>
            </div>
          </label>
          <div className="p-quick">
            {QUICK_AMOUNTS.map((n) => (
              <button key={n} type="button" className={`s-chip${tokens === n ? ' s-chip--on' : ''}`} onClick={() => setTokens(n)}>{n}</button>
            ))}
          </div>
          {!valid && <p className="p-error">Minimum {MIN_TOKENS} tokens, whole numbers only.</p>}
          <button type="button" className="s-btn s-btn--block p-buy" disabled={!valid} onClick={() => setPicked(`${tokens} tokens`)}>
            Buy {valid ? `${tokens} tokens` : 'tokens'}
          </button>
          <ul className="p-plan__features">
            <li>1 token = 1 full application</li>
            <li>Tokens kept until spent</li>
            <li>No subscription</li>
          </ul>
        </div>
      </div>

      {picked && (
        <div className="p-note" role="status">
          <span className="l-dot" />
          <span>Payments aren't live yet — {picked} will be available soon.</span>
        </div>
      )}
    </>
  );
}

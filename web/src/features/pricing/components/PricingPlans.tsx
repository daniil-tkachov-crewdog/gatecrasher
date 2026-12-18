import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fill, usePricing } from '../../../lib/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../auth/AuthProvider';

// Plans and the custom-token card come from Admin → UI → Pricing. The Free plan's button opens the Extension tab;
// Pro opens Stripe Checkout (sign-in first); custom tokens are not wired to payments yet.
export function PricingPlans({ headingLevel = 'h2' }: { headingLevel?: 'h2' | 'h3' }) {
  const p = usePricing();
  const min = p.minTokens;
  const [tokens, setTokens] = useState(Math.max(100, min));
  const [picked, setPicked] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const { session } = useAuth();
  const navigate = useNavigate();

  const choosePro = async () => {
    if (!session) return navigate('/sign-in', { state: { from: '/pricing' } });
    setPaying(true);
    setPayError(null);
    try {
      window.location.href = (await api.billing.checkout()).url;
    } catch (e) {
      setPayError(e instanceof Error ? e.message : String(e));
      setPaying(false);
    }
  };
  const valid = Number.isInteger(tokens) && tokens >= min;
  const base = Number.isInteger(tokens) ? tokens : min;
  const money = (n: number) => `${p.currency}${n.toFixed(2)}`;
  const H = headingLevel;

  return (
    <>
      <div className="p-plans">
        {p.plans.map((plan) => (
          <div key={plan.id} className={`s-card p-plan${plan.featured ? ' s-card--dark' : ''}`}>
            <div className="p-plan__head">
              <H>{plan.name}</H>
              {plan.badge && <span className="p-plan__badge">{plan.badge}</span>}
            </div>
            <p className="p-plan__tagline">{plan.tagline}</p>
            <div className="p-plan__price">
              <span className="p-plan__amount">{plan.price}</span>
              <span className="p-plan__per">{plan.per}</span>
            </div>
            <p className="p-plan__note">{plan.note}</p>
            {plan.cta && plan.id === 'free' ? (
              <Link to="/app/extension" className="s-btn s-btn--block">{plan.cta}</Link>
            ) : plan.cta && plan.id === 'pro' ? (
              <button type="button" className={`s-btn s-btn--block ${plan.featured ? 's-btn--acc' : ''}`} disabled={paying} onClick={() => void choosePro()}>
                {paying ? '…' : plan.cta}
              </button>
            ) : plan.cta && (
              <button type="button" className={`s-btn s-btn--block ${plan.featured ? 's-btn--acc' : ''}`} onClick={() => setPicked(plan.name)}>
                {plan.cta}
              </button>
            )}
            <ul className="p-plan__features">
              {plan.features.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </div>
        ))}

        {p.customEnabled && (
          <div className="s-card p-plan">
            <div className="p-plan__head"><H>{p.customName}</H></div>
            <p className="p-plan__tagline">{p.customTagline}</p>
            <div className="p-plan__price">
              <span className="p-plan__amount">{valid ? money(tokens * p.tokenPrice) : '—'}</span>
              <span className="p-plan__per">{p.customPer}</span>
            </div>
            <p className="p-plan__note">{fill(p.customNote, { price: money(p.tokenPrice), min, minPrice: money(min * p.tokenPrice) })}</p>
            <label className="p-tokens">
              <span>{p.tokensLabel}</span>
              <div className="p-stepper">
                <button type="button" className="s-iconbtn" aria-label="Fewer tokens" onClick={() => setTokens(Math.max(min, base - 10))}>−</button>
                <input
                  className={valid ? undefined : 'is-invalid'}
                  type="number"
                  min={min}
                  step={1}
                  value={Number.isNaN(tokens) ? '' : tokens}
                  onChange={(e) => setTokens(e.target.valueAsNumber)}
                />
                <button type="button" className="s-iconbtn" aria-label="More tokens" onClick={() => setTokens(base + 10)}>+</button>
              </div>
            </label>
            {p.quickAmounts.length > 0 && (
              <div className="p-quick">
                {p.quickAmounts.map((n) => (
                  <button key={n} type="button" className={`s-chip${tokens === n ? ' s-chip--on' : ''}`} onClick={() => setTokens(n)}>{n}</button>
                ))}
              </div>
            )}
            {!valid && <p className="p-error">{fill(p.minError, { min })}</p>}
            <button type="button" className="s-btn s-btn--block p-buy" disabled={!valid} onClick={() => setPicked(`${tokens} ${p.tokensLabel.toLowerCase()}`)}>
              {valid ? fill(p.buyLabel, { n: tokens }) : p.buyFallback}
            </button>
            <ul className="p-plan__features">
              {p.customFeatures.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </div>
        )}
      </div>

      {payError && (
        <div className="p-note" role="alert">
          <span className="l-dot" />
          <span>{payError}</span>
        </div>
      )}
      {picked && p.notice && (
        <div className="p-note" role="status">
          <span className="l-dot" />
          <span>{fill(p.notice, { item: picked })}</span>
        </div>
      )}
    </>
  );
}

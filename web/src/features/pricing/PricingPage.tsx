import { SiteHeader } from '../landing/components/SiteHeader';
import { SiteFooter } from '../landing/components/SiteFooter';
import { PricingPlans } from './components/PricingPlans';

const PARTS = ['Job search', 'Tailored CV', 'Form filling', 'Submission'];

export function PricingPage() {
  return (
    <div className="site">
      <SiteHeader active="pricing" />

      <section className="s-wrap p-hero">
        <p className="s-eyebrow">Pricing</p>
        <h1 className="s-display s-h1">Simple pricing</h1>
        <p className="s-lead">1 token = 1 full application: job search, tailored CV, form filling and submission.</p>
        <div className="p-equation">
          <span className="p-equation__token"><b>1</b>token</span>
          <span className="p-equation__eq">=</span>
          {PARTS.map((p, i) => (
            <span key={p} style={{ display: 'contents' }}>
              {i > 0 && <span className="p-equation__op">+</span>}
              <span className="p-equation__part">{p}</span>
            </span>
          ))}
        </div>
      </section>

      <section className="s-wrap p-section">
        <PricingPlans />
      </section>

      <SiteFooter />
    </div>
  );
}

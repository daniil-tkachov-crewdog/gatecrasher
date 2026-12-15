// Public website pages built from Admin → UI blocks: each page is the header, its visible blocks, then the footer.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { UiBlock, UiBlockPage } from '@gatecrasher/scripts/contracts';
import { SiteHeader } from '../landing/components/SiteHeader';
import { SiteFooter } from '../landing/components/SiteFooter';
import { PricingPlans } from '../pricing/components/PricingPlans';
import { Markdown, SmartLink, inline } from '../../lib/markdown';
import { useBlocks, useHrefVisible, useIsHidden } from '../../lib/ui';

const Chevron = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
);
const FeatureIcon = ({ d, children }: { d?: string; children?: ReactNode }) => (
  <span className="s-icon-tile">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{d ? <path d={d} /> : children}</svg>
  </span>
);
const anchorId = (a: string) => a.trim() || undefined;
const CARD_ICONS = [
  'M13 2 3 14h9l-1 8 10-12h-9z',
  'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  'M21.4 11.6 12.2 20.8a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  'M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8L12 14.6l-5 3.6 1.9-5.8L4 8.8h6.1z',
  'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  'M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
];

// Autofill demo in the hero (illustrative only): the form fills field by field, coloured like the extension does.
const DEMO_FIELDS: [string, string, 'script' | 'ai' | 'cv'][] = [
  ['Full name', 'Alex Morgan', 'script'],
  ['Email', 'alex.morgan@email.com', 'script'],
  ['Phone', '07700 900123', 'script'],
  ['Right to work in the UK?', 'Yes', 'script'],
  ['CV', 'Alex_Morgan_CV.pdf', 'cv'],
  ['Why do you want to join Lumen Labs?', 'I have spent five years building design systems…', 'ai'],
];
const DEMO_STEPS = DEMO_FIELDS.length + 4;
const TONE = { script: 'done', cv: 'done', ai: 'busy' } as const;

function AutofillDemo() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((t) => (t + 1) % DEMO_STEPS), 700);
    return () => clearInterval(iv);
  }, []);
  const filled = Math.max(0, Math.min(DEMO_FIELDS.length, tick - 1));
  const done = filled === DEMO_FIELDS.length;
  const pct = Math.round((filled / DEMO_FIELDS.length) * 100);

  return (
    <div className="l-demo" aria-hidden="true">
      <div className="l-demo__glow" />
      <div className="l-demo__frame">
        <div className="l-demo__top">
          <div className="l-demo__status"><span className="l-dot l-dot--ring" />{done ? 'Form filled: check it, then click Apply' : tick === 0 ? 'Autofill with Gatecrasher' : 'Filling…'}</div>
          <span className="l-demo__tokens">Alt+Shift+F</span>
        </div>
        <div className="l-browser">
          <div className="l-browser__bar">
            <div className="l-browser__lights"><span /><span /><span /></div>
            <div className="l-url">careers.lumen.io/jobs/senior-product-designer/apply</div>
          </div>
          <div className="l-browser__progress">
            <div className="l-browser__step"><span>Senior Product Designer · Lumen Labs</span><span>{pct}%</span></div>
            <div className="l-bar"><div style={{ width: `${pct}%` }} /></div>
          </div>
        </div>
        <ul className="l-runs">
          {DEMO_FIELDS.map(([label, value, how], i) => (
            <li key={label} className={`l-run${i === filled && !done ? ' l-run--active' : ''}`}>
              <div className="l-run__text">
                <div className="l-run__meta">{label}</div>
                <div className="l-run__role">{i < filled ? value : '\u00a0'}</div>
              </div>
              {i < filled && <span className={`l-badge l-badge--${TONE[how]}`}>{how === 'ai' ? 'AI: check it' : how === 'cv' ? 'CV attached' : 'Your answer'}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="l-faq__list">
      {items.map(({ q, a }, i) => (
        <div key={i} className={`l-faq__item${open === i ? ' is-open' : ''}`}>
          <button type="button" className="l-faq__q" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            {q}
            <span className="l-faq__icon">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            </span>
          </button>
          {open === i && <p className="l-faq__a">{inline(a)}</p>}
        </div>
      ))}
    </div>
  );
}

function ContactForm({ b }: { b: UiBlock<'contact'> }) {
  const [sent, setSent] = useState(false);
  const [topic, setTopic] = useState(b.topics[0] ?? '');
  const visible = useHrefVisible();

  // Not connected to a backend yet: the message is not sent anywhere.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSent(true);
    e.currentTarget.reset();
  };

  return (
    <section className="s-wrap c-grid">
      <div>
        {b.eyebrow && <p className="s-eyebrow">{b.eyebrow}</p>}
        <h1 className="s-display s-h1">{b.title}</h1>
        <p className="s-lead">{inline(b.lead)}</p>
        <div className="c-links">
          {b.links.filter((l) => visible(l.href)).map((l, i) => <SmartLink key={i} href={l.href}>{l.label}<Chevron /></SmartLink>)}
        </div>
      </div>

      <form className="s-form c-form" onSubmit={submit}>
        <div className="c-row">
          <label className="s-field">{b.name}
            <input className="s-input s-input--soft" name="name" required autoComplete="name" />
          </label>
          <label className="s-field">{b.email}
            <input className="s-input s-input--soft" name="email" type="email" placeholder={b.emailPlaceholder} required autoComplete="email" />
          </label>
        </div>
        {b.topics.length > 0 && (
          <div className="s-field" role="group" aria-label={b.topic}>
            <span>{b.topic}</span>
            <input type="hidden" name="topic" value={topic} />
            <div className="c-topics">
              {b.topics.map((t) => (
                <button key={t} type="button" aria-pressed={t === topic} className={`s-chip${t === topic ? ' s-chip--on' : ''}`} onClick={() => setTopic(t)}>{t}</button>
              ))}
            </div>
          </div>
        )}
        <label className="s-field">{b.subject}
          <input className="s-input s-input--soft" name="subject" required />
        </label>
        <label className="s-field">{b.message}
          <textarea className="s-input s-input--soft" name="message" rows={6} required minLength={10} />
        </label>
        {sent && <p className="s-alert" role="status"><span className="s-tick">✓</span>{b.thanks}</p>}
        <button type="submit" className="s-btn s-btn--dark s-btn--tall" style={{ marginTop: 4 }}>{b.send}</button>
      </form>
    </section>
  );
}

const LEGAL_DOCS = [['privacy', 'Privacy Policy', '/privacy'], ['terms', 'Terms of Use', '/terms']] as const;

function LegalDoc({ b }: { b: UiBlock<'legal'> }) {
  const { pathname } = useLocation();
  const isHidden = useIsHidden();
  const privacy = useBlocks('privacy').find((x) => x.type === 'legal');
  const terms = useBlocks('terms').find((x) => x.type === 'legal');
  const titles = { privacy: privacy?.type === 'legal' ? privacy.title : 'Privacy Policy', terms: terms?.type === 'legal' ? terms.title : 'Terms of Use' };
  const article = useRef<HTMLElement>(null);
  const [toc, setToc] = useState<{ id: string; label: string }[]>([]);

  // Build the "On this page" list from the section headings.
  useEffect(() => {
    const heads = Array.from(article.current?.querySelectorAll('h2') ?? []);
    heads.forEach((h, i) => { h.id = `s${i + 1}`; });
    setToc(heads.map((h) => ({ id: h.id, label: h.textContent ?? '' })));
  }, [pathname, b.body]);

  const docs = LEGAL_DOCS.filter(([id]) => !isHidden(id));
  return (
    <>
      <section className="s-wrap g-head">
        {docs.length > 1 && (
          <div className="g-tabs">
            {docs.map(([id, , to]) => <Link key={to} to={to} className={`s-chip${pathname === to ? ' s-chip--on' : ''}`}>{titles[id]}</Link>)}
          </div>
        )}
        <h1 className="s-display s-h1">{b.title}</h1>
        {b.updated && <p className="g-updated">Last updated: {b.updated}</p>}
      </section>
      <section className="s-wrap g-body">
        <nav className="g-toc" aria-label={b.onThisPage}>
          <span>{b.onThisPage}</span>
          {toc.map((t) => <a key={t.id} href={`#${t.id}`}>{t.label}</a>)}
        </nav>
        <article ref={article} className="g-article"><Markdown text={b.body} /></article>
      </section>
    </>
  );
}

function SectionHead({ eyebrow, title, center, children }: { eyebrow: string; title: string; center?: boolean; children?: ReactNode }) {
  return (
    <div style={center ? { textAlign: 'center', maxWidth: 720, margin: '0 auto' } : { maxWidth: 720 }}>
      {eyebrow && <p className="s-eyebrow">{eyebrow}</p>}
      <h2 className="s-display s-h2">{title}</h2>
      {children}
    </div>
  );
}

function Block({ b }: { b: UiBlock }) {
  const visible = useHrefVisible();
  switch (b.type) {
    case 'hero':
      return (
        <section className="s-wrap l-hero">
          <div className="l-hero__copy">
            {(b.pillTag || b.pill) && <div className="l-pill">{b.pillTag && <span>{b.pillTag}</span>}{b.pill}</div>}
            <h1 className="s-display">{b.title}</h1>
            <p className="s-lead l-hero__lead">{inline(b.lead)}</p>
            <div className="l-hero__cta">
              {b.primary.label && <SmartLink href={b.primary.href} className="s-btn s-btn--dark s-btn--lg">{b.primary.label}<Chevron /></SmartLink>}
              {b.secondary.label && <SmartLink href={b.secondary.href} className="s-btn s-btn--lg">{b.secondary.label}</SmartLink>}
            </div>
            {b.ticks.length > 0 && (
              <div className="l-hero__ticks">
                {b.ticks.map((t, i) => <span key={i}><span className="s-tick">✓</span>{t}</span>)}
              </div>
            )}
          </div>
          {b.demo && <AutofillDemo />}
        </section>
      );

    case 'logos':
      return (
        <section className="l-strip">
          <div className="s-wrap l-strip__inner">
            <p>{b.text}</p>
            <div className="l-strip__names">{b.names.map((n, i) => <span key={i}>{n}</span>)}</div>
          </div>
        </section>
      );

    case 'steps': {
      const demo = (i: number) => {
        if (i === 0)
          return (
            <div className="l-step__demo">
              {b.findRows.map((r, j) => (
                <div key={j} className="l-mini">
                  <div><div className="l-mini__main">{r.role}</div><div className="l-mini__mono">{r.url}</div></div>
                  <span className="s-muted" style={{ flexShrink: 0, fontSize: 12 }}>{r.age}</span>
                </div>
              ))}
            </div>
          );
        if (i === 1)
          return (
            <div className="l-step__demo l-step__demo--pad">
              <div className="l-cv">
                <div style={{ fontWeight: 600, fontSize: 14 }}>{b.cvName}</div>
                <div className="s-muted" style={{ fontSize: 12 }}>{b.cvRole}</div>
                <hr />
                {b.cvLines.map((l, j) => <p key={j} className={j === b.cvLines.length - 1 && j > 0 ? 's-muted' : undefined}>{inline(l, { mark: 'l-mark' })}</p>)}
              </div>
              {b.cvNote && <div className="l-note"><span className="l-dot" />{b.cvNote}</div>}
            </div>
          );
        if (i === 2)
          return (
            <div className="l-step__demo">
              {b.formRows.map((r, j) => (
                <div key={j} className="l-mini">
                  <div><div className="l-mini__key">{r.label}</div><div className="l-mini__main">{r.value}</div></div>
                  <span className="l-mini__check">✓</span>
                </div>
              ))}
            </div>
          );
        return null;
      };
      return (
        <section id={anchorId(b.anchor)} className="s-wrap l-section">
          <div className="l-section__head">
            <SectionHead eyebrow={b.eyebrow} title={b.title} />
            {b.aside && <p className="l-section__aside">{b.aside}</p>}
          </div>
          <div className="l-steps">
            {b.steps.map((s, i) => (
              <div key={i} className="s-card l-step">
                <div className="l-step__head">
                  <div className="l-step__title"><span>{i + 1}</span><h3>{s.title}</h3></div>
                  <p>{inline(s.text)}</p>
                </div>
                {demo(i)}
              </div>
            ))}
          </div>
        </section>
      );
    }

    case 'compare':
      return (
        <section className="l-dark-wrap">
          <div className="l-dark">
            <div className="l-dark__head">
              <h2 className="s-display s-h2">{b.title}</h2>
              <p>{inline(b.text)}</p>
            </div>
            <div className="l-compare">
              <div className="l-compare__grid">
                <div className="is-key" />
                <div className="is-us l-compare__brand">{b.brand}</div>
                <div className="is-head">{b.colB}</div>
                <div className="is-head">{b.colC}</div>
                {b.rows.map((r, i) => (
                  <div key={i} style={{ display: 'contents' }}>
                    <div className="is-key is-row">{r.label}</div>
                    <div className="is-us is-row">{r.us}</div>
                    <div className="is-row">{r.b}</div>
                    <div className="is-row">{r.c}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      );

    case 'features':
      return (
        <section id={anchorId(b.anchor)} className="s-wrap l-section">
          <SectionHead eyebrow={b.eyebrow} title={b.title} />
          <div className="l-features">
            <div className="s-card l-feature--wide">
              <div>
                <FeatureIcon><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></FeatureIcon>
                <h3 style={{ marginTop: 20, fontWeight: 600, letterSpacing: '-.03em' }}>{b.liveTitle}</h3>
                <p>{inline(b.liveText)}</p>
              </div>
              <div className="l-live">
                <div className="l-live__bar">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#62625D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#62625D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
                  <div className="l-url">{b.liveUrl}</div>
                  <span className="l-live__rec">LIVE</span>
                </div>
                <div className="l-placeholder" style={{ aspectRatio: '16 / 9' }}><span>screen recording of live view</span></div>
              </div>
            </div>

            <div className="s-card l-feature">
              <FeatureIcon d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              <h3>{b.logsTitle}</h3>
              <p>{inline(b.logsText)}</p>
              <ul className="l-logs">
                {b.logRows.map((r, i) => (
                  <li key={i}><span>{r.time}</span><span>{r.text}</span><span style={{ color: `var(--${r.tone === 'warning' || r.tone === 'danger' ? r.tone : 'success'})` }}>{r.status}</span></li>
                ))}
              </ul>
            </div>

            <div className="s-card l-feature">
              <FeatureIcon><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></FeatureIcon>
              <h3>{b.cvTitle}</h3>
              <p>{inline(b.cvText)}</p>
              <div className="l-cvstyles">
                {b.cvStyles.map((n, i) => (
                  <div key={i} className={i === 0 ? 'is-on' : undefined}><div className="l-placeholder">cv preview</div><span>{n}</span></div>
                ))}
              </div>
            </div>

            <div className="s-card l-feature">
              <FeatureIcon><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></FeatureIcon>
              <h3>{b.companiesTitle}</h3>
              <p>{inline(b.companiesText)}</p>
              <div className="l-companies">
                {b.companies.map((c, i) => <span key={i}>{c}</span>)}
                {b.addSource && (
                  <span className="is-add">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>{b.addSource}
                  </span>
                )}
              </div>
            </div>

            <div className="s-card l-feature">
              <FeatureIcon d="M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4" />
              <h3>{b.mailsTitle}</h3>
              <p>{inline(b.mailsText)}</p>
              <ul className="l-mails">
                {b.mails.map((m, i) => (
                  <li key={i}>
                    <span className="l-dot" style={m.unread ? undefined : { background: 'var(--faint)' }} />
                    <div><div className="l-mails__top"><span>{m.from}</span><span>{m.time}</span></div><div className="l-mails__body">{m.text}</div></div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      );

    case 'cards':
      return (
        <section id={anchorId(b.anchor)} className="s-wrap l-section">
          <SectionHead eyebrow={b.eyebrow} title={b.title} />
          <div className="l-features">
            {b.items.map((c, i) => (
              <div key={i} className="s-card l-feature">
                <FeatureIcon d={CARD_ICONS[i % CARD_ICONS.length]!} />
                <h3>{c.title}</h3>
                <p>{inline(c.text)}</p>
              </div>
            ))}
          </div>
        </section>
      );

    case 'pricing':
      return (
        <section id={anchorId(b.anchor)} className="s-wrap l-section l-pricing">
          <SectionHead eyebrow={b.eyebrow} title={b.title} center>
            {b.text && <p className="s-muted" style={{ marginTop: 16, fontSize: 17 }}>{inline(b.text)}</p>}
          </SectionHead>
          <PricingPlans headingLevel="h3" />
        </section>
      );

    case 'faq':
      return (
        <section id={anchorId(b.anchor)} className="s-wrap l-section l-faq">
          <div>
            {b.eyebrow && <p className="s-eyebrow">{b.eyebrow}</p>}
            <h2 className="s-display s-h2">{b.title}</h2>
            {(b.text || b.link.label) && (
              <p className="s-muted" style={{ marginTop: 16, fontSize: 16 }}>
                {inline(b.text)}{' '}
                {b.link.label && visible(b.link.href) && <><SmartLink href={b.link.href} className="s-link">{b.link.label}</SmartLink>.</>}
              </p>
            )}
          </div>
          <Faq items={b.items} />
        </section>
      );

    case 'cta':
      return (
        <section className="l-dark-wrap">
          <div className="l-cta">
            <h2 className="s-display">{b.title}</h2>
            {b.text && <p>{inline(b.text)}</p>}
            {b.button.label && <SmartLink href={b.button.href} className="s-btn s-btn--dark s-btn--lg">{b.button.label}<Chevron /></SmartLink>}
          </div>
        </section>
      );

    case 'text':
      return (
        <section id={anchorId(b.anchor)} className="s-wrap l-section">
          {(b.eyebrow || b.title) && <SectionHead eyebrow={b.eyebrow} title={b.title} />}
          <div className="g-article" style={{ marginTop: b.title ? 24 : 0, maxWidth: 760 }}><Markdown text={b.body} /></div>
        </section>
      );

    case 'pricingHero':
      return (
        <section className="s-wrap p-hero">
          {b.eyebrow && <p className="s-eyebrow">{b.eyebrow}</p>}
          <h1 className="s-display s-h1">{b.title}</h1>
          {b.lead && <p className="s-lead">{inline(b.lead)}</p>}
          {b.parts.length > 0 && (
            <div className="p-equation">
              <span className="p-equation__token"><b>1</b>token</span>
              <span className="p-equation__eq">=</span>
              {b.parts.map((p, i) => (
                <span key={i} style={{ display: 'contents' }}>
                  {i > 0 && <span className="p-equation__op">+</span>}
                  <span className="p-equation__part">{p}</span>
                </span>
              ))}
            </div>
          )}
        </section>
      );

    case 'plans':
      return (
        <section className="s-wrap p-section">
          <PricingPlans />
          {b.note && <p className="s-muted" style={{ textAlign: 'center', marginTop: 24 }}>{inline(b.note)}</p>}
        </section>
      );

    case 'contact':
      return <ContactForm b={b} />;

    case 'legal':
      return <LegalDoc b={b} />;
  }
}

/** A whole public page: header, the page's visible blocks, footer. Scrolls to #anchor links. */
export function BlockPage({ page }: { page: UiBlockPage }) {
  const blocks = useBlocks(page);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <div className="site">
      <SiteHeader />
      {blocks.filter((b) => !b.hidden).map((b) => <Block key={b.id} b={b} />)}
      <SiteFooter />
    </div>
  );
}

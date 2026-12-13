import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { SiteHeader } from '../landing/components/SiteHeader';
import { SiteFooter } from '../landing/components/SiteFooter';

const TOPICS = ['General question', 'Support', 'Billing', 'Privacy & data', 'Partnerships', 'Feedback'];

const Chevron = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
);

export function ContactPage() {
  const [sent, setSent] = useState(false);
  const [topic, setTopic] = useState(TOPICS[0]);

  // Not connected to a backend yet: the message is not sent anywhere.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSent(true);
    e.currentTarget.reset();
  };

  return (
    <div className="site">
      <SiteHeader />
      <section className="s-wrap c-grid">
        <div>
          <p className="s-eyebrow">Contact</p>
          <h1 className="s-display s-h1">Contact us</h1>
          <p className="s-lead">Questions, feedback or a problem with your account? Send us a message and we'll get back to you.</p>
          <div className="c-links">
            <a href="/#faq">Read the FAQ<Chevron /></a>
            <Link to="/pricing">See pricing<Chevron /></Link>
          </div>
        </div>

        <form className="s-form c-form" onSubmit={submit}>
          <div className="c-row">
            <label className="s-field">Name
              <input className="s-input s-input--soft" name="name" required autoComplete="name" />
            </label>
            <label className="s-field">Email
              <input className="s-input s-input--soft" name="email" type="email" placeholder="you@example.com" required autoComplete="email" />
            </label>
          </div>
          <div className="s-field" role="group" aria-label="Topic">
            <span>Topic</span>
            <input type="hidden" name="topic" value={topic} />
            <div className="c-topics">
              {TOPICS.map((t) => (
                <button key={t} type="button" aria-pressed={t === topic} className={`s-chip${t === topic ? ' s-chip--on' : ''}`} onClick={() => setTopic(t)}>{t}</button>
              ))}
            </div>
          </div>
          <label className="s-field">Subject
            <input className="s-input s-input--soft" name="subject" required />
          </label>
          <label className="s-field">Message
            <textarea className="s-input s-input--soft" name="message" rows={6} required minLength={10} />
          </label>
          {sent && <p className="s-alert" role="status"><span className="s-tick">✓</span>Thanks — your message has been received. We'll reply by email.</p>}
          <button type="submit" className="s-btn s-btn--dark s-btn--tall" style={{ marginTop: 4 }}>Send message</button>
        </form>
      </section>
      <SiteFooter />
    </div>
  );
}

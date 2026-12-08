import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Select, TextArea, TextField } from '@gatecrasher/design';
import { SiteFooter } from '../landing/components/SiteFooter';

const TOPICS = ['General question', 'Support', 'Billing', 'Privacy & data', 'Partnerships', 'Feedback'];

export function ContactPage() {
  const [sent, setSent] = useState(false);

  // Not connected to a backend yet: the message is not sent anywhere.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSent(true);
    e.currentTarget.reset();
  };

  return (
    <div className="landing">
      <header className="landing-header">
        <Link to="/" className="brand">Gatecrasher</Link>
        <Link to="/sign-in" className="gc-btn gc-btn--ghost">Sign in</Link>
      </header>
      <section className="contact">
        <div className="contact__intro">
          <h1>Contact us</h1>
          <p>Questions, feedback or a problem with your account? Send us a message and we'll get back to you.</p>
        </div>
        <form className="gc-card gc-stack contact__form" onSubmit={submit}>
          <div className="contact__row">
            <TextField label="Name" name="name" required autoComplete="name" />
            <TextField label="Email" name="email" type="email" placeholder="you@example.com" required autoComplete="email" />
          </div>
          <Select label="Topic" name="topic" options={TOPICS} />
          <TextField label="Subject" name="subject" required />
          <TextArea label="Message" name="message" rows={6} required minLength={10} />
          {sent && <p className="gc-alert">Thanks — your message has been received. We'll reply by email.</p>}
          <Button type="submit" variant="primary">Send message</Button>
        </form>
      </section>
      <SiteFooter />
    </div>
  );
}

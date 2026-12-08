import { Link } from 'react-router-dom';
import { LegalLayout } from './components/LegalLayout';

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p>This policy explains what personal data Gatecrasher ("we", "us") collects when you use the Gatecrasher website and service (the "Service"), why we collect it, and the choices you have.</p>

      <h2>1. Data we collect</h2>
      <ul>
        <li><strong>Account data</strong> — your email address and the credentials used to sign in.</li>
        <li><strong>Profile data</strong> — information you add to your profile, such as full name, phone number, location, nationality, LinkedIn URL and photo.</li>
        <li><strong>CVs and documents</strong> — CVs you upload and the tailored CVs the Service generates for you.</li>
        <li><strong>Job search data</strong> — company sources you add, job adverts found for you, workflow settings, run history, reports and activity logs.</li>
        <li><strong>Connected accounts and secrets</strong> — API keys for AI providers, email (IMAP) credentials, and login details for job websites you choose to connect. Passwords and keys are stored encrypted and are used only to perform actions you request.</li>
        <li><strong>Emails</strong> — if you connect a mailbox, we read incoming messages to detect replies and updates related to your applications.</li>
        <li><strong>Technical data</strong> — basic logs such as IP address, browser type and timestamps, needed to operate and secure the Service.</li>
      </ul>

      <h2>2. How we use your data</h2>
      <ul>
        <li>To provide the Service: find job openings, tailor your CV and submit applications on your behalf.</li>
        <li>To maintain your account, settings and history.</li>
        <li>To keep the Service secure, prevent abuse and fix problems.</li>
        <li>To respond to your messages and support requests.</li>
      </ul>
      <p>We do not sell your personal data and we do not use it for advertising.</p>

      <h2>3. Legal basis</h2>
      <p>Where data protection laws such as the GDPR apply, we process your data to perform our contract with you, based on our legitimate interests in running a secure service, to comply with legal obligations, and with your consent where required. You may withdraw consent at any time.</p>

      <h2>4. Sharing your data</h2>
      <p>We share data only as needed to run the Service:</p>
      <ul>
        <li><strong>Infrastructure providers</strong> — hosting, database and file storage (for example, Supabase and Render).</li>
        <li><strong>AI providers</strong> — when the Service tailors CVs or analyses job adverts, relevant content (such as your CV and a job description) is sent to the AI provider whose API key you connected, under that provider's terms.</li>
        <li><strong>Employers and job websites</strong> — when you run an application workflow, your CV and the profile details required by the application form are submitted to the employer or website concerned.</li>
        <li><strong>Authorities</strong> — where required by law.</li>
      </ul>

      <h2>5. International transfers</h2>
      <p>Our providers may process data outside your country. Where required, we rely on appropriate safeguards such as standard contractual clauses.</p>

      <h2>6. Retention</h2>
      <p>We keep your data while your account is active. When you delete your account, your profile, CVs, settings, secrets and history are deleted, except where we must keep limited records by law. Backups are overwritten within a reasonable period.</p>

      <h2>7. Security</h2>
      <p>We use encryption in transit, encrypted storage of passwords and API keys, and access controls that limit each user to their own data. No system is perfectly secure, so please use a strong, unique password.</p>

      <h2>8. Your rights</h2>
      <p>Depending on where you live, you may have the right to access, correct, delete or export your data, to object to or restrict processing, and to lodge a complaint with your local data protection authority. To exercise these rights, <Link to="/contact">contact us</Link>.</p>

      <h2>9. Cookies</h2>
      <p>We use only the cookies and local storage needed to keep you signed in and to run the Service. We do not use advertising or third-party tracking cookies.</p>

      <h2>10. Children</h2>
      <p>The Service is not intended for anyone under 16, and we do not knowingly collect their data.</p>

      <h2>11. Changes</h2>
      <p>We may update this policy. If the changes are significant, we will let you know through the Service or by email. The date at the top shows when it was last updated.</p>

      <h2>12. Contact</h2>
      <p>Questions about this policy? <Link to="/contact">Contact us</Link>.</p>
    </LegalLayout>
  );
}

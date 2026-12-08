import { Link } from 'react-router-dom';
import { LegalLayout } from './components/LegalLayout';

export function TermsPage() {
  return (
    <LegalLayout title="Terms of Use">
      <p>These terms govern your use of the Gatecrasher website and service (the "Service"). By creating an account or using the Service, you agree to them. If you do not agree, do not use the Service.</p>

      <h2>1. The Service</h2>
      <p>Gatecrasher helps you search for jobs on company websites, tailor your CV to each role and submit applications on your behalf. We may change, add or remove features at any time.</p>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be at least 16 years old and able to enter into a binding agreement.</li>
        <li>You are responsible for keeping your login details secure and for all activity under your account.</li>
        <li>The information you provide must be accurate and up to date.</li>
      </ul>

      <h2>3. Applications made on your behalf</h2>
      <p>When you run a workflow, you authorise Gatecrasher to act as your agent: to fill in and submit job applications, upload your CV and use the accounts you have connected. You are responsible for:</p>
      <ul>
        <li>reviewing your settings, CVs and the roles selected before running a workflow;</li>
        <li>making sure all information submitted in your name is true and accurate;</li>
        <li>any communication with employers that results from an application.</li>
      </ul>
      <p>We do not guarantee interviews, job offers or any particular outcome, and we are not responsible for decisions made by employers or job websites.</p>

      <h2>4. Connected accounts and third-party services</h2>
      <p>You may connect AI providers, email accounts and job website accounts. You confirm that you have the right to use them and that our use on your behalf complies with their terms. Fees charged by third parties (for example, AI API usage) are your responsibility. We are not responsible for third-party services, their availability or their content.</p>

      <h2>5. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>submit false, misleading or someone else's information;</li>
        <li>use the Service for spam, harassment or any unlawful purpose;</li>
        <li>attempt to break, overload, reverse engineer or gain unauthorised access to the Service;</li>
        <li>resell or provide the Service to others without our permission.</li>
      </ul>
      <p>We may suspend or close accounts that break these rules.</p>

      <h2>6. Your content</h2>
      <p>You keep ownership of your CVs and other content. You grant us a limited licence to store, process and transmit that content only as needed to provide the Service. Our handling of personal data is described in our <Link to="/privacy">Privacy Policy</Link>.</p>

      <h2>7. AI-generated content</h2>
      <p>Tailored CVs and other text may be generated with AI and can contain mistakes. You are responsible for reviewing generated content before it is used.</p>

      <h2>8. Our intellectual property</h2>
      <p>The Service, its software, design and branding belong to Gatecrasher and its licensors. These terms do not give you any rights to them beyond using the Service.</p>

      <h2>9. Disclaimer</h2>
      <p>The Service is provided "as is" and "as available", without warranties of any kind, to the fullest extent permitted by law. We do not promise that it will be uninterrupted, error-free or that every application will be submitted successfully.</p>

      <h2>10. Limitation of liability</h2>
      <p>To the fullest extent permitted by law, Gatecrasher is not liable for indirect, incidental or consequential losses, or for lost opportunities, income or data. Our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. Nothing in these terms limits liability that cannot be limited by law.</p>

      <h2>11. Ending your use</h2>
      <p>You may stop using the Service and delete your account at any time. We may suspend or end your access if you break these terms or if we stop offering the Service.</p>

      <h2>12. Changes to these terms</h2>
      <p>We may update these terms. If the changes are significant, we will let you know through the Service or by email. Continuing to use the Service after changes take effect means you accept them.</p>

      <h2>13. Contact</h2>
      <p>Questions about these terms? <Link to="/contact">Contact us</Link>.</p>
    </LegalLayout>
  );
}

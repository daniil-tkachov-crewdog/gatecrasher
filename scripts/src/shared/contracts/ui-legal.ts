// Default text of the legal pages (Admin → UI). Simple markdown: "## " headings, "- " lists, **bold**, [links](/path).

export const PRIVACY_MD = `This Privacy Policy explains how personal data is collected, used, shared and protected when you use the Gatecrasher website, your Gatecrasher account and the Gatecrasher browser extension (together, the "Service"). It also explains your rights under UK data protection law and how to exercise them. Please read it carefully.

## 1. Who we are

The Service is operated by **[Full legal name]**, a sole trader trading as "Gatecrasher", of **[Postal address]**, United Kingdom ("Gatecrasher", "we", "us", "our").

For the purposes of the UK General Data Protection Regulation ("UK GDPR") and the Data Protection Act 2018, we are the **controller** of the personal data described in this policy.

You can contact us about this policy or your personal data at any time through our [contact form](/contact). We have not appointed a Data Protection Officer, as we are not required to do so.

## 2. Scope

This policy applies to personal data we process about people who visit our website, create an account, subscribe to a paid plan, install the browser extension or contact us. It does not apply to the websites of employers, recruiters or job boards on which you use the extension. Those organisations are separate controllers of the data you submit to them, and their own privacy policies apply.

## 3. The personal data we collect

### 3.1 Data you give us

- **Account data**: your email address, password (stored in hashed form by our authentication provider) and name.
- **Profile and application answers**: the information you enter so that the extension can complete application forms for you, such as your name, contact details, address, links to LinkedIn, GitHub or a personal website, current job title and employer, right to work and visa sponsorship status, notice period, salary expectations, availability, willingness to relocate, driving licence and security clearance, and any custom answers you add.
- **CV**: the CV document you upload and the text extracted from it.
- **Equality, diversity and sensitive answers (optional)**: if you choose to provide them, answers to questions commonly asked on application forms about your gender and gender identity, pronouns, sexual orientation, ethnicity, religion or belief, age, marital status, disability, veteran status, caring responsibilities, socio-economic background and criminal convictions. See section 6.
- **Communications**: the content of messages you send us through the contact form or otherwise, and our replies.
- **Marketing preferences**: whether you have agreed to receive marketing emails from us.

### 3.2 Data collected when you use the Service

- **Extension usage data**: when you ask the extension to fill a form, it reads the form fields (labels, options and whether they are required) and the visible text of that page, and sends them to our servers together with your stored answers and CV so that answers can be produced. We record the web address of each application you submit after a fill, and the date and time, to count your usage against your plan.
- **Account activity**: your plan, usage counts and settings.
- **Technical data**: your IP address, browser type and version, device and operating system information, and server logs of requests to the Service, including timestamps and errors.
- **Cookies and similar technologies**: see section 11.

### 3.3 Data we receive from third parties

- **Payment data**: if you subscribe to a paid plan, our payment processor, Stripe, provides us with your customer and subscription identifiers, subscription status, billing period and limited payment details (such as card type, last four digits and expiry date). We never receive or store your full card number.
- **Analytics data**: our analytics provider provides us with aggregated information about how visitors use our website, where you have consented to analytics cookies.

## 4. How we use your personal data and our lawful bases

Under the UK GDPR we must have a lawful basis for each use of your personal data. We rely on the following:

- **To create and manage your account and provide the Service**, including storing your answers and CV, filling application forms when you ask us to, and producing suggested answers with AI. Lawful basis: performance of a contract with you (Article 6(1)(b)).
- **To take payment and manage your subscription**, including enforcing plan limits. Lawful basis: performance of a contract (Article 6(1)(b)).
- **To keep accounting and tax records**. Lawful basis: legal obligation (Article 6(1)(c)).
- **To send you service communications**, such as password resets, security notices, billing receipts and important changes to the Service or this policy. Lawful basis: performance of a contract (Article 6(1)(b)) and our legitimate interests in operating the Service (Article 6(1)(f)).
- **To respond to your enquiries and support requests**. Lawful basis: our legitimate interests in responding to the people who contact us (Article 6(1)(f)), or performance of a contract where the request relates to your account.
- **To keep the Service secure**, prevent fraud and abuse, enforce rate limits and our [Terms of Use](/terms), and investigate errors. Lawful basis: our legitimate interests in protecting the Service and its users (Article 6(1)(f)).
- **To understand how our website is used and improve it**, using analytics. Lawful basis: your consent (Article 6(1)(a)).
- **To send you marketing emails** about new features and offers. Lawful basis: your consent (Article 6(1)(a)). You can withdraw consent at any time using the unsubscribe link in any marketing email or through your account.
- **To establish, exercise or defend legal claims and to comply with requests from authorities**. Lawful basis: legal obligation (Article 6(1)(c)) or our legitimate interests (Article 6(1)(f)).

Where we rely on legitimate interests, we have balanced our interests against your rights and freedoms. You can ask us for more information about that assessment.

## 5. AI processing and automated decision-making

To complete form fields that cannot be filled directly from your saved answers, the Service sends the relevant field labels and options, the text of the application page, your saved answers and the text of your CV to our AI provider, which generates suggested answers. This takes place on our own account with the AI provider. The provider acts as our processor and, under its business terms, does not use this data to train its models.

AI-generated answers may be inaccurate. The extension fills the form, but you always review it and submit the application yourself. We do not make any decision based solely on automated processing that produces legal or similarly significant effects for you within the meaning of Article 22 of the UK GDPR. Decisions about your application are made by the employer you apply to, not by us.

## 6. Special category and criminal offence data

Some optional answers you can save, such as ethnicity, religion or belief, sexual orientation, health or disability, and gender identity, are "special category data". Answers about criminal convictions are "criminal offence data". Both receive extra protection under UK law.

- Providing this data is **entirely optional**. The Service works without it, and you can leave any of these fields blank.
- We process it only to complete application forms at your request, and only on the basis of your **explicit consent** (Article 9(2)(a) UK GDPR and, for criminal offence data, Schedule 1, Part 3, paragraph 29 of the Data Protection Act 2018).
- You may withdraw your consent at any time by deleting these answers from your account. Withdrawal does not affect processing that took place before it, including applications you have already submitted.
- This data may be included in the information sent to our AI provider when a form asks a related question. Once you submit an application, it is shared with the employer to whom you choose to send it.

## 7. Who we share your personal data with

We do not sell your personal data and we do not share it with third parties for their own marketing.

We share personal data only with the following categories of recipients:

- **Service providers acting as our processors**, under written contracts that require them to protect your data and use it only on our instructions, namely:
- **Supabase**: database, authentication and file storage.
- **Render**: application hosting.
- **OpenAI** and, where configured, **Google** (Gemini): AI processing to generate suggested answers.
- **Stripe**: payment processing and subscription management. Stripe is also an independent controller for some payment data, under its own privacy policy.
- **Google Analytics**: website analytics, where you have consented.
- Our email delivery provider, for service and marketing emails.
- **Employers, recruiters and job boards**: when you submit an application form that the extension has filled, the data in that form goes to the organisation that operates the form. This disclosure is made by you, at your instruction, and that organisation is responsible for its use of your data.
- **Professional advisers**, such as accountants and lawyers, where necessary.
- **Law enforcement, regulators and courts**, where we are required by law or it is necessary to protect our rights, our users or others.
- **A buyer or successor**: if the business is sold, transferred or incorporated into a company, your data may be transferred to the new owner, who will be bound by this policy.

## 8. International transfers

Some of our service providers are based in, or process data in, countries outside the United Kingdom, including the United States and the European Economic Area. Where personal data is transferred outside the UK, we make sure it is protected by at least one of the following safeguards:

- a UK adequacy regulation (for example, for EEA countries, or for US organisations certified under the UK Extension to the EU-US Data Privacy Framework); or
- the International Data Transfer Agreement or the UK Addendum to the EU Standard Contractual Clauses issued by the Information Commissioner.

You can contact us for more information about the safeguards used for a particular transfer.

## 9. How long we keep your personal data

We keep personal data only as long as necessary for the purposes described in this policy:

- **Account, profile, answers and CV**: for as long as your account is active. When you delete your account, this data is deleted within **30 days**.
- **Special category and criminal offence answers**: until you delete them or delete your account, whichever is sooner.
- **Usage records**: for as long as your account is active, then deleted within 30 days of account deletion.
- **Billing and transaction records**: **6 years** from the end of the financial year to which they relate, as required by UK tax law.
- **Support correspondence**: up to 2 years after the enquiry is resolved.
- **Server and security logs**: up to 90 days, unless needed longer to investigate an incident.
- **Marketing consent records**: for as long as you remain subscribed, and for up to 2 years afterwards as evidence of consent.
- **Backups**: deleted data may remain in encrypted backups for up to 30 days, until those backups are overwritten.

We may keep data for longer where required by law or to establish, exercise or defend legal claims.

## 10. How we protect your personal data

We use appropriate technical and organisational measures to protect your personal data. These include encryption in transit (HTTPS/TLS), encryption of stored data, hashed passwords, database access controls that limit each user to their own data, and restricted administrative access.

No method of transmission or storage is completely secure. If a personal data breach is likely to result in a risk to your rights and freedoms, we will notify the Information Commissioner's Office within 72 hours of becoming aware of it. Where the risk is high, we will also notify you without undue delay.

## 11. Cookies and similar technologies

We use the following:

- **Strictly necessary storage**: browser storage and cookies needed to keep you signed in, secure your session and remember your choices. These do not require consent.
- **Payment cookies**: set by Stripe on its checkout and billing pages to process payments securely and prevent fraud.
- **Analytics cookies**: set by Google Analytics to collect information such as pages visited, time on site and approximate location, so we can improve the website. **We only set analytics cookies if you consent** through our cookie banner. You can change your choice at any time.
- **Extension storage**: the browser extension stores a sign-in token and settings in your browser's extension storage so that it can connect to your account.

For more information about Google's use of data, see Google's privacy policy. You can also block or delete cookies in your browser settings, but parts of the Service may then not work properly.

## 12. Your rights

Under UK data protection law, you have the following rights, subject to certain conditions and exceptions:

- **Right of access**: to obtain a copy of the personal data we hold about you.
- **Right to rectification**: to have inaccurate or incomplete data corrected. You can update most of your data directly in your account.
- **Right to erasure**: to have your personal data deleted.
- **Right to restriction**: to ask us to limit how we use your data.
- **Right to data portability**: to receive data you have provided to us in a structured, commonly used, machine-readable format, or have it sent to another organisation.
- **Right to object**: to processing based on our legitimate interests and, at any time, to direct marketing.
- **Right to withdraw consent**: where we rely on consent, at any time, without affecting processing carried out before withdrawal.
- **Rights related to automated decision-making**: see section 5.

To exercise any of these rights, contact us through our [contact form](/contact). We may need to verify your identity before acting on your request. We will respond within **one month**. In some cases we may extend this by up to two further months, and if so we will tell you why. We do not charge a fee unless a request is manifestly unfounded or excessive.

## 13. Complaints

If you have concerns about how we handle your personal data, please contact us first and we will try to resolve them. You also have the right to complain to the UK supervisory authority, the **Information Commissioner's Office (ICO)**, at [ico.org.uk/make-a-complaint](https://ico.org.uk/make-a-complaint) or on 0303 123 1113.

## 14. Your obligations

The Service is intended for individuals aged **18 or over**. We do not knowingly collect personal data from anyone under 18. If you believe a minor has given us personal data, please contact us and we will delete it.

The data you store in the Service should be about you. Do not upload personal data about other people, such as referees, unless you are entitled to share it.

## 15. Links to other websites

The Service and the extension operate on, and link to, websites run by third parties. We are not responsible for their privacy practices. Please read the privacy policy of each website you visit or apply through.

## 16. Changes to this policy

We may update this policy from time to time. The "Last updated" date at the top shows when it was last revised. If we make material changes, we will tell you by email or through the Service before they take effect.

## 17. Contact us

For any questions about this policy or your personal data, please contact us through our [contact form](/contact) or write to **[Full legal name]** trading as Gatecrasher, **[Postal address]**, United Kingdom.`;

export const TERMS_MD = `These terms govern your use of the Gatecrasher website and service (the "Service"). By creating an account or using the Service, you agree to them. If you do not agree, do not use the Service.

## 1. The Service

Gatecrasher helps you search for jobs on company websites, tailor your CV to each role and submit applications on your behalf. We may change, add or remove features at any time.

## 2. Your account

- You must be at least 16 years old and able to enter into a binding agreement.
- You are responsible for keeping your login details secure and for all activity under your account.
- The information you provide must be accurate and up to date.

## 3. Applications made on your behalf

When you run a workflow, you authorise Gatecrasher to act as your agent: to fill in and submit job applications, upload your CV and use the accounts you have connected. You are responsible for:

- reviewing your settings, CVs and the roles selected before running a workflow;
- making sure all information submitted in your name is true and accurate;
- any communication with employers that results from an application.

We do not guarantee interviews, job offers or any particular outcome, and we are not responsible for decisions made by employers or job websites.

## 4. Connected accounts and third-party services

You may connect AI providers, email accounts and job website accounts. You confirm that you have the right to use them and that our use on your behalf complies with their terms. Fees charged by third parties (for example, AI API usage) are your responsibility. We are not responsible for third-party services, their availability or their content.

## 5. Acceptable use

You agree not to:

- submit false, misleading or someone else's information;
- use the Service for spam, harassment or any unlawful purpose;
- attempt to break, overload, reverse engineer or gain unauthorised access to the Service;
- resell or provide the Service to others without our permission.

We may suspend or close accounts that break these rules.

## 6. Your content

You keep ownership of your CVs and other content. You grant us a limited licence to store, process and transmit that content only as needed to provide the Service. Our handling of personal data is described in our [Privacy Policy](/privacy).

## 7. AI-generated content

Tailored CVs and other text may be generated with AI and can contain mistakes. You are responsible for reviewing generated content before it is used.

## 8. Our intellectual property

The Service, its software, design and branding belong to Gatecrasher and its licensors. These terms do not give you any rights to them beyond using the Service.

## 9. Disclaimer

The Service is provided "as is" and "as available", without warranties of any kind, to the fullest extent permitted by law. We do not promise that it will be uninterrupted, error-free or that every application will be submitted successfully.

## 10. Limitation of liability

To the fullest extent permitted by law, Gatecrasher is not liable for indirect, incidental or consequential losses, or for lost opportunities, income or data. Our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. Nothing in these terms limits liability that cannot be limited by law.

## 11. Ending your use

You may stop using the Service and delete your account at any time. We may suspend or end your access if you break these terms or if we stop offering the Service.

## 12. Changes to these terms

We may update these terms. If the changes are significant, we will let you know through the Service or by email. Continuing to use the Service after changes take effect means you accept them.

## 13. Contact

Questions about these terms? [Contact us](/contact).`;

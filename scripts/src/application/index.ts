// Public API of the application step. Import only from here.
export { detectApplicationMethod } from './functions/detect-application-method';
export { prepareApplication } from './functions/prepare-application';
export { fillApplicationForm } from './functions/fill-application-form';
export { sendEmailApplication } from './functions/send-email-application';
export { submitApplication } from './functions/submit-application';
export { recordApplication } from './functions/record-application';
export { PASSWORD_TOKEN, buildAccountContext, withPassword, siteDomain, saveSiteAccount, recordAccount, type AccountContext, type AccountContextInput } from './functions/create-account';
export { waitForVerificationEmail, parseVerificationAnswer, emailBlock, type VerificationEmail, type VerificationDeps } from './functions/wait-for-verification-email';
export type * from './types';

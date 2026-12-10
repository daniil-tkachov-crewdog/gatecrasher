// Public API of the application stage (4 Create an account, 5 Fill the application form, 6 Apply). Import only from here.
export { applyToJob, parseFormAnswer, SCRIPT_SUBMIT_RULES, resolveActionId, personalInfoJson, type ApplyResult, type ApplyStatus, type ApplyOptions, type FormAnswer } from './functions/apply-to-job';
export { judgeConfirmation, confirmationTexts, formBlockers, waitForConfirmation, type Confirmation } from './functions/confirmation';
export { readFormPage, readFullText, describeFields, describeAction, runAction, type FormField, type FormPage, type FormAction } from './functions/form-page';
export { sendEmailApplication, applicationAddress, parseApplicationEmail, smtpServer, COVER_LETTER_FORMAT, type ApplicationEmail } from './functions/send-email-application';
export {
  PASSWORD_TOKEN,
  buildAccountContext,
  withPassword,
  generatePassword,
  siteDomain,
  findSiteAccount,
  saveSiteAccount,
  recordAccount,
  type AccountContext,
  type AccountContextInput,
} from './functions/create-account';
export { waitForVerificationEmail, parseVerificationAnswer, emailBlock, type VerificationEmail, type VerificationDeps } from './functions/wait-for-verification-email';

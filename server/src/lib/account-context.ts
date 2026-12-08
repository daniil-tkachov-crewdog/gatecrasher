// Application stage setup for one user's run (Create an account, Fill the application form, Apply): step settings,
// Personal Information, the fixed site password and the Email Connector mailbox (both decrypted here, server only).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ApplicationSetup } from '@gatecrasher/scripts/pipeline';
import { userStore } from './store.js';

export async function loadApplicationSetup(db: SupabaseClient, userId: string): Promise<ApplicationSetup> {
  const s = userStore(db, userId);
  const [account, apply, formFields, personalInfo, mail, password, mailPassword] = await Promise.all([
    s.get('create_account'),
    s.get('apply'),
    s.get('form_fields'),
    s.get('personal_info'),
    s.get('email_connector'),
    s.getSecret('site_password'),
    s.getSecret('email_password'),
  ]);
  const connected = !!mail.email && !!mailPassword && mail.status !== 'invalid';
  return {
    formFields,
    personalInfo,
    account: { ...account, password },
    mailbox: connected ? { provider: mail.provider, host: mail.host, port: mail.port, email: mail.email, password: mailPassword } : null,
    apply,
  };
}

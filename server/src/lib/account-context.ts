// The user's own details for the Application stage of a run (Create an account, Fill the application form, Apply):
// Personal Information, website account email / fixed password, SMTP server and the Email Connector mailbox
// (passwords decrypted here, server only). Step rules and prompts are admin settings.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ApplicationSetup } from '@gatecrasher/scripts/pipeline';
import { userStore } from './store.js';

export async function loadApplicationSetup(db: SupabaseClient, userId: string): Promise<ApplicationSetup> {
  const s = userStore(db, userId);
  const [account, smtp, personalInfo, mail, password, mailPassword] = await Promise.all([
    s.get('create_account'),
    s.get('apply'),
    s.get('personal_info'),
    s.get('email_connector'),
    s.getSecret('site_password'),
    s.getSecret('email_password'),
  ]);
  const connected = !!mail.email && !!mailPassword && mail.status !== 'invalid';
  return {
    personalInfo,
    account: { ...account, password },
    mailbox: connected ? { provider: mail.provider, host: mail.host, port: mail.port, email: mail.email, password: mailPassword } : null,
    smtp,
  };
}

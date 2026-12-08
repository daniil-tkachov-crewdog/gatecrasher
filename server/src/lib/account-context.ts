// "Create an account" setup for one user's application run: step settings, the fixed site password and the Email
// Connector mailbox (both decrypted here, server only). Not wired yet: the Application stage calls it once ported.
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildAccountContext, type AccountContext } from '@gatecrasher/scripts/application';
import type { WorkflowLog } from '@gatecrasher/scripts/pipeline';
import { userStore } from './store.js';

/** The account context if the step is on and ready, else null (logged when it is on but cannot run). */
export async function loadAccountContext(db: SupabaseClient, userId: string, log: WorkflowLog, who: string): Promise<AccountContext | null> {
  const s = userStore(db, userId);
  const [settings, mail, password, mailPassword] = await Promise.all([s.get('create_account'), s.get('email_connector'), s.getSecret('site_password'), s.getSecret('email_password')]);
  const { context, missing } = buildAccountContext({
    enabled: settings.enabled,
    codeWaitSec: settings.codeWaitSec,
    password,
    mailbox: { host: mail.host, port: mail.port, email: mail.email, password: mailPassword },
  });
  if (missing.length) await log.add('error', `Create an account is off for this application${who}`, `${missing.join('; ')} — log-in / sign-up pages will ask you for help`);
  return context;
}

import { EMAIL_PROVIDERS } from '../../shared/contracts';
import type { EmailProvider } from '../types';

/** IMAP server of a provider; 'custom' uses what the user typed. */
export function resolveImapServer(provider: EmailProvider, host: string, port: number): { host: string; port: number } {
  const p = EMAIL_PROVIDERS.find((o) => o.value === provider);
  return provider === 'custom' || !p ? { host: host.trim(), port: port || 993 } : { host: p.host, port: p.port };
}

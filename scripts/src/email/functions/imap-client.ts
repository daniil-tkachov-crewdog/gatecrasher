import { ImapFlow } from 'imapflow';
import { assertPublicHost } from '../../shared/net-guard';
import type { MailboxCredentials } from '../types';

const TIMEOUT_MS = 20_000;

/** Connected IMAP client; socket errors after logout are swallowed so they cannot crash the server. */
export async function openImap(c: MailboxCredentials): Promise<ImapFlow> {
  await assertPublicHost(c.host); // SSRF: no private / internal mail servers
  const client = new ImapFlow({
    host: c.host,
    port: c.port,
    secure: true,
    auth: { user: c.email, pass: c.password },
    logger: false,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS * 3,
  });
  client.on('error', () => undefined);
  await client.connect();
  return client;
}

export const closeImap = (c: ImapFlow) => c.logout().catch(() => c.close());

export function formatFrom(from: { name?: string | undefined; address?: string | undefined } | undefined): string {
  return from ? (from.name ? `${from.name} <${from.address ?? ''}>` : from.address ?? '') : '';
}

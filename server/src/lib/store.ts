// Per-user persistence on Supabase (service role, always filtered by user id): settings sections, encrypted secrets, logs.
// Replaces Job Spammer's localStore JSON files, safeStorage and the system lines of logStore.
import type { SupabaseClient } from '@supabase/supabase-js';
import { decryptSecret, encryptSecret } from '@gatecrasher/scripts/shared';
import { resolveSection, type SettingsSection, type SettingsSections } from '@gatecrasher/scripts/settings';
import { config } from '../config.js';

export type SecretKind = 'ai_api_key' | 'email_password' | 'site_password';

export class HttpError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

function encryptionKey(): string {
  if (!config.encryptionKey) throw new HttpError(503, 'ENCRYPTION_KEY is not set on the server');
  return config.encryptionKey;
}

export function userStore(db: SupabaseClient, userId: string) {
  return {
    /** A settings section merged with its defaults. */
    async get<K extends SettingsSection>(section: K): Promise<SettingsSections[K]> {
      const { data, error } = await db.from('user_settings').select('value').eq('user_id', userId).eq('section', section).maybeSingle();
      if (error) throw error;
      return resolveSection(section, data?.value);
    },

    /** Normalises and saves a section; returns what was stored. */
    async put<K extends SettingsSection>(section: K, value: unknown): Promise<SettingsSections[K]> {
      const clean = resolveSection(section, value);
      const { error } = await db.from('user_settings').upsert({ user_id: userId, section, value: clean });
      if (error) throw error;
      return clean;
    },

    async hasSecret(kind: SecretKind): Promise<boolean> {
      const { count, error } = await db.from('user_secrets').select('kind', { count: 'exact', head: true }).eq('user_id', userId).eq('kind', kind);
      if (error) throw error;
      return (count ?? 0) > 0;
    },

    /** Decrypted secret, or '' if none is saved. */
    async getSecret(kind: SecretKind): Promise<string> {
      const { data, error } = await db.from('user_secrets').select('ciphertext').eq('user_id', userId).eq('kind', kind).maybeSingle();
      if (error) throw error;
      return data ? decryptSecret(data.ciphertext as string, encryptionKey()) : '';
    },

    async putSecret(kind: SecretKind, plain: string): Promise<void> {
      const { error } = await db.from('user_secrets').upsert({ user_id: userId, kind, ciphertext: encryptSecret(plain, encryptionKey()) });
      if (error) throw error;
    },

    async deleteSecret(kind: SecretKind): Promise<void> {
      const { error } = await db.from('user_secrets').delete().eq('user_id', userId).eq('kind', kind);
      if (error) throw error;
    },

    /** System line for the Logs tab. Never fails the request. */
    async log(message: string, details = '', level: 'info' | 'warn' | 'error' = 'info'): Promise<void> {
      await db.from('logs').insert({ user_id: userId, level, message, context: { type: level === 'error' ? 'error' : 'system', details } }).then(
        () => undefined,
        () => undefined,
      );
    },
  };
}

export type UserStore = ReturnType<typeof userStore>;

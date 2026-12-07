// Server-side Supabase client (service role). Every query must filter by the user id it acts for.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type Db = SupabaseClient;

export function createServiceClient(url: string, secretKey: string): Db {
  return createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

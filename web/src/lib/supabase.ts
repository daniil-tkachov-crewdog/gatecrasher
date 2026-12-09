// Browser Supabase client (publishable key only — never the secret key).
import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// A password reset email link signs the user in; make sure it always opens the set-new-password page,
// whatever URL Supabase redirected to (it falls back to the site's home page if the redirect isn't allow-listed).
if (window.location.hash.includes('type=recovery') && window.location.pathname !== '/reset-password') {
  window.history.replaceState(null, '', `/reset-password${window.location.search}${window.location.hash}`);
}

export const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey, {
  auth: { persistSession: true, autoRefreshToken: true },
});

// Typed, validated access to VITE_* environment variables (read from the repo-root .env).
function need(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_PUBLISHABLE_KEY'): string {
  const v = import.meta.env[key] as string | undefined;
  if (!v) throw new Error(`Missing env var ${key}`);
  return v;
}

export const env = {
  supabaseUrl: need('VITE_SUPABASE_URL'),
  supabasePublishableKey: need('VITE_SUPABASE_PUBLISHABLE_KEY'),
};

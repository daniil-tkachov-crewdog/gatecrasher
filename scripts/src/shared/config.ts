// Loads and validates environment configuration once at startup. Fails fast on missing keys.
export interface Config {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  aiApiKey: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const need = (k: string): string => {
    const v = env[k];
    if (!v) throw new Error(`Missing env var ${k}`);
    return v;
  };
  return {
    supabaseUrl: need('SUPABASE_URL'),
    supabaseServiceRoleKey: need('SUPABASE_SERVICE_ROLE_KEY'),
    aiApiKey: need('AI_API_KEY'),
  };
}

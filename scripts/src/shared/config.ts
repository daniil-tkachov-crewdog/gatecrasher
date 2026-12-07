// Loads and validates environment configuration once at startup. Fails fast on missing keys.
export interface Config {
  supabaseUrl: string;
  supabaseSecretKey: string;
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
    supabaseSecretKey: need('SUPABASE_SECRET_KEY'),
    aiApiKey: need('AI_API_KEY'),
  };
}

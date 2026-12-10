// OpenAI client (Responses API), ported from Job Spammer core/ai/aiClient.ts + the connection check of aiSettings.ts.
// Callers pass the app's key (server AI_API_KEY) + the admin default model; nothing here reads storage.

/** OpenAI key state shown in Admin → Settings. */
export type AiConnectionStatus = 'missing' | 'checking' | 'connected' | 'invalid' | 'unverified';

const RESPONSES_URL = 'https://api.openai.com/v1/responses';
const MODELS_URL = 'https://api.openai.com/v1/models';
const TIMEOUT_MS = 180_000;

interface ResponsesBody {
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  error?: { message?: string } | null;
}

/** Strict JSON schema: the answer is forced to be JSON matching it (root must be an object). */
export interface JsonFormat {
  name: string;
  schema: Record<string, unknown>;
}

export interface AiCredentials {
  apiKey: string;
  /** Admin default model (Admin → Settings). */
  model: string;
  /** Admin default web search. */
  webSearch: boolean;
}

export interface AskOptions {
  signal?: AbortSignal;
  format?: JsonFormat;
  /** Per-step override; '' / undefined = the admin default model. */
  model?: string;
  /** Per-step override; undefined = the admin default. */
  webSearch?: boolean;
}

/** Sends one prompt. Throws an Error with a readable message on any failure. */
export async function askAi(creds: AiCredentials, prompt: string, opts: AskOptions = {}): Promise<{ model: string; output: string; webSearch: boolean }> {
  if (!creds.apiKey) throw new Error('No OpenAI API key: set AI_API_KEY on the server');
  const model = opts.model || creds.model;
  if (!model) throw new Error('No AI model chosen');
  const webSearch = opts.webSearch ?? creds.webSearch;

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;
  let body: ResponsesBody | null;
  try {
    res = await fetch(RESPONSES_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: prompt,
        ...(webSearch ? { tools: [{ type: 'web_search' }] } : {}),
        ...(opts.format ? { text: { format: { type: 'json_schema', name: opts.format.name, schema: opts.format.schema, strict: true } } } : {}),
      }),
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
    });
    body = (await res.json().catch(() => null)) as ResponsesBody | null;
  } catch (err) {
    if (timeout.aborted && !opts.signal?.aborted) throw new Error(`Timed out: no answer from OpenAI after ${TIMEOUT_MS / 1000}s (model ${model})`);
    throw new Error(`Could not reach OpenAI: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${body?.error?.message ?? res.statusText}`);

  const output = (body?.output ?? [])
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text')
    .map((c) => c.text ?? '')
    .join('\n')
    .trim();
  if (!output) throw new Error('OpenAI returned an empty answer');
  return { model, output, webSearch };
}

export interface AiKeyCheck {
  status: Exclude<AiConnectionStatus, 'checking'>;
  message: string;
  /** Model ids available for the key, sorted ([] unless connected). */
  models: string[];
}

/** Checks an OpenAI key and lists its models. Never throws. */
export async function checkAiKey(apiKey: string): Promise<AiKeyCheck> {
  if (!apiKey) return { status: 'missing', message: '', models: [] };
  try {
    const res = await fetch(MODELS_URL, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) {
      const body = (await res.json()) as { data?: { id: string }[] };
      return { status: 'connected', message: '', models: (body.data ?? []).map((m) => m.id).sort() };
    }
    if (res.status === 401 || res.status === 403) return { status: 'invalid', message: 'OpenAI rejected the API key', models: [] };
    return { status: 'unverified', message: `OpenAI returned HTTP ${res.status}`, models: [] };
  } catch {
    return { status: 'unverified', message: 'Could not reach OpenAI', models: [] };
  }
}

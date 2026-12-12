// AI client: OpenAI (Responses API) or Google Gemini (generateContent), picked by the model name ("gemini…" = Gemini).
// Callers pass the app's keys (server AI_API_KEY, GEMINI_API_KEY) + the admin default model; nothing here reads storage.
import { providerOf } from './contracts/prompts';

/** AI key state shown in Admin → Settings. */
export type AiConnectionStatus = 'missing' | 'checking' | 'connected' | 'invalid' | 'unverified';

const RESPONSES_URL = 'https://api.openai.com/v1/responses';
const MODELS_URL = 'https://api.openai.com/v1/models';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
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
  /** OpenAI key (AI_API_KEY). */
  apiKey: string;
  /** Google Gemini key (GEMINI_API_KEY). */
  geminiKey?: string;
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
  const model = opts.model || creds.model;
  if (!model) throw new Error('No AI model chosen');
  const webSearch = opts.webSearch ?? creds.webSearch;
  if (providerOf(model) === 'gemini') return askGemini(creds.geminiKey ?? '', model, prompt, webSearch, opts);
  if (!creds.apiKey) throw new Error('No OpenAI API key: set AI_API_KEY on the server');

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

interface GeminiBody {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string } | null;
}

/** The JSON object in a text answer (drops ``` fences and any words around it). */
export function extractJson(text: string): string {
  const t = text.replace(/```(?:json)?/gi, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  return start >= 0 && end > start ? t.slice(start, end + 1) : t;
}

async function askGemini(apiKey: string, model: string, prompt: string, webSearch: boolean, opts: AskOptions): Promise<{ model: string; output: string; webSearch: boolean }> {
  if (!apiKey) throw new Error('No Gemini API key: set GEMINI_API_KEY on the server');
  const id = model.replace(/^models\//, '');
  // With Google Search on, the JSON shape goes in the prompt (not every Gemini model takes a schema together with search).
  const schemaInPrompt = !!opts.format && webSearch;
  const text = schemaInPrompt
    ? `${prompt}\n\nAnswer with only one JSON object, no other text, matching this JSON schema:\n${JSON.stringify(opts.format!.schema)}`
    : prompt;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;
  let body: GeminiBody | null;
  try {
    res = await fetch(`${GEMINI_URL}/${encodeURIComponent(id)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text }] }],
        ...(webSearch ? { tools: [{ google_search: {} }] } : {}),
        ...(opts.format && !schemaInPrompt ? { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: opts.format.schema } } : {}),
      }),
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
    });
    body = (await res.json().catch(() => null)) as GeminiBody | null;
  } catch (err) {
    if (timeout.aborted && !opts.signal?.aborted) throw new Error(`Timed out: no answer from Gemini after ${TIMEOUT_MS / 1000}s (model ${id})`);
    throw new Error(`Could not reach Gemini: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${body?.error?.message ?? res.statusText}`);
  if (body?.promptFeedback?.blockReason) throw new Error(`Gemini blocked the prompt: ${body.promptFeedback.blockReason}`);
  const raw = (body?.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!raw) throw new Error(`Gemini returned an empty answer${body?.candidates?.[0]?.finishReason ? ` (${body.candidates[0].finishReason})` : ''}`);
  return { model: id, output: opts.format ? extractJson(raw) : raw, webSearch };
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

/** Checks a Gemini key and lists its models that can answer prompts. Never throws. */
export async function checkGeminiKey(apiKey: string): Promise<AiKeyCheck> {
  if (!apiKey) return { status: 'missing', message: '', models: [] };
  try {
    const res = await fetch(`${GEMINI_URL}?pageSize=1000`, { headers: { 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) {
      const body = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
      const models = (body.models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((m) => m.startsWith('gemini'))
        .sort();
      return { status: 'connected', message: '', models };
    }
    if (res.status === 400 || res.status === 401 || res.status === 403) return { status: 'invalid', message: 'Google rejected the Gemini API key', models: [] };
    return { status: 'unverified', message: `Gemini returned HTTP ${res.status}`, models: [] };
  } catch {
    return { status: 'unverified', message: 'Could not reach Gemini', models: [] };
  }
}

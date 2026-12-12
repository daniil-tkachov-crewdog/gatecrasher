import { afterEach, describe, expect, it, vi } from 'vitest';
import { askAi, extractJson } from '../ai';
import { providerOf } from '../contracts';

const creds = { apiKey: 'sk-openai', geminiKey: 'g-key', model: 'gpt-6-luna', webSearch: false };
const format = { name: 'x', schema: { type: 'object', properties: { a: { type: 'string' } } } };

function mockFetch(body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('AI providers', () => {
  it('tells Gemini models from OpenAI models', () => {
    expect(providerOf('gemini-pro-latest')).toBe('gemini');
    expect(providerOf('models/gemini-2.5-flash')).toBe('gemini');
    expect(providerOf('gpt-6-luna')).toBe('openai');
  });

  it('pulls the JSON object out of a fenced answer', () => {
    expect(extractJson('Here:\n```json\n{"a":"1"}\n```')).toBe('{"a":"1"}');
  });

  it('sends Gemini models to Google with Google Search and the schema in the prompt', async () => {
    const fn = mockFetch({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '```json\n{"a":"b"}\n```' }] } }] });
    const res = await askAi(creds, 'find', { model: 'gemini-pro-latest', webSearch: true, format });
    expect(res).toEqual({ model: 'gemini-pro-latest', output: '{"a":"b"}', webSearch: true });
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('generativelanguage.googleapis.com/v1beta/models/gemini-pro-latest:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('g-key');
    const body = JSON.parse(String(init.body));
    expect(body.tools).toEqual([{ google_search: {} }]);
    expect(body.generationConfig).toBeUndefined();
    expect(body.contents[0].parts[0].text).toContain('JSON schema');
  });

  it('forces the schema on Gemini when search is off', async () => {
    const fn = mockFetch({ candidates: [{ content: { parts: [{ text: '{"a":"b"}' }] } }] });
    await askAi(creds, 'find', { model: 'gemini-flash-latest', webSearch: false, format });
    const body = JSON.parse(String((fn.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.tools).toBeUndefined();
    expect(body.generationConfig).toEqual({ responseMimeType: 'application/json', responseJsonSchema: format.schema });
  });

  it('keeps OpenAI models on OpenAI', async () => {
    const fn = mockFetch({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'hi' }] }] });
    const res = await askAi(creds, 'hello');
    expect(res.output).toBe('hi');
    expect((fn.mock.calls[0] as unknown as [string])[0]).toContain('api.openai.com');
  });

  it('says when the Gemini key is missing', async () => {
    await expect(askAi({ ...creds, geminiKey: '' }, 'x', { model: 'gemini-pro-latest' })).rejects.toThrow('GEMINI_API_KEY');
  });
});

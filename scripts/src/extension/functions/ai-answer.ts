// The AI call for the fields the script could not fill: prompt, strict JSON format and a cleaned answer.
import type { ExtensionAnswers, PersonalInfo } from '../../shared/contracts';
import { fillTemplate } from '../../shared/template';
import type { FormFieldInfo } from '../types';
import { pickOption } from './pick-option';

/** Most characters of the page text sent to the AI. */
export const PAGE_CHARS = 8_000;
export const CV_CHARS = 20_000;
export const MAX_AI_FIELDS = 60;

export interface AiField {
  id: string;
  label: string;
  kind: FormFieldInfo['kind'];
  options: string[];
  required: boolean;
}

export interface AiFieldAnswer {
  id: string;
  /** '' when the AI could not answer. */
  value: string;
  /** Why the user must answer it ('' = answered). */
  askUser: string;
}

export const AI_ANSWER_FORMAT = {
  name: 'form_answers',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['answers'],
    properties: {
      answers: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'value', 'askUser'],
          properties: { id: { type: 'string' }, value: { type: 'string' }, askUser: { type: 'string' } },
        },
      },
    },
  },
};

function candidateText(answers: ExtensionAnswers, personal: PersonalInfo): string {
  const lines = [...Object.entries({ ...personal, ...answers }).filter(([k, v]) => k !== 'custom' && typeof v === 'string' && v.trim()).map(([k, v]) => `${k}: ${String(v)}`)];
  for (const c of answers.custom) lines.push(`Q: ${c.question}\nA: ${c.answer}`);
  return lines.join('\n') || '(none)';
}

export function buildAnswerPrompt(template: string, input: { answers: ExtensionAnswers; personal: PersonalInfo; cvText: string; pageText: string; fields: AiField[] }): string {
  const fields = input.fields.slice(0, MAX_AI_FIELDS).map((f) => ({
    id: f.id,
    question: f.label.slice(0, 500),
    type: f.kind,
    ...(f.options.length ? { options: f.options.slice(0, 60).map((o) => o.slice(0, 200)) } : {}),
    required: f.required,
  }));
  return fillTemplate(template, {
    CANDIDATE: candidateText(input.answers, input.personal),
    CV: input.cvText.trim().slice(0, CV_CHARS) || '(no CV uploaded)',
    PAGE: input.pageText.replace(/\s+/g, ' ').trim().slice(0, PAGE_CHARS) || '(empty)',
    FIELDS: JSON.stringify(fields, null, 1),
  });
}

/** The AI's answers, kept only for asked fields; a choice answer must be one of the options. */
export function cleanAiAnswers(raw: unknown, fields: AiField[]): AiFieldAnswer[] {
  const list = (raw && typeof raw === 'object' && Array.isArray((raw as { answers?: unknown }).answers) ? (raw as { answers: unknown[] }).answers : []) as Record<string, unknown>[];
  const byId = new Map(fields.map((f) => [f.id, f]));
  const out: AiFieldAnswer[] = [];
  for (const a of list) {
    const f = byId.get(String(a?.id ?? ''));
    if (!f) continue;
    byId.delete(f.id);
    let value = typeof a.value === 'string' ? a.value.trim().slice(0, 5_000) : '';
    let askUser = typeof a.askUser === 'string' ? a.askUser.trim().slice(0, 200) : '';
    if (value && f.options.length) value = pickOption(f.options, value) ?? '';
    if (!value && !askUser) askUser = 'The AI could not answer it';
    if (value) askUser = '';
    out.push({ id: f.id, value, askUser });
  }
  for (const f of byId.values()) out.push({ id: f.id, value: '', askUser: 'The AI could not answer it' });
  return out;
}

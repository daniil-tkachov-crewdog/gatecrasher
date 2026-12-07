// {X} placeholder filling for prompts and the search query (ported from Job Spammer steps/entryData.ts).
export type TemplateValues = Record<string, string>;

/** Replaces every {KEY} in `template` with its value. Unknown placeholders are left as they are. */
export function fillTemplate(template: string, values: TemplateValues): string {
  return template.replace(/\{([A-Z0-9_]+)\}/g, (m, k: string) => values[k] ?? m);
}

/** One "KEY: value" per line, for logs. */
export function describeValues(values: TemplateValues): string {
  return Object.entries(values)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

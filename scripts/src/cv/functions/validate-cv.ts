import type { CvContent } from '../types';

const asStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asRec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Parses the AI's CV answer (JSON, possibly wrapped in text) into CvContent. Throws if there is no CV content. */
export function validateCv(output: string): CvContent {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  const d = asRec(JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output));
  const p = asRec(d.personal);
  const cv: CvContent = {
    personal: { name: asStr(p.name), phone: asStr(p.phone), email: asStr(p.email), location: asStr(p.location), nationality: asStr(p.nationality) },
    title: asStr(d.title),
    summary: asStr(d.summary),
    skills: asList(d.skills).map((s) => ({ category: asStr(asRec(s).category), items: asList(asRec(s).items).map(asStr).filter(Boolean) })),
    experience: asList(d.experience).map((e) => {
      const r = asRec(e);
      return { title: asStr(r.title), company: asStr(r.company), location: asStr(r.location), bullets: asList(r.bullets).map(asStr).filter(Boolean) };
    }),
    education: asList(d.education).map((e) => {
      const r = asRec(e);
      return { degree: asStr(r.degree), school: asStr(r.school), location: asStr(r.location), start: asStr(r.start), end: asStr(r.end) };
    }),
    certifications: asList(d.certifications).map(asStr).filter(Boolean),
    languages: asList(d.languages)
      .map((l) => ({ language: asStr(asRec(l).language), level: asStr(asRec(l).level) }))
      .filter((l) => l.language),
  };
  if (!cv.experience.length && !cv.summary) throw new Error('The AI answer has no CV content');
  return cv;
}

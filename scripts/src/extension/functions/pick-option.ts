// The option of a select / radio group that means the saved answer ("Yes" → "Yes, I am", "UK" → "United Kingdom").
import { normalize } from './text';

const ALIASES: Record<string, string[]> = {
  yes: ['yes', 'y', 'true', 'i am', 'i do', 'i will'],
  no: ['no', 'n', 'false', 'i am not', 'i do not', 'i will not', 'none'],
  'united kingdom': ['uk', 'u k', 'great britain', 'gb', 'england', 'scotland', 'wales', 'northern ireland', 'britain'],
  'united states': ['us', 'usa', 'u s', 'u s a', 'america', 'united states of america'],
  male: ['male', 'man', 'boy'],
  female: ['female', 'woman', 'girl'],
  christian: ['christian', 'christianity', 'christian all denominations'],
  muslim: ['muslim', 'islam'],
  jewish: ['jewish', 'judaism'],
  hindu: ['hindu', 'hinduism'],
  sikh: ['sikh', 'sikhism'],
  buddhist: ['buddhist', 'buddhism'],
  'no religion': ['no religion', 'none', 'atheist', 'atheism', 'no religion or belief'],
  heterosexual: ['heterosexual', 'straight', 'heterosexual straight', 'straight heterosexual'],
  'prefer not to say': ['prefer not to say', 'prefer not to answer', 'decline to answer', 'decline to self identify', 'i do not wish to answer', 'rather not say'],
};

/** Every way of saying the value (the value itself + its alias group). */
function forms(value: string): string[] {
  const v = normalize(value);
  const out = new Set([v]);
  for (const [canon, list] of Object.entries(ALIASES)) {
    if (canon === v || list.includes(v)) {
      out.add(canon);
      for (const a of list) out.add(a);
    }
  }
  return [...out].filter(Boolean);
}

/** The matching option, or null. Exact match first, then an option starting with the value, then whole-word contains. */
export function pickOption(options: string[], value: string): string | null {
  if (!value.trim()) return null;
  const opts = options.map((o) => ({ raw: o, n: normalize(o) })).filter((o) => o.n);
  const wanted = forms(value);
  for (const w of wanted) {
    const hit = opts.find((o) => o.n === w);
    if (hit) return hit.raw;
  }
  for (const w of wanted) {
    const hit = opts.find((o) => o.n.startsWith(`${w} `));
    if (hit) return hit.raw;
  }
  // Longer values only: "2 years" must not pick "2 to 5 years" by a contains match of a short word.
  for (const w of wanted.filter((x) => x.length >= 4)) {
    const hit = opts.find((o) => ` ${o.n} `.includes(` ${w} `) || (o.n.length >= 4 && ` ${w} `.includes(` ${o.n} `)));
    if (hit) return hit.raw;
  }
  return null;
}

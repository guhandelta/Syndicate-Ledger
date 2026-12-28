/**
 * The language the game is read in. Tamil comes first; English stays a switch on the start page.
 *
 * Every piece of story text (`Text` in caseTypes.ts) can carry a Tamil version under `ta`, and every
 * screen label lives in src/ui/i18n.ts with an English and a Tamil entry. Anything not written in
 * Tamil yet falls back to English, so the game always reads whole while the Tamil text is written.
 *
 * The choice is kept in the browser and the page reloads when it changes, so nothing on screen keeps
 * text from the old language.
 */
export type Lang = 'ta' | 'en';
export const LANGS: Lang[] = ['ta', 'en'];
/** Each language named in itself, for the switch. */
export const LANG_NAMES: Record<Lang, string> = { ta: 'தமிழ்', en: 'English' };
export const LANG_KEY = 'syndicate-ledger:lang';

/**
 * Until Case 1 is written in Tamil, a new player starts in English unless their browser asks for Tamil.
 * Flip this to 'ta' once the Tamil story is in, so the game opens in Tamil for everyone.
 */
export const DEFAULT_LANG: Lang = 'en';

let current: Lang = DEFAULT_LANG;

export const getLang = (): Lang => current;
export const setLang = (l: Lang) => {
  current = l;
};

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as string[]).includes(v);

/** The saved choice, else Tamil when the browser's own languages put Tamil first, else the default. */
export function pickLang(saved: string | null | undefined, browser: readonly string[] = []): Lang {
  if (isLang(saved)) return saved;
  const first = browser[0]?.toLowerCase() ?? '';
  if (first === 'ta' || first.startsWith('ta-')) return 'ta';
  return DEFAULT_LANG;
}

const TAMIL = /[\u0B80-\u0BFF]/;
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

/**
 * Walks a case file (or any part of it) for story text and checks each Tamil version: it must be text or
 * a crime/friendly pair, be written in Tamil letters, and keep the same {placeholders} as the English.
 * Also counts how many story lines have Tamil, for the validator's coverage line.
 */
export function checkTamil(node: unknown, path = ''): { problems: string[]; lines: number; tamil: number } {
  const out = { problems: [] as string[], lines: 0, tamil: 0 };
  const visit = (n: unknown, at: string) => {
    if (Array.isArray(n)) return n.forEach((v, i) => visit(v, `${at}[${i}]`));
    if (!n || typeof n !== 'object') return;
    const o = n as Record<string, unknown>;
    if (typeof o.crime === 'string') {
      out.lines++;
      if (o.ta !== undefined) {
        out.tamil++;
        const ta = o.ta as unknown;
        const pairs: [string, unknown][] =
          typeof ta === 'string' ? [['crime', ta]] : ta && typeof ta === 'object' ? [['crime', (ta as Record<string, unknown>).crime], ['friendly', (ta as Record<string, unknown>).friendly]] : [];
        if (!pairs.length || typeof pairs[0][1] !== 'string') out.problems.push(`${at}.ta must be text or { crime, friendly? }`);
        for (const [tone, v] of pairs) {
          if (v === undefined) continue;
          if (typeof v !== 'string') { out.problems.push(`${at}.ta.${tone} must be text`); continue; }
          if (!TAMIL.test(v)) out.problems.push(`${at}.ta${typeof ta === 'string' ? '' : '.' + tone} has no Tamil letters`);
          const english = tone === 'friendly' ? (o.friendly as string | undefined) ?? (o.crime as string) : (o.crime as string);
          if (holes(v) !== holes(english)) out.problems.push(`${at}.ta${typeof ta === 'string' ? '' : '.' + tone} must keep the placeholders {${holes(english)}}`);
        }
      }
    }
    for (const [k, v] of Object.entries(o)) if (k !== 'ta') visit(v, at ? `${at}.${k}` : k);
  };
  visit(node, path);
  return out;
}

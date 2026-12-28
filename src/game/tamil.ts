/**
 * Tamil grammar for generated clues: case endings joined the way Tamil joins them, times and days as a Tamil
 * reader says them, and the case's own word list (`CaseFile.tamilWords`) for rooms, names and other words the
 * generator puts into sentences.
 *
 * Tamil marks a noun's role with an ending (கேனை, கேனுக்கு, கேனிடம்) and the ending changes the word it joins.
 * A word not written in Tamil letters (a name Guha has not given a Tamil form yet, "Warehouse 9") takes the
 * ending after a hyphen instead: "Kane-ஐ".
 */
import type { CaseFile } from './caseTypes';

/** Accusative ஐ, dative கு, locative இல், genitive இன், sociative உடன், "from a person" இடம், and "and" உம். */
export type Case = 'acc' | 'dat' | 'loc' | 'gen' | 'soc' | 'from' | 'and';

const TAMIL = /[\u0B80-\u0BFF]$/;
const PULLI = '\u0BCD';
/** Vowel signs (and independent vowels) after which an ending joins with ய; the rest join with வ. */
const FRONT = /[\u0BBF\u0BC0\u0BC6\u0BC7\u0BC8\u0B87\u0B88\u0B8E\u0B8F\u0B90]$/;
const SIGN = /[\u0BBE-\u0BCC]$/;
const CONSONANT = /[\u0B95-\u0BB9]/;
/** One short syllable closed by a consonant (கல், டிப், எண்): the consonant doubles before a vowel ending. */
const SHORT_CLOSED = /^(?:[\u0B95-\u0BB9][\u0BBF\u0BC1\u0BC6\u0BCA]?|[\u0B85\u0B87\u0B89\u0B8E\u0B92])([\u0B95-\u0BB9])\u0BCD$/;

/** How each ending is written after a hyphen, when the word is not in Tamil letters. */
const HYPHEN: Record<Case, string> = { acc: 'ஐ', dat: 'க்கு', loc: 'இல்', gen: 'இன்', soc: 'உடன்', from: 'இடம்', and: 'உம்' };
/** Each ending as a vowel sign + the rest, to join to a word ending in a consonant. */
const AFTER_CONSONANT: Record<Case, string> = { acc: '\u0BC8', dat: '\u0BC1க்கு', loc: '\u0BBFல்', gen: '\u0BBFன்', soc: '\u0BC1டன்', from: '\u0BBFடம்', and: '\u0BC1ம்' };
/** Each ending after a vowel, with the glide (ய or வ) that joins them. */
const AFTER_FRONT: Record<Case, string> = { acc: 'யை', dat: 'க்கு', loc: 'யில்', gen: 'யின்', soc: 'யுடன்', from: 'யிடம்', and: 'யும்' };
const AFTER_BACK: Record<Case, string> = { acc: 'வை', dat: 'வுக்கு', loc: 'வில்', gen: 'வின்', soc: 'வுடன்', from: 'விடம்', and: 'வும்' };

/** The word with a case ending joined to it: கேன் → கேனை, லின் → லினுக்கு, கிடங்கு → கிடங்கில், மீனா → மீனாவை. */
export function caseOf(word: string, c: Case): string {
  const w = word.trimEnd();
  if (!TAMIL.test(w)) return `${w}-${HYPHEN[c]}`;
  if (w.endsWith(PULLI)) {
    // -ம் becomes -த்த before an ending: இலக்கம் → இலக்கத்தை, இலக்கத்துக்கு
    if (w.endsWith('ம்') && c !== 'and') return `${w.slice(0, -2)}த்த${AFTER_CONSONANT[c]}`;
    const short = w.split(' ').pop()!.match(SHORT_CLOSED);
    const base = short ? `${w}${short[1]}` : w.slice(0, -1);
    return `${base}${AFTER_CONSONANT[c]}`;
  }
  // a word of two or more syllables ending in a short u drops it: கிடங்கு → கிடங்கை, கிடங்கில்
  if (w.endsWith('\u0BC1') && [...w].filter((ch) => CONSONANT.test(ch)).length > 1) return `${w.slice(0, -1)}${AFTER_CONSONANT[c]}`;
  if (FRONT.test(w)) return `${w}${AFTER_FRONT[c]}`;
  if (SIGN.test(w) || CONSONANT.test(w.slice(-1))) return `${w}${AFTER_BACK[c]}`;
  return `${w}-${HYPHEN[c]}`;
}

const DAYS: Record<string, string> = { Mon: 'திங்கள்', Tue: 'செவ்வாய்', Wed: 'புதன்', Thu: 'வியாழன்', Fri: 'வெள்ளி', Sat: 'சனி', Sun: 'ஞாயிறு' };
const MONTHS: Record<string, string> = {
  Jan: 'ஜனவரி', Feb: 'பிப்ரவரி', Mar: 'மார்ச்', Apr: 'ஏப்ரல்', May: 'மே', Jun: 'ஜூன்',
  Jul: 'ஜூலை', Aug: 'ஆகஸ்ட்', Sep: 'செப்டம்பர்', Oct: 'அக்டோபர்', Nov: 'நவம்பர்', Dec: 'டிசம்பர்',
};

/** The part of the day an hour falls in, as a clock time is said in Tamil. */
export function dayPart(h: number): string {
  if (h < 4) return 'நள்ளிரவு';
  if (h < 6) return 'அதிகாலை';
  if (h < 12) return 'காலை';
  if (h < 16) return 'மதியம்';
  if (h < 19) return 'மாலை';
  return 'இரவு';
}

/** The hour of a row label such as "8pm", "10 PM", "12 AM" or "Midnight", or null when it is not a clock time. */
function hourOf(s: string): { h: number; mm: string } | null {
  if (/^midnight$/i.test(s)) return { h: 0, mm: '' };
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (!m) return null;
  const h12 = Number(m[1]) % 12;
  return { h: m[3].toLowerCase() === 'pm' ? h12 + 12 : h12, mm: m[2] ? `:${m[2]}` : '' };
}

/** A row label as a Tamil noun: "இரவு 8 மணி", "திங்கள்", "ஜனவரி". Anything else is looked up in the word list. */
export function timeTa(s: string, words?: Record<string, string>): string {
  const clock = hourOf(s);
  if (clock) {
    const twelve = clock.h % 12 === 0 ? 12 : clock.h % 12;
    return `${dayPart(clock.h)} ${twelve}${clock.mm || ' மணி'}`;
  }
  return DAYS[s] ?? MONTHS[s] ?? words?.[s] ?? s;
}

/** A row label as "when": "இரவு 8 மணிக்கு", "திங்கள்கிழமை", "ஜனவரி மாதத்தில்". */
export function atTa(s: string, words?: Record<string, string>): string {
  const clock = hourOf(s);
  if (clock) return clock.mm ? `${timeTa(s)}-க்கு` : `${timeTa(s)}க்கு`;
  if (DAYS[s]) return `${DAYS[s]}கிழமை`;
  if (MONTHS[s]) return `${MONTHS[s]} மாதத்தில்`;
  return caseOf(timeTa(s, words), 'loc');
}

/** "முதல்", "2-வது": a place in an order. */
export const nthTa = (n: number): string => (n === 1 ? 'முதல்' : `${n}-வது`);

/** A word of the case in Tamil from its word list, else as written. */
export const wordTa = (cf: Pick<CaseFile, 'tamilWords'>, s: string): string => cf.tamilWords?.[s] ?? s;

/** A copy of the case whose people carry their Tamil names, where the word list gives them. */
export function withTamilNames<T extends Pick<CaseFile, 'tamilWords' | 'cast'>>(cf: T): T {
  if (!cf.tamilWords) return cf;
  return { ...cf, cast: cf.cast.map((c) => (cf.tamilWords![c.name] ? { ...c, name: cf.tamilWords![c.name] } : c)) };
}

/** A copy of the town whose places, doors and things carry their Tamil names, where the case's word list gives them. */
export function withTamilTown<T extends { name: string; buildings: { name: string }[]; doors: { label: string }[]; objects?: { name: string }[] }>(town: T, cf: Pick<CaseFile, 'tamilWords'>): T {
  const w = (s: string) => wordTa(cf, s);
  return {
    ...town,
    name: w(town.name),
    buildings: town.buildings.map((b) => ({ ...b, name: w(b.name) })),
    doors: town.doors.map((d) => ({ ...d, label: w(d.label) })),
    ...(town.objects ? { objects: town.objects.map((o) => ({ ...o, name: w(o.name) })) } : {}),
  };
}

/** The rank letter of a lead id, in Tamil: the first letter of the rank's Tamil name. */
const RANK_CODE_TA: Record<string, string> = { J: 'இ', L: 'து', I: 'ஆ', C: 'த' };
/** Step letters a, b, c… as the Tamil vowels in their order. */
const STEP_CODE_TA = ['அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ'];

/**
 * A lead's code as the player reads it: J1 in English; in Tamil the rank's first letter (இளம் → இ, துப்பறிவாளர் → து,
 * ஆய்வாளர் → ஆ, தலைமை → த), ப for a side lead (பக்கத் தடயம்), and the step as a Tamil vowel: J1 → இ1, JS2 → இப2,
 * L3b → து3-ஆ. An id of another shape is shown as it is.
 */
export function leadCode(id: string, tamil: boolean): string {
  if (!tamil) return id;
  const m = id.match(/^([JLIC])(S?)(\d+)([a-f]?)$/);
  if (!m) return id;
  const [, rank, side, n, step] = m;
  return `${RANK_CODE_TA[rank]}${side ? 'ப' : ''}${n}${step ? `-${STEP_CODE_TA[step.charCodeAt(0) - 97]}` : ''}`;
}

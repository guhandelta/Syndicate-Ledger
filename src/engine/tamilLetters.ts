/**
 * The Tamil letters as a chart: 12 உயிர் (vowels) across, 18 மெய் (consonants) down, and the 12 × 18 = 216
 * உயிர்மெய் letters where they meet. Two edges finish the chart so every letter of a written word has a place:
 * row 0 holds the vowels standing alone (அ, ஆ …) and column 0 holds the consonants with the dot (க், ங் …).
 *
 * A letter's place is (row, column): க is (1, 1), கா is (1, 2), ம் is (10, 0), அ is (0, 1).
 */

export const UYIR = ['அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ', 'எ', 'ஏ', 'ஐ', 'ஒ', 'ஓ', 'ஔ'];
export const MEI = ['க', 'ங', 'ச', 'ஞ', 'ட', 'ண', 'த', 'ந', 'ப', 'ம', 'ய', 'ர', 'ல', 'வ', 'ழ', 'ள', 'ற', 'ன'];
/** The vowel signs a consonant takes for each vowel, in UYIR order (அ takes none). */
export const SIGNS = ['', 'ா', 'ி', 'ீ', 'ு', 'ூ', 'ெ', 'ே', 'ை', 'ொ', 'ோ', 'ௌ'];
export const PULLI = '்';
/** The chart's rows, 0 to 18 (row 0 is the vowels alone). */
export const ROWS = MEI.length + 1;

/** The sound of each vowel and consonant in Latin letters, for the English key on the chart. */
export const UYIR_EN = ['a', 'aa', 'i', 'ii', 'u', 'uu', 'e', 'ee', 'ai', 'o', 'oo', 'au'];
export const MEI_EN = ['k', 'ng', 'ch', 'nj', 't', 'n', 'th', 'n', 'p', 'm', 'y', 'r', 'l', 'v', 'zh', 'l', 'r', 'n'];

/** The letter at a place on the chart, or '' where there is none (row 0, column 0). */
export function letterAt(row: number, col: number): string {
  if (row < 0 || row > MEI.length || col < 0 || col > UYIR.length) return '';
  if (row === 0) return col === 0 ? '' : UYIR[col - 1];
  return MEI[row - 1] + (col === 0 ? PULLI : SIGNS[col - 1]);
}

/** The letters of a Tamil word, in order, or null when it holds anything the chart does not (a grantha letter, ஃ, a space). */
export function tamilLetters(word: string): string[] | null {
  const chars = [...word.normalize('NFC')];
  const out: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (UYIR.includes(ch)) {
      out.push(ch);
      continue;
    }
    if (!MEI.includes(ch)) return null;
    const next = chars[i + 1];
    if (next === PULLI || SIGNS.includes(next)) {
      out.push(ch + next);
      i++;
    } else out.push(ch);
  }
  return out.length ? out : null;
}

/** A letter's place on the chart as [row, column]. Throws for anything that is not one letter of the chart. */
export function letterPlace(letter: string): [number, number] {
  const l = letter.normalize('NFC');
  const v = UYIR.indexOf(l);
  if (v >= 0) return [0, v + 1];
  const row = MEI.indexOf(l[0]) + 1;
  const rest = l.slice(1);
  const col = rest === PULLI ? 0 : SIGNS.indexOf(rest) + 1;
  if (row === 0 || col < 0 || letterAt(row, col) !== l) throw new Error(`"${letter}" is not a letter of the chart`);
  return [row, col];
}

/** The Tamil letters the keyboard has that the chart does not (grantha letters and ஃ): never part of an answer. */
export const EXTRA_KEYS = ['ஜ', 'ஷ', 'ஸ', 'ஹ', 'க்ஷ', 'ஸ்ரீ', 'ஃ'];

/**
 * The on-screen Tamil keyboard, laid out like the common phone keyboards: vowels on the left of the first four rows,
 * consonants on the right, grantha letters at the bottom. Once a consonant has been typed, the vowel keys turn into
 * the vowel signs (and the dot) that join it, so the next key makes an உயிர்மெய் letter; after that, or after
 * another consonant, the vowels come back. Each row is a list of [what the key shows, what it types].
 */
export function keyboardRows(afterConsonant: boolean): [string, string][][] {
  const v = (i: number): [string, string] => (afterConsonant ? [`◌${SIGNS[i]}`, SIGNS[i]] : [UYIR[i], UYIR[i]]);
  const first: [string, string][] = afterConsonant ? [[`◌${PULLI}`, PULLI], v(1), v(2)] : [v(0), v(1), v(2)];
  const k = (l: string): [string, string] => [l, l];
  return [
    [...first, ...MEI.slice(0, 4).map(k)],
    [v(3), v(4), v(5), v(6), ...MEI.slice(4, 8).map(k)],
    [v(7), v(8), v(9), v(10), ...MEI.slice(8, 12).map(k)],
    [v(11), ...MEI.slice(12).map(k)],
    EXTRA_KEYS.map(k),
  ];
}

/** Does what has been typed end in a consonant still waiting for its vowel sign? */
const BASES = [...MEI, 'ஜ', 'ஷ', 'ஸ', 'ஹ'];
export const endsInConsonant = (typed: string) => BASES.includes([...typed].pop() ?? '');

/** What is left after the backspace key: the last mark goes, so a vowel sign comes off and leaves its consonant. */
export const backspace = (typed: string) => [...typed.normalize('NFC')].slice(0, -1).join('');

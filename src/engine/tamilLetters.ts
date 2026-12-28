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

/**
 * The tiles a word is spelled from: each of its letters once, plus `extra` decoys that look or sound close
 * (the same consonant with another vowel, or the same vowel on a neighbouring consonant), shuffled by the seed.
 */
export function letterTiles(word: string, seed: number, extra: number): string[] {
  const own = [...new Set(tamilLetters(word)!)];
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
  const decoys: string[] = [];
  for (let tries = 0; decoys.length < extra && tries < extra * 40; tries++) {
    const [r, c] = letterPlace(own[Math.floor(next() * own.length)]);
    const near = next() < 0.5 ? letterAt(r, (c + 1 + Math.floor(next() * 3)) % (UYIR.length + 1)) : letterAt(r === 0 ? 0 : ((r + Math.floor(next() * 3)) % MEI.length) + 1, c);
    if (near && !own.includes(near) && !decoys.includes(near)) decoys.push(near);
  }
  const tiles = [...own, ...decoys];
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

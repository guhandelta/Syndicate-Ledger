import { afterEach, describe, expect, it } from 'vitest';
import { generateDecode, type DecodePuzzle, type DecodeVariant } from '../src/engine/decode';
import { decodeWords } from '../src/game/decodeWords';
import { lineTa } from '../src/game/decodeLinesTa';
import { setLang } from '../src/game/lang';

/** The decode kinds whose lines the engine writes in English and Tamil mode rewords line by line. */
const WORDED: DecodeVariant[] = ['dial', 'check', 'smudge', 'receipt', 'zone', 'cooling', 'triangulate', 'pin', 'twin', 'framing', 'anchor', 'opposite', 'offset', 'dilemma', 'mirror', 'benford'];

function puzzles(variant: DecodeVariant): DecodePuzzle[] {
  const out: DecodePuzzle[] = [];
  for (let level = 1; level <= 4; level++)
    for (let seed = 1; seed <= 25; seed++)
      for (const carry of [undefined, [3, 7], [2, 5], [12, 4], [1, 1]]) {
        try {
          out.push(generateDecode({ variant, level, seed, carry }));
        } catch {
          // a carry that does not fit this kind's slots
        }
      }
  return out;
}

const NUMS = /\d+|‹\d›/g;

afterEach(() => setLang('en'));

describe('Tamil exhibit lines', () => {
  it.each(WORDED)('every %s exhibit line reads in Tamil, keeping its numbers and carried pointers', (variant) => {
    setLang('ta');
    const all = puzzles(variant);
    expect(all.length).toBeGreaterThan(20);
    for (const p of all) {
      const ta = decodeWords(p).exhibits.flatMap((e) => e.lines);
      const en = p.exhibits.flatMap((e) => e.lines);
      expect(ta.length).toBe(en.length);
      ta.forEach((line, i) => {
        // x and y name the street grid's two ways, as the Tamil question does
        expect(line.replace(/\b[xy]\b/g, ''), en[i]).not.toMatch(/[A-Za-z]/);
        // every number and pointer of the English line is still there
        const have: string[] = line.match(NUMS) ?? [];
        for (const n of en[i].match(NUMS) ?? []) {
          const at = have.indexOf(n);
          expect(at, `${en[i]} -> ${line}`).toBeGreaterThanOrEqual(0);
          have.splice(at, 1);
        }
      });
    }
  });

  it('the book keeps its words, which are the answer, and marks page and line in Tamil', () => {
    expect(lineTa('p2 l3: KETTLE CARGO ROPE')).toBe('ப2 வ3: KETTLE CARGO ROPE');
  });

  it('a line with no Tamil wording yet stays as the engine wrote it', () => {
    expect(lineTa('Weighing 1: bars 1 2 against bars 3 4: balanced')).toBe('Weighing 1: bars 1 2 against bars 3 4: balanced');
  });

  it('in English the lines are the engine’s own', () => {
    setLang('en');
    const p = generateDecode({ variant: 'dial', level: 1, seed: 1 });
    expect(decodeWords(p).exhibits).toEqual(p.exhibits);
  });
});

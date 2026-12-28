import { afterEach, describe, expect, it } from 'vitest';
import { generateDecode, verifyDecode } from '../src/engine/decode';
import { PLAYERS } from '../src/engine/kallan';
import { endings, solveThambalam, thambalamExhibitsTa, thambalamLines, trail, type ThambalamData } from '../src/engine/thambalam';
import { refNumber } from '../src/engine/via';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';

/** Five heaps, start at 3; it went right then left then right: 3 → 4 → 3 → 4. */
const hand: ThambalamData = {
  variant: 'thambalam',
  heaps: 5,
  start: 3,
  rounds: 3,
  stay: false,
  liar: false,
  players: PLAYERS.slice(0, 3),
  lines: [
    { kind: 'went', round: 1, move: 1 },
    { kind: 'under', round: 2, heap: 3 },
    { kind: 'notUnder', round: 3, heap: 2 },
  ],
};

describe('கிச்சுக் கிச்சுத் தாம்பாளம், the sand heaps', () => {
  afterEach(() => setLang('en'));

  it('every puzzle verifies at every level and ends under many different heaps', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 30; seed++) {
        const p = generateDecode({ variant: 'thambalam', level, seed });
        if (p.data.variant !== 'thambalam') throw new Error('thambalam');
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        expect(p.data.liar).toBe(level >= 2);
        expect(p.data.stay).toBe(level >= 2);
        // nobody says where it ended up
        const { rounds } = p.data;
        expect(p.data.lines.some((c) => c.kind === 'under' && c.round === rounds)).toBe(false);
        answers.add(p.answer);
      }
      expect(answers.size).toBeGreaterThan(3);
    }
  });

  it('follows the token from the hand-made rounds, and refuses what does not settle one heap', () => {
    expect(trail(3, 5, [1, -1, 1])).toEqual([3, 4, 3, 4]);
    expect(trail(5, 5, [1])).toBeNull();
    expect(trail(1, 5, [-1])).toBeNull();
    expect(solveThambalam(hand)).toBe('4');
    expect(solveThambalam({ ...hand, start: 0 })).toBe('');
    expect(solveThambalam({ ...hand, start: 6 })).toBe('');
    expect(solveThambalam({ ...hand, players: PLAYERS.slice(0, 2) })).toBe('');
    // the last round left open: heap 2 or 4
    expect([...endings({ ...hand, lines: hand.lines.slice(0, 2), players: PLAYERS.slice(0, 2) })].sort()).toEqual([2, 4]);
    // with a liar among three true lines, nothing fits
    expect(solveThambalam({ ...hand, liar: true })).toBe('');
    // the hider may leave it where it is
    const stayed: ThambalamData = { ...hand, stay: true, lines: [{ kind: 'went', round: 1, move: 0 }, { kind: 'went', round: 2, move: 1 }, { kind: 'went', round: 3, move: 0 }] };
    expect(solveThambalam(stayed)).toBe('4');
  });

  it('is worded in English and in Tamil from the same data', () => {
    const all: ThambalamData = {
      ...hand,
      stay: true,
      liar: true,
      players: PLAYERS.slice(0, 5),
      lines: [
        { kind: 'went', round: 1, move: 1 },
        { kind: 'went', round: 2, move: -1 },
        { kind: 'went', round: 3, move: 0 },
        { kind: 'notUnder', round: 1, heap: 2 },
        { kind: 'parity', round: 2, even: false },
      ],
    };
    const en = thambalamLines(all).join('\n');
    expect(en).toContain('5 heaps of sand stand in a row, numbered 1 to 5 from the left.');
    expect(en).toContain('or left it where it was');
    expect(en).toContain('Muthu: "In round 1 it went to the right."');
    expect(en).toContain('Valli: "In round 2 it went to the left."');
    expect(en).toContain('Kannan: "In round 3 it stayed where it was."');
    expect(en).toContain('Pandi: "After round 1 it was not under heap 2."');
    expect(en).toContain('Mani: "After round 2 it was under an odd-numbered heap."');
    expect(thambalamLines(hand).join('\n')).toContain('After round 2 it was under heap 3.');
    expect(thambalamLines({ ...hand, lines: [hand.lines[0], hand.lines[1], { kind: 'parity', round: 3, even: true }] }).join('\n')).toContain('an even-numbered heap');
    expect(thambalamLines(hand).join('\n')).not.toContain('left it where it was');
    const ta = thambalamExhibitsTa(all);
    const text = ta.exhibits.flatMap((e) => e.lines).join('\n');
    expect(text).toContain('முத்து: “சுற்று 1-இல் அது வலப்பக்கம் போனது.”');
    expect(text).toContain('வள்ளி: “சுற்று 2-இல் அது இடப்பக்கம் போனது.”');
    expect(text).toContain('கண்ணன்: “சுற்று 3-இல் அது இருந்த இடத்திலேயே இருந்தது.”');
    expect(text).toContain('குவியல் 2-இன் அடியில் இல்லை');
    expect(text).toContain('ஒற்றைப்படை');
    expect(text).toContain('ஒருவர் பொய் சொல்கிறார்');
    expect(text).toContain('அல்லது இருந்த இடத்திலேயே விட்டார்');
    expect(text).not.toMatch(/[A-Za-z]/);
    const plain = thambalamExhibitsTa(hand).exhibits.flatMap((e) => e.lines).join('\n');
    expect(plain).toContain('குவியல் 3-இன் அடியில் இருந்தது');
    expect(thambalamExhibitsTa({ ...hand, lines: [hand.lines[0], hand.lines[1], { kind: 'parity', round: 3, even: true }] }).exhibits[1].lines[2]).toContain('இரட்டைப்படை');
    expect(plain).toContain('அனைவரும் உண்மை சொல்கிறார்கள்');
    expect(plain).not.toContain('விட்டார்');
  });

  it('reads in Tamil in the game, and a later puzzle can quote the heap number', () => {
    const p = generateDecode({ variant: 'thambalam', level: 2, seed: 7 });
    setLang('ta');
    expect(decodeWords(p)).toEqual(thambalamExhibitsTa(p.data as ThambalamData));
    expect(decodeWords(p).question).toContain('குவியலின் எண்ணை');
    setLang('en');
    expect(decodeWords(p).exhibits).toBe(p.exhibits);
    expect(refNumber(p, { kind: 'digit', p: 0 })).toBe(Number(p.answer));
  });
});

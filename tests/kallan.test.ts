import { afterEach, describe, expect, it } from 'vitest';
import { generateDecode, isDecodeCorrect, verifyDecode } from '../src/engine/decode';
import { kallanDeals, kallanExhibitsTa, kallanLines, PLAYERS, SLIPS, solveKallan, type KallanData } from '../src/engine/kallan';
import { letterPlace, tamilLetters } from '../src/engine/tamilLetters';
import { lettersOf, refNumber, tamilAnswer } from '../src/engine/via';
import { decodeWords } from '../src/game/decodeWords';
import { setLang } from '../src/game/lang';

const [muthu, valli, kannan, pandi] = PLAYERS;

/** Muthu holds the Thief slip; Valli the King, Kannan the Minister, Pandi the Police. */
const hand: KallanData = {
  variant: 'kallan',
  players: [muthu, valli, kannan, pandi],
  slips: ['raja', 'manthiri', 'police', 'kallan'],
  lines: [
    { kind: 'holds', who: 0, slip: 'raja' }, // Muthu lies
    { kind: 'holds', who: 1, slip: 'raja' },
    { kind: 'more', who: 2, than: 3 },
    { kind: 'holds', who: 1, slip: 'raja' },
  ],
  facts: [{ kind: 'guess', who: 2 }],
};

describe('கள்ளன் போலீஸ், the slip game', () => {
  afterEach(() => setLang('en'));

  it('every puzzle verifies at every level, has many answers, and needs every fact it states', () => {
    for (let level = 1; level <= 4; level++) {
      const answers = new Set<string>();
      for (let seed = 1; seed <= 30; seed++) {
        const p = generateDecode({ variant: 'kallan', level, seed });
        if (p.data.variant !== 'kallan') throw new Error('kallan');
        expect(verifyDecode(p), `${level} ${seed}`).toBe(true);
        expect(p.data.players).toHaveLength(level >= 3 ? 5 : 4);
        expect(p.data.facts.map((f) => f.kind)).toEqual([...(level >= 2 ? ['guess'] : []), ...(level >= 4 ? ['sum'] : [])]);
        for (let i = 0; i < p.data.facts.length; i++) expect(solveKallan({ ...p.data, facts: p.data.facts.filter((_, j) => j !== i) })).toBe('');
        // nobody names the கள்ளன் outright
        expect(p.data.lines.some((c) => c.kind === 'holds' && c.slip === 'kallan')).toBe(false);
        expect(p.size).toBe(tamilLetters(p.answer)!.length);
        answers.add(p.answer);
      }
      expect(answers.size).toBeGreaterThan(6);
    }
  });

  it('takes the Tamil name or its Latin spelling as the answer', () => {
    const p = generateDecode({ variant: 'kallan', level: 2, seed: 5 });
    const player = PLAYERS.find((x) => x.ta === p.answer)!;
    expect(p.also).toEqual([player.en]);
    expect(isDecodeCorrect(p, player.ta)).toBe(true);
    expect(isDecodeCorrect(p, player.en.toLowerCase())).toBe(true);
    expect(isDecodeCorrect(p, PLAYERS.find((x) => x.ta !== p.answer)!.en)).toBe(false);
    // other puzzles take only their answer
    const plain = generateDecode({ variant: 'dial', level: 1, seed: 1 });
    expect(plain.also).toBeUndefined();
    expect(isDecodeCorrect(plain, plain.answer)).toBe(true);
  });

  it('finds the கள்ளன் from a hand-made deal, and refuses a puzzle that does not settle it', () => {
    expect(solveKallan(hand)).toBe(muthu.ta);
    expect(kallanDeals(hand).every((deal) => deal[0] === 'kallan')).toBe(true);
    expect(solveKallan({ ...hand, lines: hand.lines.slice(0, 3) })).toBe('');
    expect(solveKallan({ ...hand, slips: ['raja', 'manthiri', 'police', 'rani'] })).toBe('');
    expect(solveKallan({ ...hand, players: hand.players.slice(0, 3) })).toBe('');
    // with no lines but the guess, the கள்ளன் could be anyone but Kannan
    expect(solveKallan({ ...hand, lines: hand.lines.map(() => ({ kind: 'not', who: 0, slip: 'rani' })) })).toBe('');
    // a sum fact: Valli's King and Kannan's Minister make 1800
    expect(solveKallan({ ...hand, facts: [...hand.facts, { kind: 'sum', a: 1, b: 2, total: 1800 }] })).toBe(muthu.ta);
    expect(solveKallan({ ...hand, facts: [{ kind: 'sum', a: 1, b: 2, total: 1 }] })).toBe('');
  });

  it('words every kind of line in English, with the Tamil slip names in the list', () => {
    const lines = kallanLines({
      ...hand,
      lines: [
        { kind: 'holds', who: 0, slip: 'raja' },
        { kind: 'not', who: 1, slip: 'police' },
        { kind: 'more', who: 2, than: 1 },
        { kind: 'not', who: 3, slip: 'raja' },
      ],
      facts: [{ kind: 'guess', who: 2 }, { kind: 'sum', a: 0, b: 1, total: 1500 }],
    }).join('\n');
    expect(lines).toContain('King (ராஜா) 1000, Minister (மந்திரி) 800, Police (போலீஸ்) 500, Thief (கள்ளன்) 0');
    expect(lines).toContain('Muthu: "I hold the King slip."');
    expect(lines).toContain('Valli: "I do not hold the Police slip."');
    expect(lines).toContain('Kannan: "My slip is worth more than Valli\'s."');
    expect(lines).toContain('Pandi: "I do not hold the King slip."');
    expect(lines).toContain('The Police named Kannan as the Thief, and was wrong.');
    expect(lines).toContain('Muthu and Valli scored 1500 points between them');
    const others = kallanLines({
      ...hand,
      lines: [{ kind: 'holds', who: 1, slip: 'raja' }, { kind: 'not', who: 0, slip: 'raja' }, { kind: 'more', who: 0, than: 2 }, { kind: 'more', who: 0, than: 1 }],
    }).join('\n');
    expect(others).toContain('Muthu: "Valli holds the King slip."');
    expect(others).toContain('Valli: "Muthu does not hold the King slip."');
    expect(others).toContain('Kannan: "Muthu\'s slip is worth more than mine."');
    expect(others).toContain('Pandi: "Muthu\'s slip is worth more than Valli\'s."');
  });

  it('is worded in Tamil from the same data, and asks for the name on the Tamil keyboard', () => {
    const all: KallanData = {
      ...hand,
      lines: [{ kind: 'holds', who: 0, slip: 'raja' }, { kind: 'holds', who: 0, slip: 'raja' }, { kind: 'not', who: 2, slip: 'raja' }, { kind: 'not', who: 0, slip: 'raja' }],
      facts: [{ kind: 'guess', who: 2 }, { kind: 'sum', a: 0, b: 1, total: 1500 }],
    };
    const ta = kallanExhibitsTa(all);
    const text = ta.exhibits.flatMap((e) => e.lines).join('\n');
    expect(text).toContain('ராஜா 1000, மந்திரி 800, போலீஸ் 500, கள்ளன் 0');
    expect(text).toContain('முத்து: “நான் ராஜா சீட்டு வைத்திருக்கிறேன்.”');
    expect(text).toContain('வள்ளி: “முத்து ராஜா சீட்டு வைத்திருக்கிறார்.”');
    expect(text).toContain('கண்ணன்: “நான் ராஜா சீட்டு வைத்திருக்கவில்லை.”');
    expect(text).toContain('பாண்டி: “முத்து ராஜா சீட்டு வைத்திருக்கவில்லை.”');
    expect(text).toContain('போலீஸ் கண்ணன்-ஐ கள்ளன் என்று சொன்னார்; அது தவறு.');
    expect(text).toContain('முத்து, வள்ளி இருவருக்கும் சேர்த்து 1500 புள்ளிகள்');
    expect(text).not.toMatch(/[A-Za-z]/);
    const more = kallanExhibitsTa({ ...hand, lines: [{ kind: 'more', who: 0, than: 1 }, { kind: 'more', who: 0, than: 1 }, { kind: 'more', who: 0, than: 2 }, { kind: 'more', who: 3, than: 0 }] });
    const moreText = more.exhibits[1].lines.join('\n');
    expect(moreText).toContain('முத்து: “என் சீட்டு வள்ளி-இன் சீட்டைவிட மதிப்பு அதிகம்.”');
    expect(moreText).toContain('வள்ளி: “முத்து-இன் சீட்டு என்னுடையதைவிட மதிப்பு அதிகம்.”');
    expect(moreText).toContain('கண்ணன்: “முத்து-இன் சீட்டு என்னுடையதைவிட மதிப்பு அதிகம்.”');
    expect(moreText).toContain('பாண்டி: “என் சீட்டு முத்து-இன் சீட்டைவிட மதிப்பு அதிகம்.”');
    expect(ta.question).toContain('தமிழ் விசைப்பலகை');
    const p = generateDecode({ variant: 'kallan', level: 3, seed: 2 });
    setLang('ta');
    expect(decodeWords(p)).toEqual(kallanExhibitsTa(p.data as KallanData));
    setLang('en');
    expect(decodeWords(p).exhibits).toBe(p.exhibits);
    expect(Object.keys(SLIPS)).toHaveLength(5);
  });

  it('a later puzzle quotes the name by the chart row of one of its letters', () => {
    const p = generateDecode({ variant: 'kallan', level: 1, seed: 4 });
    expect(tamilAnswer('kallan')).toBe(true);
    expect(lettersOf(p)).toEqual(tamilLetters(p.answer));
    expect(refNumber(p, { kind: 'letter', p: 0 })).toBe(letterPlace(tamilLetters(p.answer)![0])[0]);
  });
});

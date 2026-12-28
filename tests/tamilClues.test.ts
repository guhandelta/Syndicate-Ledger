import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AnyAnswered, Via } from '../src/engine/via';
import type { CaseFile, Lead, PuzzleBook } from '../src/game/caseTypes';
import { PRESETS } from '../src/game/caseTypes';
import { setLang } from '../src/game/lang';
import { wordExhibits, wordStatement, type Answers } from '../src/game/links';
import { caseForRank } from '../src/game/rankStory';
import { atTa, caseOf, dayPart, nthTa, timeTa, withTamilNames, wordTa } from '../src/game/tamil';
import {
  cipherPlaces,
  describeCipherClaim,
  describeClaim,
  describeNetClaim,
  describeStakeClaim,
  describeTimeClaim,
  gridLabels,
  networkPeople,
  shortName,
  stakeoutLabels,
  timelineLabels,
} from '../src/game/text';

const cf: CaseFile = JSON.parse(readFileSync('cases/case-01-harbor-ledger.json', 'utf8'));
const book: PuzzleBook = JSON.parse(readFileSync('cases/case-01-harbor-ledger/puzzles.json', 'utf8'));
const legacy: PuzzleBook = JSON.parse(readFileSync('tests/fixtures/base-inspector-puzzles.json', 'utf8'));
/** Latin letters outside quoted titles and moments, which the writing pass will bring into Tamil. */
const latin = (s: string) => s.replace(/“[^”]*”/g, '').replace(/\(A = 1\)/g, '').replace(/CS-9/g, '').match(/[A-Za-z]+/g);

describe('Tamil case endings', () => {
  it('joins each ending the way Tamil joins it', () => {
    expect(['acc', 'dat', 'loc', 'gen', 'soc', 'from', 'and'].map((c) => caseOf('கேன்', c as never))).toEqual(['கேனை', 'கேனுக்கு', 'கேனில்', 'கேனின்', 'கேனுடன்', 'கேனிடம்', 'கேனும்']);
    // a short closed syllable doubles its consonant
    expect(caseOf('டிப்', 'acc')).toBe('டிப்பை');
    expect(caseOf('எண்', 'and')).toBe('எண்ணும்');
    // -ம் becomes -த்த, except before உம்
    expect(caseOf('அலுவலகம்', 'loc')).toBe('அலுவலகத்தில்');
    expect(caseOf('இலக்கம்', 'and')).toBe('இலக்கமும்');
    // a final short u is dropped, but not in a one-syllable word
    expect(caseOf('கிடங்கு', 'loc')).toBe('கிடங்கில்');
    expect(caseOf('பு', 'acc')).toBe('புவை');
    // the glide: ய after i, ii, e, ee, ai; வ after a, aa, o, u
    expect(caseOf('தேவி', 'acc')).toBe('தேவியை');
    expect(caseOf('சந்தை', 'dat')).toBe('சந்தைக்கு');
    expect(caseOf('மீனா', 'soc')).toBe('மீனாவுடன்');
    expect(caseOf('மனோ', 'from')).toBe('மனோவிடம்');
    expect(caseOf('கல', 'acc')).toBe('கலவை');
    expect(caseOf('ஈ', 'acc')).toBe('ஈயை');
    // not in Tamil letters, or ending in a sign it cannot join: after a hyphen
    expect(caseOf('Kane', 'acc')).toBe('Kane-ஐ');
    expect(caseOf('கிடங்கு 9', 'loc')).toBe('கிடங்கு 9-இல்');
    expect(caseOf('ஃ', 'dat')).toBe('ஃ-க்கு');
  });

  it('says times, days and months as a Tamil reader does', () => {
    expect([2, 5, 9, 13, 17, 21].map(dayPart)).toEqual(['நள்ளிரவு', 'அதிகாலை', 'காலை', 'மதியம்', 'மாலை', 'இரவு']);
    expect(timeTa('8pm')).toBe('இரவு 8 மணி');
    expect(timeTa('12 AM')).toBe('நள்ளிரவு 12 மணி');
    expect(timeTa('Midnight')).toBe('நள்ளிரவு 12 மணி');
    expect(timeTa('12 PM')).toBe('மதியம் 12 மணி');
    expect(timeTa('6:30 am')).toBe('காலை 6:30');
    expect(atTa('6:30 am')).toBe('காலை 6:30-க்கு');
    expect(atTa('10 PM')).toBe('இரவு 10 மணிக்கு');
    expect(atTa('Mon')).toBe('திங்கள்கிழமை');
    expect(atTa('Jan')).toBe('ஜனவரி மாதத்தில்');
    expect(timeTa('Dusk', { Dusk: 'அந்தி' })).toBe('அந்தி');
    expect(atTa('Dusk', { Dusk: 'அந்தி' })).toBe('அந்தியில்');
    expect(timeTa('Dusk')).toBe('Dusk');
    expect([nthTa(1), nthTa(3)]).toEqual(['முதல்', '3-வது']);
  });

  it('shortens a name to the first name, without a title', () => {
    expect(['Sgt. Devaraj Kumar', 'சார்ஜென்ட் தேவராஜ் குமார்', 'கேப்டன் இளங்கோ தங்கராஜ்', 'Meena Selvi'].map(shortName)).toEqual(['Devaraj', 'தேவராஜ்', 'இளங்கோ', 'Meena']);
  });

  it("reads the case's own word list", () => {
    expect(wordTa(cf, 'Ice house')).toBe('பனிக்கூடம்');
    expect(wordTa(cf, 'Nowhere')).toBe('Nowhere');
    expect(wordTa({}, 'Ice house')).toBe('Ice house');
    const named = withTamilNames(cf);
    expect(named.cast.find((c) => c.id === 'kane')!.name).toBe('கேன் ஹாலிஸ்');
    expect(withTamilNames({ ...cf, cast: [...cf.cast, { id: 'x', name: 'Nobody' } as never] }).cast.at(-1)!.name).toBe('Nobody');
    const plain = { cast: cf.cast };
    expect(withTamilNames(plain)).toBe(plain);
    // every person and place a Case 1 clue can name has a Tamil form, written in Tamil letters
    const words = new Set<string>(cf.cast.map((c) => c.name));
    for (const l of PRESETS.flatMap((r) => caseForRank(cf, r).leads)) {
      for (const r of l.rooms ?? []) words.add(r);
      for (const d of l.districts ?? []) words.add(typeof d === 'string' ? d : d.crime);
    }
    for (const w of words) expect(cf.tamilWords?.[w], w).toMatch(/^[\u0B80-\u0BFF\s\d.]+$/);
  });
});

describe('generated clues in Tamil', () => {
  beforeEach(() => setLang('ta'));
  afterEach(() => setLang('en'));

  const lead = { ...cf.leads.find((l) => l.type === 'surveillance')! };
  const ledger = { ...cf.leads.find((l) => l.type === 'ledger')! };

  it('words every grid claim', () => {
    const L = gridLabels(cf, ledger, 3, 'crime');
    expect(L.people[0]).toMatch(/^[\u0B80-\u0BFF ]+$/);
    const said = [
      describeClaim({ kind: 'is', cell: [0, 0], value: 2 }, L, 'ledger'),
      describeClaim({ kind: 'isNot', cell: [0, 0], value: 2 }, L, 'ledger'),
      describeClaim({ kind: 'atLeast', cell: [0, 0], value: 2 }, L, 'ledger'),
      describeClaim({ kind: 'atMost', cell: [0, 0], value: 2 }, L, 'ledger'),
      describeClaim({ kind: 'compare', a: [0, 0], b: [0, 1], op: 'gt' }, L, 'ledger'),
      describeClaim({ kind: 'compare', a: [0, 0], b: [1, 0], op: 'lt' }, L, 'ledger'),
      describeClaim({ kind: 'compare', a: [0, 0], b: [1, 0], op: 'gt' }, L, 'ledger'),
      describeClaim({ kind: 'compare', a: [0, 0], b: [0, 1], op: 'lt' }, L, 'ledger'),
      describeClaim({ kind: 'sum', cells: [[0, 0], [1, 0]], value: 4 }, L, 'ledger'),
      describeClaim({ kind: 'sum', cells: [[0, 0], [0, 1]], value: 4 }, L, 'ledger'),
    ];
    expect(said[0]).toBe(`${L.people[0]} ${L.at(0)} 2ஆயிரம் டாலர் கைமாற்றினார்.`);
    expect(said[3]).toContain('2ஆயிரம் டாலருக்கு மேல்');
    expect(gridLabels(cf, ledger, 3, 'friendly').value(3)).toBe('3 காசு');
    const R = gridLabels(cf, lead, 3, 'crime');
    expect(R.value(1)).toBe(wordTa(cf, lead.rooms![0]));
    said.push(
      describeClaim({ kind: 'is', cell: [0, 0], value: 1 }, R, 'surveillance'),
      describeClaim({ kind: 'isNot', cell: [0, 0], value: 1 }, R, 'surveillance'),
      describeClaim({ kind: 'compare', a: [0, 0], b: [0, 1], op: 'gt' }, R, 'surveillance'),
      describeClaim({ kind: 'compare', a: [0, 0], b: [1, 0], op: 'lt' }, R, 'surveillance'),
      describeClaim({ kind: 'adjacent', a: [0, 0], b: [0, 1] }, R, 'surveillance'),
      describeClaim({ kind: 'notAdjacent', a: [0, 0], b: [0, 1] }, R, 'surveillance'),
    );
    for (const s of said) expect(latin(s), s).toBeNull();
  });

  it('words every timeline, network, code and stakeout claim', () => {
    const tl = { rows: ['8pm', '9pm', '10pm'], moments: ['a', 'b', 'c'] } as unknown as Lead;
    const T = timelineLabels(tl, 3, 'crime');
    expect(T.times[0]).toBe('இரவு 8 மணி');
    expect(T.step).toBe('மணிநேர');
    expect(timelineLabels({ ...tl, step: 'tide' } as Lead, 3, 'crime').step).toBe('tide');
    const said = [
      describeTimeClaim({ kind: 'at', m: 0, slot: 1 }, T),
      describeTimeClaim({ kind: 'notAt', m: 0, slot: 2 }, T),
      describeTimeClaim({ kind: 'before', a: 0, b: 1 }, T),
      describeTimeClaim({ kind: 'justBefore', a: 0, b: 1 }, T),
      describeTimeClaim({ kind: 'apart', a: 0, b: 1, gap: 2 }, T),
    ];
    expect(said[0]).toBe('“a” இரவு 8 மணிக்கு நடந்தது.');
    const people = networkPeople(cf, { columns: ['kane', 'meena', 'tip'] } as Lead, 3);
    for (const kind of ['linked', 'notLinked', 'common', 'noCommon'] as const) said.push(describeNetClaim({ kind, a: 0, b: 1 }, people));
    said.push(describeNetClaim({ kind: 'oneOf', a: 0, b: 1, c: 2 }, people));
    expect(said.at(-1)).toContain('மீனா செல்வியும் டிப் காலஹனும்');
    const plain = cipherPlaces(cf, {} as Lead, 4);
    expect([plain.long(1), plain.short(0), plain.thing]).toEqual(['2-வது இலக்கம்', 'முதல்', 'இலக்கம்']);
    const riddle = cipherPlaces({ ...cf, tamilWords: { ...cf.tamilWords, berth: 'படகுத்துறை' } }, { riddle: { people: ['kane', 'meena'], noun: 'berth' } } as Lead, 2);
    expect([riddle.long(0), riddle.short(1), riddle.thing]).toEqual(['கேன் ஹாலிஸின் படகுத்துறை எண்', 'மீனா செல்வி', 'படகுத்துறை எண்']);
    for (const c of [
      { kind: 'is', p: 0, d: 3 },
      { kind: 'isNot', p: 0, d: 3 },
      { kind: 'even', p: 0 },
      { kind: 'odd', p: 0 },
      { kind: 'greater', a: 0, b: 1 },
      { kind: 'sum', a: 0, b: 1, total: 9 },
      { kind: 'apart', a: 0, b: 1, gap: 2 },
    ] as const)
      said.push(describeCipherClaim(c as never, plain));
    expect(describeCipherClaim({ kind: 'greater', a: 0, b: 1 })).toBe('முதல் இலக்கம், 2-வது இலக்கத்தை விட பெரியது.');
    const st = PRESETS.flatMap((r) => caseForRank(cf, r).leads).find((l) => l.type === 'stakeout')!;
    const S = stakeoutLabels(st, 3, 'crime', cf);
    expect(S.one).toBe('காவலாளி');
    expect(stakeoutLabels({} as Lead, 2, 'crime')).toEqual({ districts: ['பகுதி A', 'பகுதி B'], one: 'காவலாளி', many: 'காவலாளிகள்' });
    expect(stakeoutLabels(st, 1, 'crime').districts[0]).toBe('மீன் கூடம்');
    for (const c of [
      { kind: 'at', z: 0, r: 0, c: 1 },
      { kind: 'notAt', z: 0, r: 0, c: 1 },
      { kind: 'row', z: 0, value: 2 },
      { kind: 'col', z: 0, value: 1 },
      { kind: 'above', a: 0, b: 1 },
      { kind: 'left', a: 0, b: 1 },
      { kind: 'gap', axis: 'row', a: 0, b: 1, gap: 1 },
      { kind: 'gap', axis: 'col', a: 0, b: 1, gap: 2 },
    ] as const)
      said.push(describeStakeClaim(c as never, S));
    expect(said.at(-1)).toBe('மீன் கூடத்தின் காவலாளிக்கும் வலை மாடத்தின் காவலாளிக்கும் இடையே 2 நெடுவரிசை இடைவெளி.');
    for (const s of said) expect(latin(s), s).toBeNull();
  });

  it("words every clue of every rank's shipped puzzles, link clues included, with no English outside quoted titles", () => {
    const words: string[] = [];
    const playBook = (story: CaseFile, b: PuzzleBook, preset: string) => {
      const answers: Answers = {};
      for (const l of story.leads) answers[l.id] = b[`${l.id}:${preset}`] as AnyAnswered | undefined;
      for (const l of story.leads) {
        const p = answers[l.id];
        if (!p) continue;
        if (p.type === 'decode') {
          // the decode exhibits themselves are rebuilt as Tamil puzzles later; here only the earlier answers they quote
          const lines = wordExhibits(story, p as never, answers, 'crime').flatMap((e) => e.lines);
          words.push(...lines.flatMap((x) => x.match(/\[[^\]]*[\u0B80-\u0BFF][^\]]*\]/g) ?? []));
          continue;
        }
        for (const s of p.statements as { claim: unknown; via?: Via }[]) words.push(wordStatement(story, l, p, s as never, answers, preset === 'junior' ? 'friendly' : 'crime'));
      }
    };
    for (const preset of PRESETS) playBook(caseForRank(cf, preset), book, preset);
    playBook(cf, legacy, 'inspector');
    expect(words.length).toBeGreaterThan(100);
    const bad = words.filter((s) => latin(s));
    expect(bad).toEqual([]);
  });

  it('words every kind of link clue, through the story where the case gives the story in Tamil', () => {
    const lead = (id: string, extra: object) => ({ id, title: `Title ${id}`, columns: ['kane', 'meena', 'tip'], rows: ['8pm', '9pm', '10pm'], ...extra }) as unknown as Lead;
    const leads = [
      lead('G', { type: 'ledger' }),
      lead('R', { type: 'surveillance', rooms: ['Ice house', 'Fish hall', 'Net loft'] }),
      lead('T', { type: 'timeline', moments: ['a', 'b', 'c'] }),
      lead('N', { type: 'network' }),
      lead('C', { type: 'cipher' }),
      lead('CR', { type: 'cipher', riddle: { people: ['kane', 'meena', 'tip'], noun: 'berth' } }),
      lead('S', { type: 'stakeout', districts: ['Fish hall', 'Net loft', 'Ice house'] }),
      lead('D', { type: 'decode' }),
      lead('D2', { type: 'decode' }),
    ];
    const story: CaseFile = { ...cf, leads, tamilWords: { ...cf.tamilWords, berth: 'படகுத்துறை' } };
    const answers = Object.fromEntries(leads.map((l) => [l.id, { type: l.type, size: 3, answer: l.id === 'D' ? '12 34' : '1234' }])) as unknown as Answers;
    const refs: Via[] = [
      { lead: 'G', ref: { kind: 'fact', value: 3, says: { crime: 'the plate', ta: 'தகட்டின் எண்' } } },
      { lead: 'G', ref: { kind: 'slot', m: 0 } } as never,
      { lead: 'T', ref: { kind: 'slot', m: 0 } },
      { lead: 'N', ref: { kind: 'degree', p: 1 } },
      { lead: 'D', ref: { kind: 'letter', p: 0 } },
      { lead: 'D', ref: { kind: 'wordLen', i: 1 } },
      { lead: 'D', ref: { kind: 'digit', p: 2 } },
      { lead: 'D2', ref: { kind: 'digit', p: 2 } },
      { lead: 'C', ref: { kind: 'digit', p: 0 } },
      { lead: 'CR', ref: { kind: 'digit', p: 1 } },
      { lead: 'S', ref: { kind: 'spot', z: 0, axis: 'row' } },
      { lead: 'S', ref: { kind: 'spot', z: 1, axis: 'col' } },
      { lead: 'G', ref: { kind: 'holder', r: 0, v: 2 } },
      { lead: 'R', ref: { kind: 'holder', r: 1, v: 2 } },
      { lead: 'G', ref: { kind: 'holder', r: 0, v: 2, from: { lead: 'C', ref: { kind: 'digit', p: 0 } } } },
      { lead: 'G', ref: { kind: 'cell', r: 0, c: 1 } },
      { lead: 'R', ref: { kind: 'cell', r: 0, c: 1 } },
      { lead: 'G', ref: { kind: 'cell', r: 0, c: 1, by: { c: 0, v: 2 } } },
      { lead: 'R', ref: { kind: 'cell', r: 0, c: 1, by: { c: 0, v: 2 } } },
    ].filter((v) => v.lead !== 'G' || v.ref.kind !== 'slot') as Via[];
    const said: string[] = [];
    const say = (id: string, claim: object, via: Via) => {
      const l = leads.find((x) => x.id === id)!;
      said.push(wordStatement(story, l, answers[id]!, { claim, via }, answers, 'crime'));
    };
    const told = { crime: 'told', ta: 'குறிப்பில்: {a} {b} {when} = {q}.' };
    for (const via of refs) say('G', { kind: 'is', cell: [0, 0], value: 2 }, via);
    // a fact with no Tamil words of its own reads in the tone's English, which the case must still write in Tamil
    expect(wordStatement(story, leads[0], answers.G!, { claim: { kind: 'is', cell: [0, 0], value: 2 }, via: { lead: 'G', ref: { kind: 'fact', value: 3, says: { crime: 'the plate', friendly: 'the toy plate' } } } }, answers, 'friendly')).toContain('the toy plate');
    expect(wordStatement(story, leads[0], answers.G!, { claim: { kind: 'is', cell: [0, 0], value: 2 }, via: { lead: 'G', ref: { kind: 'fact', value: 3, says: { crime: 'the plate', friendly: 'x' } } } }, answers, 'crime')).toContain('the plate');
    const v = refs[2];
    for (const story of [undefined, told]) {
      const w = { ...v, story } as Via;
      say('T', { kind: 'at', m: 0, slot: 2 }, w);
      say('T', { kind: 'apart', a: 0, b: 1, gap: 2 }, w);
      say('C', { kind: 'is', p: 0, d: 2 }, w);
      say('C', { kind: 'apart', a: 0, b: 1, gap: 2 }, w);
      say('S', { kind: 'gap', axis: 'row', a: 0, b: 1, gap: 2 }, w);
      say('S', { kind: 'gap', axis: 'col', a: 0, b: 1, gap: 2 }, w);
      say('S', { kind: 'row', z: 0, value: 2 }, w);
      say('S', { kind: 'col', z: 0, value: 2 }, w);
      say('N', { kind: 'linked', a: 0, b: 1 }, refs[12]);
      say('N', { kind: 'linked', a: 0, b: 1 }, { ...refs[12], story } as Via);
      say('G', { kind: 'is', cell: [0, 0], value: 2 }, w);
      say('R', { kind: 'is', cell: [0, 0], value: 2 }, w);
      say('G', { kind: 'sum', cells: [[0, 0], [0, 1]], value: 2 }, w);
    }
    say('T', { kind: 'before', a: 0, b: 1 }, v);
    say('C', { kind: 'even', p: 0 }, v);
    say('G', { kind: 'isNot', cell: [0, 0], value: 2 }, v);
    // an English story wording is not used in Tamil
    say('G', { kind: 'is', cell: [0, 0], value: 2 }, { ...v, story: { crime: 'In the margin: {q}' } });
    expect(said.at(-1)).not.toContain('margin');
    expect(said.some((s) => s.startsWith('குறிப்பில்: கேன் ஹாலிஸ்'))).toBe(true);
    expect(said[0]).toBe('கேன் ஹாலிஸின் இரவு 8 மணி தொகை தகட்டின் எண்ணுக்குச் சமம்.');
    for (const s of said) expect(latin(s.replace(/Title \w+/g, '')), s).toBeNull();
  });
});


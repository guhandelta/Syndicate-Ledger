import { describe, expect, it } from 'vitest';
import caseFile from '../cases/case-01-harbor-ledger.json';
import town from '../cases/case-01-harbor-ledger/town.json';
import { DECODE_VARIANTS, generateDecode, type DecodeVariant } from '../src/engine/decode';
import { decodeWords } from '../src/game/decodeWords';
import { EXHIBIT_TITLES_TA, questionTa } from '../src/game/decodeTitlesTa';
import { setLang } from '../src/game/lang';
import { leadCode } from '../src/game/tamil';
import { tamilOf } from '../src/game/links';
import type { CaseFile } from '../src/game/caseTypes';

const TAMIL = /[\u0B80-\u0BFF]/;

/** Every title and rank question in a case file, with where it sits. */
function titles(node: unknown, at = ''): [string, unknown][] {
  if (Array.isArray(node)) return node.flatMap((v, i) => titles(v, `${at}[${i}]`));
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([k, v]) => [...(k === 'title' || k === 'question' || k === 'heading' || k === 'intro' ? [[`${at}.${k}`, v] as [string, unknown]] : []), ...titles(v, `${at}.${k}`)]);
}

describe('Tamil names and titles', () => {
  it('every lead heading and description, and every lead, step, ending, part and handover title of the case, and every rank question, has a Tamil version', () => {
    const all = titles(caseFile);
    expect(all.length).toBeGreaterThan(90);
    const missing = all.filter(([, v]) => {
      if (typeof v === 'string' || !v || typeof v !== 'object') return true;
      const ta = (v as { ta?: unknown }).ta;
      const lines = typeof ta === 'string' ? [ta] : ta && typeof ta === 'object' ? Object.values(ta) : [];
      return !lines.length || lines.some((l) => typeof l !== 'string' || !TAMIL.test(l) || /[A-Za-z]{3,}/.test(l));
    });
    expect(missing.map(([at]) => at)).toEqual([]);
  });

  it('shows lead codes in Tamil: the rank’s first letter, ப for a side lead, the step as a Tamil vowel', () => {
    expect(['J1', 'L3', 'I2', 'C4'].map((id) => leadCode(id, true))).toEqual(['இ1', 'து3', 'ஆ2', 'த4']);
    expect(leadCode('J1a', true)).toBe('இ1-அ');
    expect(leadCode('L3b', true)).toBe('து3-ஆ');
    expect(leadCode('C2c', true)).toBe('த2-இ');
    expect(leadCode('JS2', true)).toBe('இப2');
    expect(leadCode('CS1a', true)).toBe('தப1-அ');
    expect(leadCode('L3b', false)).toBe('L3b');
    expect(leadCode('X9', true)).toBe('X9');
  });

  it('finds the Tamil of a story line by its English, in either tone', () => {
    const cf = { leads: [{ a: { crime: 'one', ta: 'ஒன்று' }, b: { crime: 'two', friendly: 'too', ta: { crime: 'இரண்டு', friendly: 'ரெண்டு' } }, c: { crime: 'three', friendly: '3', ta: { crime: 'மூன்று' } } }] } as unknown as CaseFile;
    expect(['one', 'two', 'too', 'three', '3', 'four'].map((e) => tamilOf(cf, e))).toEqual(['ஒன்று', 'இரண்டு', 'ரெண்டு', 'மூன்று', 'மூன்று', undefined]);
  });

  it('every building, door and town object a puzzle can come from has a Tamil name in the word list', () => {
    const words = caseFile.tamilWords as Record<string, string>;
    const names = [...town.buildings.map((b) => b.name), ...town.doors.map((d) => d.label), ...town.objects.map((o) => o.name)];
    expect(names.filter((n) => !words[n] || !TAMIL.test(words[n]))).toEqual([]);
  });

  it('every decode puzzle shows its exhibit headings and its question in Tamil when the game is in Tamil', () => {
    setLang('ta');
    try {
      const english: string[] = [];
      for (const variant of DECODE_VARIANTS as DecodeVariant[])
        for (let level = 1; level <= 4; level++)
          for (let seed = 1; seed <= 6; seed++) {
            let p;
            try {
              p = generateDecode({ variant, level, seed });
            } catch {
              continue; // a level a variant does not have
            }
            const w = decodeWords(p);
            for (const e of w.exhibits) if (!TAMIL.test(e.title)) english.push(`${variant}: ${e.title}`);
            if (!TAMIL.test(w.question)) english.push(`${variant}: ${w.question}`);
          }
      expect([...new Set(english)]).toEqual([]);
    } finally {
      setLang('en');
    }
  });

  it('names the places and people in a Tamil question, and leaves an unknown question as it is', () => {
    expect(questionTa('What was the real local time in Tokyo when the watch stopped? Type four digits, 24-hour (for example 0415).')).toContain('டோக்கியோ');
    expect(questionTa('What amount did Crane really write on the forged line? Type the number of dollars.')).toContain('கிரேன்');
    expect(questionTa('What was the real local time in Atlantis when the watch stopped?')).toContain('Atlantis');
    expect(questionTa('Something new?')).toBe('Something new?');
    expect(Object.values(EXHIBIT_TITLES_TA).every((v) => TAMIL.test(v))).toBe(true);
    // a heading a story moment gives (decode.scene) has no Tamil name yet: it stays as written
    setLang('ta');
    try {
      const p = generateDecode({ variant: 'dial', level: 1, seed: 1 });
      expect(decodeWords({ ...p, exhibits: [{ ...p.exhibits[0], title: 'Crane’s own dial' }] }).exhibits[0].title).toBe('Crane’s own dial');
    } finally {
      setLang('en');
    }
  });
});

describe('Tamil town', () => {
  it('names the town, its buildings, doors and things in Tamil, and leaves a name the word list lacks as written', async () => {
    const { withTamilTown } = await import('../src/game/tamil');
    const cf = caseFile as unknown as CaseFile;
    const t = withTamilTown(town as unknown as { name: string; buildings: { name: string }[]; doors: { label: string }[]; objects: { name: string }[] }, cf);
    for (const s of [t.name, ...t.buildings.map((b) => b.name), ...t.doors.map((d) => d.label), ...t.objects.map((o) => o.name)]) expect(s).toMatch(TAMIL);
    const bare = withTamilTown({ name: 'Nowhere', buildings: [], doors: [] }, cf);
    expect(bare).toEqual({ name: 'Nowhere', buildings: [], doors: [] });
  });
});

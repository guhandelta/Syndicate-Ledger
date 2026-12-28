import { describe, expect, it } from 'vitest';
import { checkTamil, DEFAULT_LANG, getLang, isLang, pickLang, setLang } from '../src/game/lang';
import { t } from '../src/game/text';
import { PRESET_RULES } from '../src/game/presets';
import { UI, ui, uiList, type UiKey } from '../src/ui/i18n';
import { clockWords, endWords, rangesWords, spanShort, spanWords, timeLabel } from '../src/game/clock';
import { langLocked } from '../src/game/rankStory';
import { roleLabel, abilityLabel, liarLine } from '../src/ui/puzzleHelpers';
import { TRUST_LABEL } from '../src/ui/components/labels';
import type { CaseFile, CastMember } from '../src/game/caseTypes';
import caseFile from '../cases/case-01-harbor-ledger.json';
import { NOTEPAD_TA } from '../src/ui/labels/notepad';

describe('language', () => {
  it('keeps a saved choice, else the language a link asks for, else Tamil', () => {
    expect(DEFAULT_LANG).toBe('ta');
    expect(pickLang('en', 'ta')).toBe('en');
    expect(pickLang('ta', 'en')).toBe('ta');
    expect(pickLang(null, 'en')).toBe('en');
    expect(pickLang(null)).toBe('ta');
    expect(pickLang('fr', 'de')).toBe('ta');
    expect(pickLang(undefined)).toBe('ta');
  });

  it('reads story text in Tamil where it is written, in English where it is not', () => {
    const both = { crime: 'The ledger is gone.', friendly: 'The coin box is gone.', ta: { crime: 'கணக்குப் புத்தகம் காணவில்லை.', friendly: 'காசுப் பெட்டி காணவில்லை.' } };
    expect(t(both, 'crime', 'ta')).toBe('கணக்குப் புத்தகம் காணவில்லை.');
    expect(t(both, 'friendly', 'ta')).toBe('காசுப் பெட்டி காணவில்லை.');
    expect(t(both, 'friendly', 'en')).toBe('The coin box is gone.');
    // one Tamil line serves both tones
    expect(t({ crime: 'Night.', friendly: 'Evening.', ta: 'இரவு.' }, 'friendly', 'ta')).toBe('இரவு.');
    // no Tamil yet: English
    expect(t({ crime: 'Night.', friendly: 'Evening.' }, 'friendly', 'ta')).toBe('Evening.');
    expect(t('Plain line.', 'crime', 'ta')).toBe('Plain line.');
  });

  it('fills screen labels and falls back to English for labels with no Tamil', () => {
    expect(ui('title.leadsSolved', { n: 2, total: 4 }, 'en')).toBe('2 of 4 leads solved');
    expect(ui('title.leadsSolved', { n: 2, total: 4 }, 'ta')).toBe('4 தடயங்களில் 2 தீர்ந்தன');
    const saved = UI.ta['title.open'];
    delete UI.ta['title.open'];
    try {
      expect(ui('title.open', {}, 'ta')).toBe('Open the case');
    } finally {
      UI.ta['title.open'] = saved;
    }
  });

  it('every Tamil label keeps the placeholders of its English one', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)(?::(?:acc|dat|loc|gen|soc|from|and))?\}/g)].map((m) => m[1]).sort();
    for (const [k, v] of Object.entries(UI.ta)) expect(holes(v!), k).toEqual(holes(UI.en[k as UiKey]!));
  });

  it('joins a Tamil case ending to a filled-in word', () => {
    expect(ui('ally.pay', { name: 'டிப் காலஹன்' }, 'ta')).toBe('டிப் காலஹனுக்குக் கொடுங்கள்');
    expect(ui('ally.pay', { name: '"Tip" Callahan' }, 'ta')).toBe('"Tip" Callahan-க்குக் கொடுங்கள்');
    expect(ui('town.talk', { name: 'மீனா' }, 'ta')).toBe('மீனாவிடம் பேசுங்கள்');
    expect(ui('town.talk', {}, 'ta')).toContain('{name:from}');
  });

  it('checks Tamil story text for shape, Tamil letters and placeholders', () => {
    const ok = checkTamil({ a: { crime: 'At {when}.', ta: '{when} மணிக்கு.' }, b: { crime: 'No Tamil yet.' } });
    expect(ok).toEqual({ problems: [], lines: 2, tamil: 1 });
    const bad = checkTamil({ a: { crime: 'At {when}.', ta: 'At {when}.' }, b: { crime: 'Hi {a}.', ta: { crime: 'வணக்கம்.' } }, c: { crime: 'x', ta: 3 } });
    expect(bad.problems).toEqual(['a.ta has no Tamil letters', 'b.ta.crime must keep the placeholders {a}', 'c.ta must be text or { crime, friendly? }']);
  });

  it('reads in the language set for the game when none is given', () => {
    // the code reads English until the game sets the player's language
    expect(getLang()).toBe('en');
    setLang('ta');
    try {
      expect(getLang()).toBe('ta');
      expect(t({ crime: 'Night.', ta: 'இரவு.' }, 'crime')).toBe('இரவு.');
      expect(ui('title.open')).toBe('வழக்கைத் திறங்கள்');
      expect(ui('title.welcome')).toBe('மீண்டும் வருக, {rank}');
      expect(PRESET_RULES.junior.label).toBe('இளம் துப்பறிவாளர்');
      expect(PRESET_RULES.chief.age).toBe('பெரியவர்கள்');
    } finally {
      setLang('en');
    }
    expect(PRESET_RULES.inspector.label).toBe('Inspector');
    expect(PRESET_RULES.inspector.age).toBe('14+');
    expect(isLang('ta') && isLang('en') && !isLang(1)).toBe(true);
  });

  it('checks both tones of a Tamil pair, inside lists too', () => {
    const r = checkTamil([
      { crime: 'Hi {a}.', friendly: 'Hey {a}.', ta: { crime: 'வணக்கம் {a}.', friendly: 'ஹாய் {a}.' } },
      { crime: 'Hi.', friendly: 'Hey {a}.', ta: { crime: 'வணக்கம்.', friendly: 'ஹாய்.' } },
      { crime: 'Hi.', ta: { crime: 'வணக்கம்.', friendly: 5 } },
      { crime: 'Hi.', ta: { friendly: 'ஹாய்.' } },
      { crime: 'Hi.', ta: null },
      { crime: 'Hi {a}.', ta: { crime: 'Hi {a}.', friendly: 'ஹாய் {a}.' } },
      'plain',
    ], 'x');
    expect(r.lines).toBe(6);
    expect(r.tamil).toBe(6);
    expect(r.problems).toEqual([
      'x[1].ta.friendly must keep the placeholders {a}',
      'x[2].ta.friendly must be text',
      'x[3].ta must be text or { crime, friendly? }',
      'x[4].ta must be text or { crime, friendly? }',
      'x[5].ta.crime has no Tamil letters',
    ]);
  });

  it('has Tamil for every screen label, so nothing on screen stays English', () => {
    // the English reading of the name is shown to English readers only
    const englishOnly: UiKey[] = ['title.nameEn'];
    const missing = (Object.keys(UI.en) as UiKey[]).filter((k) => !englishOnly.includes(k) && !UI.ta[k]);
    expect(missing).toEqual([]);
    const TAMIL = /[\u0B80-\u0BFF]/;
    const notTamil = (Object.entries(UI.ta) as [UiKey, string][]).filter(([, v]) => !TAMIL.test(v) && !/^[\s\d←↶↷⌫✕✓·+?()]*$/.test(v)).map(([k]) => k);
    expect(notTamil).toEqual([]);
  });

  it('says the clock the Tamil way: part of the day first, then the hour', () => {
    const c = { days: 3, hoursPerDay: 6, start: 18, stepHours: 4 } as unknown as CaseFile['clock'];
    expect(clockWords(22)).toBe('10 PM');
    setLang('ta');
    try {
      expect(clockWords(22)).toBe('இரவு 10 மணி');
      expect(clockWords(6.5)).toBe('காலை 6:30');
      expect([1, 5, 13, 17].map(clockWords)).toEqual(['நள்ளிரவு 1 மணி', 'அதிகாலை 5 மணி', 'மதியம் 1 மணி', 'மாலை 5 மணி']);
      expect(timeLabel(c, 1)).toBe('நாள் 1 · இரவு 10 மணி');
      expect(spanWords(c, 2)).toBe('8 மணிநேரம்');
      expect(spanShort(c, 1)).toBe('4 ம.நே.');
      expect(endWords(c, 12)).toBe('நாள் 3 அந்தி');
      expect(endWords(c, 2)).toBe('நாள் 2 நள்ளிரவு 2 மணி');
      expect(rangesWords([[18, 22], [2, 6]])).toBe('மாலை 6 மணி முதல் இரவு 10 மணி வரை, நள்ளிரவு 2 மணி முதல் காலை 6 மணி வரை');
      expect(uiList(['கேன்', 'டிப்', 'லின்'])).toBe('கேன், டிப் மற்றும் லின்');
    } finally {
      setLang('en');
    }
    expect(uiList(['Kane'])).toBe('Kane');
    expect(uiList(['Kane', 'Tip'])).toBe('Kane and Tip');
  });

  it('fixes the language once the Junior part is uncovered, until the whole case is closed', () => {
    const cf = caseFile as unknown as CaseFile;
    const at = '2026-12-28';
    const none = { caseId: cf.id, parts: {} };
    const junior = { caseId: cf.id, parts: { junior: { ending: 'x', at } } };
    const all = { caseId: cf.id, parts: Object.fromEntries((['junior', 'detective', 'inspector', 'chief'] as const).map((r) => [r, { ending: 'x', at }])) };
    expect(langLocked(cf, none)).toBe(false);
    expect(langLocked(cf, junior)).toBe(true);
    expect(langLocked(cf, all)).toBe(false);
  });

  it('names roles, abilities, trust and the liar count in Tamil', () => {
    const who = (role: CastMember['role'], ability?: CastMember['ability']) => ({ role, ability }) as CastMember;
    expect(roleLabel(who('boss'))).toBe('Suspect');
    expect(roleLabel(who('witness'))).toBe('Witness');
    setLang('ta');
    try {
      expect(roleLabel(who('mastermind'))).toBe('சந்தேக நபர்');
      expect(roleLabel(who('ally', 'forensics'))).toBe(abilityLabel(who('ally', 'forensics')));
      expect(TRUST_LABEL.caught).toBe('பொய் பிடிபட்டது');
      expect(liarLine([2], 4, false)).toBe('இந்த வாக்குமூலங்களில் சரியாக 2 பொய்.');
    } finally {
      setLang('en');
    }
  });

  it('has the whole notebook in Tamil', () => {
    const TAMIL = /[\u0B80-\u0BFF]/;
    for (const [k, v] of Object.entries(NOTEPAD_TA)) expect(TAMIL.test(JSON.stringify(v)), k).toBe(true);
    expect(NOTEPAD_TA.tips.length).toBe(5);
    expect(NOTEPAD_TA.quick.length).toBe(5);
  });
});

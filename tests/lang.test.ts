import { describe, expect, it } from 'vitest';
import { checkTamil, DEFAULT_LANG, pickLang } from '../src/game/lang';
import { t } from '../src/game/text';
import { UI, ui, type UiKey } from '../src/ui/i18n';

describe('language', () => {
  it('keeps a saved choice, else follows a Tamil browser, else the default', () => {
    expect(pickLang('en', ['ta-IN'])).toBe('en');
    expect(pickLang('ta', ['en-US'])).toBe('ta');
    expect(pickLang(null, ['ta-IN', 'en'])).toBe('ta');
    expect(pickLang(null, ['ta'])).toBe('ta');
    expect(pickLang('fr', ['en-GB', 'ta'])).toBe(DEFAULT_LANG);
    expect(pickLang(undefined)).toBe(DEFAULT_LANG);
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
    const missing = (Object.keys(UI.en) as UiKey[]).find((k) => !UI.ta[k]);
    if (missing) expect(ui(missing, {}, 'ta')).toBe(UI.en[missing]);
  });

  it('every Tamil label keeps the placeholders of its English one', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [k, v] of Object.entries(UI.ta)) expect(holes(v!), k).toEqual(holes(UI.en[k as UiKey]!));
  });

  it('checks Tamil story text for shape, Tamil letters and placeholders', () => {
    const ok = checkTamil({ a: { crime: 'At {when}.', ta: '{when} மணிக்கு.' }, b: { crime: 'No Tamil yet.' } });
    expect(ok).toEqual({ problems: [], lines: 2, tamil: 1 });
    const bad = checkTamil({ a: { crime: 'At {when}.', ta: 'At {when}.' }, b: { crime: 'Hi {a}.', ta: { crime: 'வணக்கம்.' } }, c: { crime: 'x', ta: 3 } });
    expect(bad.problems).toEqual(['a.ta has no Tamil letters', 'b.ta.crime must keep the placeholders {a}', 'c.ta must be text or { crime, friendly? }']);
  });
});

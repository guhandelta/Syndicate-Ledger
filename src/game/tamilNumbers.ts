/**
 * Tamil ways of writing numbers, for exhibits that are written the old way (a clerk's hand-kept ledger, a crate
 * stencil). The engines always solve in ordinary numbers; only what the player reads is drawn in these forms.
 *
 * - Tamil digits ௦–௯ written place by place like 0–9: "௩௬௩௯" is 3639. Swapped digits and leading digits read the
 *   same as in 0–9, so the ledger puzzles keep their rule.
 * - The old numerals, with signs for ten ௰, hundred ௱ and thousand ௲ in place of places: 250 is ௨௱௫௰ (two hundred,
 *   five ten). One of a sign is the sign alone: 100 is ௱, 1000 is ௲.
 * - The old fractions in 320ths (அரை 1/2 … முந்திரி 1/320) and நாழிகை (24 minutes, 60 to a day).
 *
 * Values follow the Tamil numerals article (https://handwiki.org/wiki/Tamil_numerals) and Tamil chronometry
 * (24-minute நாழிகை); see docs/RULEBOOK.md section 9b.
 */

/** How an exhibit writes its numbers: Tamil digits place by place, or the old numerals with ௰ ௱ ௲. */
export type NumeralForm = 'tamil' | 'old';

export const TAMIL_DIGITS = ['௦', '௧', '௨', '௩', '௪', '௫', '௬', '௭', '௮', '௯'];
export const TEN = '௰';
export const HUNDRED = '௱';
export const THOUSAND = '௲';

/** A number in Tamil digits, place by place: 3639 → ௩௬௩௯, "0481" → ௦௪௮௧. */
export const tamilDigits = (n: number | string): string => String(n).replace(/\d/g, (d) => TAMIL_DIGITS[Number(d)]);

/** Under a thousand, in the old numerals: 250 → ௨௱௫௰, 110 → ௱௰, 7 → ௭. */
function under1000(n: number): string {
  const [h, t, u] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
  const part = (k: number, sign: string) => (k === 0 ? '' : k === 1 ? sign : TAMIL_DIGITS[k] + sign);
  return part(h, HUNDRED) + part(t, TEN) + (u ? TAMIL_DIGITS[u] : '');
}

/** A whole number in the old numerals: 2100 → ௨௲௱, 1000 → ௲, 25000 → ௨௰௫௲. Zero has no old numeral: ௦. */
export function oldNumeral(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1_000_000) throw new Error(`no old numeral for ${n}`);
  if (n === 0) return TAMIL_DIGITS[0];
  const th = Math.floor(n / 1000);
  return (th ? (th === 1 ? '' : under1000(th)) + THOUSAND : '') + under1000(n % 1000);
}

/** Reads Tamil digits or old numerals back: ௨௱௫௰ → 250, ௩௬௩௯ → 3639. Null when it is not a Tamil number. */
export function readTamil(s: string): number | null {
  if (!s || !/^[௦-௯௰௱௲]+$/.test(s)) return null;
  if (!/[௰௱௲]/.test(s)) return Number([...s].map((c) => TAMIL_DIGITS.indexOf(c)).join(''));
  const small = (part: string): number => {
    let total = 0;
    let digit = 0;
    for (const c of part) {
      const d = TAMIL_DIGITS.indexOf(c);
      if (d >= 0) digit = d;
      else {
        total += (digit || 1) * (c === HUNDRED ? 100 : 10);
        digit = 0;
      }
    }
    return total + digit;
  };
  const at = s.indexOf(THOUSAND);
  return at < 0 ? small(s) : (at === 0 ? 1 : small(s.slice(0, at))) * 1000 + small(s.slice(at + 1));
}

/**
 * Every number in a line, in the form asked for. Digits inside ‹1›-style quote marks stay, so a link clue can
 * still be filled in; a run with a leading zero, or too long for the old numerals, is written place by place.
 */
export function skinNumbers(line: string, form: NumeralForm): string {
  return line.replace(/(?<!‹)\d+(?!›)/g, (run) => (form === 'old' && !/^0\d/.test(run) && run.length <= 6 ? oldNumeral(Number(run)) : tamilDigits(run)));
}

/** The key printed beside an exhibit written in Tamil numbers: which sign is which. */
export function numeralKey(form: NumeralForm): { sign: string; value: string }[] {
  const digits = TAMIL_DIGITS.map((sign, d) => ({ sign, value: String(d) })).slice(form === 'old' ? 1 : 0);
  return form === 'old' ? [...digits, { sign: TEN, value: '10' }, { sign: HUNDRED, value: '100' }, { sign: THOUSAND, value: '1000' }] : digits;
}

/** The old fractions, largest first, as 320ths. */
export const FRACTIONS: { name: string; of320: number }[] = [
  { name: 'முக்கால்', of320: 240 },
  { name: 'அரை', of320: 160 },
  { name: 'கால்', of320: 80 },
  { name: 'அரைக்கால்', of320: 40 },
  { name: 'மாகாணி', of320: 20 },
  { name: 'மா', of320: 16 },
  { name: 'அரைமா', of320: 8 },
  { name: 'காணி', of320: 4 },
  { name: 'அரைக்காணி', of320: 2 },
  { name: 'முந்திரி', of320: 1 },
];

/** An amount in 320ths, said the old way: 3 whole and 3/4 → "௩ முக்கால்", 1/2 + 1/16 → "அரை மாகாணி". */
export function fractionWords(of320: number): string {
  if (!Number.isInteger(of320) || of320 < 0) throw new Error(`not a count of 320ths: ${of320}`);
  const whole = Math.floor(of320 / 320);
  let rest = of320 % 320;
  const parts: string[] = whole ? [oldNumeral(whole)] : [];
  for (const f of FRACTIONS) if (rest >= f.of320) {
    parts.push(f.name);
    rest -= f.of320;
  }
  return parts.join(' ') || TAMIL_DIGITS[0];
}

/** Minutes in a நாழிகை, and நாழிகை in a day. */
export const NAZHIGAI_MINUTES = 24;
export const NAZHIGAI_PER_DAY = 60;

/** Clock minutes after midnight → நாழிகை counted from a sunrise (default 6 AM), and the minutes left over. */
export function toNazhigai(minutes: number, sunrise = 6 * 60): { nazhigai: number; rest: number } {
  const since = (((minutes - sunrise) % 1440) + 1440) % 1440;
  return { nazhigai: Math.floor(since / NAZHIGAI_MINUTES), rest: since % NAZHIGAI_MINUTES };
}

/** நாழிகை after sunrise → clock minutes after midnight. */
export const fromNazhigai = (nazhigai: number, sunrise = 6 * 60): number => (sunrise + nazhigai * NAZHIGAI_MINUTES) % 1440;

/**
 * The almanac family of decode puzzles: time kept the Tamil way.
 *
 *   tamilDate - a day circled on a Tamil daily sheet calendar, moved on or back by a number of days through the Tamil
 *               months (சித்திரை is month 1). The month lengths of the year are printed on the exhibit, so the puzzle
 *               needs nothing the player must already know. The answer is the new month number and day, two digits each.
 *   nazhigai  - a watchman counts time in நாழிகை from sunrise (1 நாழிகை = 24 minutes, 60 to a day). A boat was ready at
 *               one நாழிகை and waited some more before it sailed. The answer is the clock time it sailed, 24-hour, as
 *               four digits.
 *
 * Why each has exactly one answer: the answer is plain arithmetic on the data, recomputed by `solveAlmanac`.
 * The exhibits are worded in English here (the engine's checks read them) and in Tamil by `almanacExhibitsTa`, from
 * the same data, when the game is in Tamil.
 */
import { carryToken, showCarried } from './carry';
import type { Rng } from './rng';

export type AlmanacVariant = 'tamilDate' | 'nazhigai';

export type AlmanacData =
  | { variant: 'tamilDate'; month: number; day: number; days: number; direction: 1 | -1 }
  | { variant: 'nazhigai'; sunrise: number; ready: number; wait: number };

/** One year's month lengths as a Tamil almanac gives them (they change a little from year to year; the exhibit prints them). */
export const TAMIL_MONTH_DAYS = [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 29, 30];
export const TAMIL_MONTHS = ['சித்திரை', 'வைகாசி', 'ஆனி', 'ஆடி', 'ஆவணி', 'புரட்டாசி', 'ஐப்பசி', 'கார்த்திகை', 'மார்கழி', 'தை', 'மாசி', 'பங்குனி'];
export const TAMIL_MONTHS_EN = ['Chithirai', 'Vaikasi', 'Aani', 'Aadi', 'Aavani', 'Purattasi', 'Aippasi', 'Karthigai', 'Margazhi', 'Thai', 'Maasi', 'Panguni'];

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Moves a Tamil date by a number of days (negative = back), wrapping round the year. */
export function moveTamilDate(month: number, day: number, days: number): [number, number] {
  let doy = day - 1;
  for (let m = 1; m < month; m++) doy += TAMIL_MONTH_DAYS[m - 1];
  doy = (((doy + days) % 365) + 365) % 365;
  let m = 1;
  while (doy >= TAMIL_MONTH_DAYS[m - 1]) doy -= TAMIL_MONTH_DAYS[m++ - 1];
  return [m, doy + 1];
}

/** Minutes after midnight that the boat sailed. */
const sailedAt = (d: Extract<AlmanacData, { variant: 'nazhigai' }>) => (6 * 60 + d.sunrise + (d.ready + d.wait) * 24) % 1440;

export function solveAlmanac(d: AlmanacData): string {
  if (d.variant === 'tamilDate') {
    const [m, day] = moveTamilDate(d.month, d.day, d.direction * d.days);
    return pad2(m) + pad2(day);
  }
  const at = sailedAt(d);
  return pad2(Math.floor(at / 60)) + pad2(at % 60);
}

/** The numbers carried in: the circled month and day, or the நாழிகை waited and the minutes sunrise came after six. */
export const almanacCarried = (d: AlmanacData): number[] => (d.variant === 'tamilDate' ? [d.month, d.day] : [d.wait, d.sunrise]);

/** The same data with carried number `i` read as `v`. */
export const almanacWithCarry = (d: AlmanacData, i: number, v: number): AlmanacData =>
  d.variant === 'tamilDate' ? { ...d, ...(i === 0 ? { month: v } : { day: v }) } : { ...d, ...(i === 0 ? { wait: v } : { sunrise: v }) };

const LENGTHS_EN = TAMIL_MONTHS_EN.map((m, i) => `${m} ${TAMIL_MONTH_DAYS[i]}`).join(', ');
const LENGTHS_TA = TAMIL_MONTHS.map((m, i) => `${m} ${TAMIL_MONTH_DAYS[i]}`).join(', ');

/** The English exhibit lines, which the engine's checks read. */
export function almanacLines(d: AlmanacData, carry?: number[]): string[] {
  const c = (i: number, v: number) => showCarried(carry, i, v);
  if (d.variant === 'tamilDate')
    return [
      `Day ${c(1, d.day)} of month ${c(0, d.month)} is circled in red${carry ? '' : ` (${TAMIL_MONTHS_EN[d.month - 1]})`}. Month 1 is Chithirai.`,
      `This year's almanac gives the months: ${LENGTHS_EN} days.`,
      `Move ${d.direction === 1 ? 'forward' : 'back'} by ${d.days} days. The PIN is the new month's number then the new day, two digits each.`,
    ];
  return [
    `Sunrise today: 6:0${c(1, d.sunrise)}. Here time is counted in nazhigai from sunrise: 1 nazhigai is 24 minutes, 60 to a day.`,
    `The boat was ready at nazhigai ${d.ready}, then waited ${c(0, d.wait)} nazhigai more before it sailed.`,
  ];
}

export function genTamilDate(level: number, rng: Rng, carry?: number[]) {
  // always draw, so the same seed gives the same puzzle whatever is carried in
  const drawnMonth = level >= 3 ? rng.pick([1, 2, 11, 12]) : rng.int(1, 12);
  const drawnDay = rng.int(1, TAMIL_MONTH_DAYS[drawnMonth - 1]);
  const days = rng.int(5, 20 + level * 30);
  const direction: 1 | -1 = level >= 2 && rng.next() < 0.5 ? -1 : 1;
  const data: AlmanacData = { variant: 'tamilDate', month: carry ? carry[0] : drawnMonth, day: carry ? carry[1] : drawnDay, days, direction };
  const lines = almanacLines(data, carry);
  return {
    data,
    exhibits: [
      { title: 'The daily sheet calendar', lines: [lines[0], lines[1]] },
      { title: 'Sticky note on the safe', lines: [lines[2]] },
    ],
    question: 'Work out the new Tamil date and type the four-digit PIN.',
  };
}

export function genNazhigai(level: number, rng: Rng, carry?: number[]) {
  const drawnWait = rng.int(1, 9);
  const drawnSunrise = rng.int(0, 9);
  // Junior's boat sails by day; from Detective up it sails at night (the case's crimes happen after dark), and from
  // Inspector up past midnight. Ready plus the longest wait stays under 60, so the count never runs into the next sunrise.
  const ready = level >= 3 ? rng.int(40, 47) : level === 2 ? rng.int(36, 44) : rng.int(10, 30);
  const data: AlmanacData = { variant: 'nazhigai', sunrise: carry ? carry[1] : drawnSunrise, ready, wait: carry ? carry[0] : drawnWait };
  const lines = almanacLines(data, carry);
  return {
    data,
    exhibits: [
      { title: "The watchman's almanac", lines: [lines[0]] },
      { title: 'His note', lines: [lines[1]] },
    ],
    question: 'At what clock time did the boat sail? Type it as four digits on the 24-hour clock (0930, 2105).',
  };
}

/** Does the exhibit say what the data says? */
export const almanacFits = (d: AlmanacData, carry: number[] | undefined, text: string): boolean => almanacLines(d, carry).every((l) => text.includes(l));

/** The exhibits and question in Tamil, from the same data; carried numbers keep their ‹1› marks for the link clues. */
export function almanacExhibitsTa(d: AlmanacData, carry?: number[]): { exhibits: { title: string; lines: string[] }[]; question: string } {
  const c = (i: number, v: number) => (carry && i < carry.length ? carryToken(i) : String(v));
  if (d.variant === 'tamilDate')
    return {
      exhibits: [
        {
          title: 'தினசரி நாள்காட்டி',
          lines: [
            `${c(0, d.month)}-வது மாதத்தின் ${c(1, d.day)}-ஆம் நாள் சிவப்பில் வட்டமிடப்பட்டுள்ளது${carry ? '' : ` (${TAMIL_MONTHS[d.month - 1]})`}. முதல் மாதம் சித்திரை.`,
            `இந்த ஆண்டுப் பஞ்சாங்கப்படி மாதங்களின் நாள்கள்: ${LENGTHS_TA}.`,
          ],
        },
        { title: 'பெட்டகத்தின் மேல் ஒட்டிய குறிப்பு', lines: [`${d.days} நாள் ${d.direction === 1 ? 'முன்னே' : 'பின்னே'} நகருங்கள். ரகசிய எண்: புதிய மாதத்தின் எண், பிறகு புதிய நாள்; ஒவ்வொன்றும் இரண்டு இலக்கம்.`] },
      ],
      question: 'புதிய தமிழ்த் தேதியைக் கண்டுபிடித்து நான்கு இலக்க ரகசிய எண்ணைத் தட்டச்சு செய்யுங்கள்.',
    };
  return {
    exhibits: [
      { title: 'காவலாளியின் பஞ்சாங்கம்', lines: [`இன்று சூரிய உதயம்: காலை 6:0${c(1, d.sunrise)}. இங்கே நேரம் சூரிய உதயத்திலிருந்து நாழிகைக் கணக்கில்: 1 நாழிகை = 24 நிமிடம்; ஒரு நாளுக்கு 60 நாழிகை.`] },
      { title: 'அவருடைய குறிப்பு', lines: [`படகு ${d.ready}-ஆம் நாழிகையில் தயாரானது; பிறகு இன்னும் ${c(0, d.wait)} நாழிகை காத்திருந்து கிளம்பியது.`] },
    ],
    question: 'படகு கடிகாரப்படி எத்தனை மணிக்குக் கிளம்பியது? 24 மணி நேரக் கணக்கில் நான்கு இலக்கங்களாக (0930, 2105) தட்டச்சு செய்யுங்கள்.',
  };
}

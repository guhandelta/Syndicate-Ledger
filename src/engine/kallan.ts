/**
 * கள்ளன் போலீஸ் (King, Minister, Police, Thief): the slip game children and dock hands play on a bench.
 *
 * Each player draws one folded slip: ராஜா (King, 1000 points), ராணி (Queen, 900, with five players), மந்திரி
 * (Minister, 800), போலீஸ் (Police, 500) and கள்ளன் (Thief, 0). Here the players then talk. The கள்ளன் lies in every
 * word; everyone else tells the truth. Each says who holds which slip, who does not, or whose slip is worth more than
 * whose. From Detective up the slip game's own move is told too: the போலீஸ் named someone as the கள்ளன் and was wrong.
 * At Chief a score sheet adds what two players' slips came to between them.
 *
 * The answer is the name of the player holding the கள்ளன் slip. Names are Tamil; the answer is the Tamil name, and
 * its Latin spelling is accepted too (`also`), so an English player can type "Muthu".
 *
 * Why it has exactly one answer: `solveKallan` tries every way of dealing the slips (at most 5! = 120) against every
 * line and fact, and returns '' unless every deal that fits puts the கள்ளன் slip in the same hands. The generator
 * keeps a puzzle only when that search gives back the player it dealt the slip to.
 *
 * The same deal-and-check search as the informants puzzle (field.ts), with slips in place of straight and crooked.
 */
import type { Rng } from './rng';

export type Slip = 'raja' | 'rani' | 'manthiri' | 'police' | 'kallan';

export const SLIPS: Record<Slip, { ta: string; en: string; points: number }> = {
  raja: { ta: 'ராஜா', en: 'King', points: 1000 },
  rani: { ta: 'ராணி', en: 'Queen', points: 900 },
  manthiri: { ta: 'மந்திரி', en: 'Minister', points: 800 },
  police: { ta: 'போலீஸ்', en: 'Police', points: 500 },
  kallan: { ta: 'கள்ளன்', en: 'Thief', points: 0 },
};

/** The players' names: Tamil, with the Latin spelling an English player types (drafts, for checking). */
export const PLAYERS: { ta: string; en: string }[] = [
  { ta: 'முத்து', en: 'Muthu' }, { ta: 'வள்ளி', en: 'Valli' }, { ta: 'கண்ணன்', en: 'Kannan' }, { ta: 'பாண்டி', en: 'Pandi' },
  { ta: 'மணி', en: 'Mani' }, { ta: 'லதா', en: 'Latha' }, { ta: 'சுந்தர்', en: 'Sundar' }, { ta: 'கயல்', en: 'Kayal' },
  { ta: 'இசக்கி', en: 'Isakki' }, { ta: 'மாரி', en: 'Mari' }, { ta: 'பூங்கொடி', en: 'Poongodi' }, { ta: 'அழகு', en: 'Azhagu' },
];

export type KallanClaim =
  | { kind: 'holds'; who: number; slip: Slip }
  | { kind: 'not'; who: number; slip: Slip }
  /** "who's slip is worth more than than's" */
  | { kind: 'more'; who: number; than: number };

export type KallanFact =
  /** The போலீஸ் named `who` as the கள்ளன் and was wrong. */
  | { kind: 'guess'; who: number }
  /** The slips of `a` and `b` came to `total` points between them. */
  | { kind: 'sum'; a: number; b: number; total: number };

export interface KallanData {
  variant: 'kallan';
  players: { ta: string; en: string }[];
  /** The slips in play, one per player. */
  slips: Slip[];
  /** lines[p] = what player p said. */
  lines: KallanClaim[];
  facts: KallanFact[];
}

const claimTrue = (c: KallanClaim, deal: Slip[]) => {
  switch (c.kind) {
    case 'holds': return deal[c.who] === c.slip;
    case 'not': return deal[c.who] !== c.slip;
    case 'more': return SLIPS[deal[c.who]].points > SLIPS[deal[c.than]].points;
  }
};

const factHolds = (f: KallanFact, deal: Slip[]) =>
  f.kind === 'guess' ? deal[f.who] !== 'kallan' && deal[f.who] !== 'police' : SLIPS[deal[f.a]].points + SLIPS[deal[f.b]].points === f.total;

/** The கள்ளன் lies in every word; everyone else tells the truth. */
const lineFits = (c: KallanClaim, p: number, deal: Slip[]) => claimTrue(c, deal) === (deal[p] !== 'kallan');

function deals(slips: Slip[]): Slip[][] {
  if (slips.length <= 1) return [slips.slice()];
  return slips.flatMap((s, i) => deals([...slips.slice(0, i), ...slips.slice(i + 1)]).map((rest) => [s, ...rest]));
}

/** Every deal of the slips that fits every line and every fact. */
export const kallanDeals = (d: KallanData): Slip[][] =>
  deals(d.slips).filter((deal) => d.lines.every((c, p) => lineFits(c, p, deal)) && d.facts.every((f) => factHolds(f, deal)));

/** Recomputes the answer from the data alone: the Tamil name of the கள்ளன், or '' when the deals do not agree. */
export function solveKallan(d: KallanData): string {
  if (d.players.length !== d.slips.length || !d.slips.includes('kallan') || d.lines.length !== d.players.length) return '';
  const thieves = new Set(kallanDeals(d).map((deal) => deal.indexOf('kallan')));
  return thieves.size === 1 ? d.players[[...thieves][0]].ta : '';
}

/** The Latin spelling of the answer, accepted too. */
export const kallanAlso = (d: KallanData, answer: string): string[] => d.players.filter((p) => p.ta === answer).map((p) => p.en);

type Words = {
  name: (p: { ta: string; en: string }) => string;
  slip: (s: Slip) => string;
  /** The slip as the list of slips writes it: English gives the Tamil name too. */
  full: (s: Slip) => string;
  claim: (c: KallanClaim, names: string[], speaker: number, slip: (s: Slip) => string) => string;
  fact: (f: KallanFact, names: string[], slip: (s: Slip) => string) => string;
  said: (name: string, words: string) => string;
};

const EN: Words = {
  name: (p) => p.en,
  slip: (s) => SLIPS[s].en,
  full: (s) => `${SLIPS[s].en} (${SLIPS[s].ta})`,
  claim: (c, names, speaker, slip) => {
    const who = (i: number) => (i === speaker ? 'I' : names[i]);
    const whose = (i: number) => (i === speaker ? 'my' : `${names[i]}'s`);
    switch (c.kind) {
      case 'holds': return `${who(c.who)} ${c.who === speaker ? 'hold' : 'holds'} the ${slip(c.slip)} slip.`;
      case 'not': return `${who(c.who)} ${c.who === speaker ? 'do' : 'does'} not hold the ${slip(c.slip)} slip.`;
      case 'more': return `${whose(c.who).replace(/^my/, 'My')} slip is worth more than ${c.than === speaker ? 'mine' : `${names[c.than]}'s`}.`;
    }
  },
  fact: (f, names, slip) =>
    f.kind === 'guess'
      ? `The ${slip('police')} named ${names[f.who]} as the ${slip('kallan')}, and was wrong.`
      : `On the score sheet, ${names[f.a]} and ${names[f.b]} scored ${f.total} points between them this round.`,
  said: (name, words) => `${name}: "${words}"`,
};

const TA: Words = {
  name: (p) => p.ta,
  slip: (s) => SLIPS[s].ta,
  full: (s) => SLIPS[s].ta,
  claim: (c, names, speaker, slip) => {
    const who = (i: number) => (i === speaker ? 'நான்' : names[i]);
    switch (c.kind) {
      case 'holds': return `${who(c.who)} ${slip(c.slip)} சீட்டு ${c.who === speaker ? 'வைத்திருக்கிறேன்' : 'வைத்திருக்கிறார்'}.`;
      case 'not': return `${who(c.who)} ${slip(c.slip)} சீட்டு வைத்திருக்கவில்லை.`;
      case 'more': return `${c.who === speaker ? 'என்' : `${names[c.who]}-இன்`} சீட்டு ${c.than === speaker ? 'என்னுடையதைவிட' : `${names[c.than]}-இன் சீட்டைவிட`} மதிப்பு அதிகம்.`;
    }
  },
  fact: (f, names, slip) =>
    f.kind === 'guess'
      ? `${slip('police')} ${names[f.who]}-ஐ ${slip('kallan')} என்று சொன்னார்; அது தவறு.`
      : `மதிப்பெண் தாளில், இந்தச் சுற்றில் ${names[f.a]}, ${names[f.b]} இருவருக்கும் சேர்த்து ${f.total} புள்ளிகள்.`,
  said: (name, words) => `${name}: “${words}”`,
};

const slipLine = (d: KallanData, w: Words) => d.slips.slice().sort((a, b) => SLIPS[b].points - SLIPS[a].points).map((s) => `${w.full(s)} ${SLIPS[s].points}`).join(', ');

function worded(d: KallanData, w: Words) {
  const names = d.players.map(w.name);
  return {
    slips: slipLine(d, w),
    lines: d.players.map((_, p) => w.said(names[p], w.claim(d.lines[p], names, p, w.slip))),
    facts: d.facts.map((f) => w.fact(f, names, w.slip)),
  };
}

/** The exhibit lines that carry the data (English, the wording the checks read). */
export function kallanLines(d: KallanData): string[] {
  const w = worded(d, EN);
  return [w.slips, ...w.lines, ...w.facts];
}

/** The same puzzle worded in Tamil, from the same data. */
export function kallanExhibitsTa(d: KallanData) {
  const w = worded(d, TA);
  return {
    exhibits: [
      { title: 'பெஞ்சில் விரித்த சீட்டுகள்', lines: [w.slips, 'ஒவ்வொருவரும் ஒரு சீட்டு எடுத்தார்கள்.'] },
      { title: 'ஒவ்வொருவரும் சொன்னது', lines: w.lines },
      { title: 'உங்களுக்குத் தெரிந்தது', lines: ['கள்ளன் சொல்வது எல்லாம் பொய்; மற்ற அனைவரும் உண்மையே சொல்கிறார்கள்.', ...w.facts] },
    ],
    question: 'கள்ளன் சீட்டு யாரிடம்? பெயரைத் தமிழ் விசைப்பலகையில் தட்டச்சு செய்யுங்கள்.',
  };
}

const LEVELS = [
  { n: 4, guess: false, sum: false },
  { n: 4, guess: true, sum: false },
  { n: 5, guess: true, sum: false },
  { n: 5, guess: true, sum: true },
];

export function genKallan(level: number, rng: Rng) {
  const L = LEVELS[level - 1];
  const slips: Slip[] = L.n === 5 ? ['raja', 'rani', 'manthiri', 'police', 'kallan'] : ['raja', 'manthiri', 'police', 'kallan'];
  for (;;) {
    const players = rng.shuffle(PLAYERS.slice()).slice(0, L.n);
    const deal = rng.shuffle(slips.slice());
    const thief = deal.indexOf('kallan');
    const claimFor = (): KallanClaim => {
      const who = rng.int(0, L.n - 1);
      const pick = rng.int(0, 2);
      if (pick === 0) return { kind: 'holds', who, slip: rng.pick(slips) };
      if (pick === 1) return { kind: 'not', who, slip: rng.pick(slips) };
      let than = rng.int(0, L.n - 2);
      if (than >= who) than++;
      return { kind: 'more', who, than };
    };
    const lines: KallanClaim[] = [];
    for (let p = 0; p < L.n; p++) {
      let c = claimFor();
      // nobody says outright who the கள்ளன் is
      while ((c.kind === 'holds' && c.slip === 'kallan') || !lineFits(c, p, deal)) c = claimFor();
      lines.push(c);
    }
    const facts: KallanFact[] = [];
    if (L.guess) {
      const wrong = deal.map((s, i) => (s === 'kallan' || s === 'police' ? -1 : i)).filter((i) => i >= 0);
      facts.push({ kind: 'guess', who: rng.pick(wrong) });
    }
    if (L.sum) {
      const a = rng.int(0, L.n - 1);
      let b = rng.int(0, L.n - 2);
      if (b >= a) b++;
      facts.push({ kind: 'sum', a: Math.min(a, b), b: Math.max(a, b), total: SLIPS[deal[a]].points + SLIPS[deal[b]].points });
    }
    const data: KallanData = { variant: 'kallan', players, slips, lines, facts };
    if (solveKallan(data) !== players[thief].ta) continue;
    // every fact is needed: without it the deals no longer agree
    if (facts.some((_, i) => solveKallan({ ...data, facts: facts.filter((__, j) => j !== i) }) !== '')) continue;
    const w = worded(data, EN);
    return {
      data,
      exhibits: [
        { title: 'The slips laid out on the bench', lines: [w.slips, 'Each of them drew one slip.'] },
        { title: 'What each of them said', lines: w.lines },
        { title: 'What you know', lines: ['The Thief (கள்ளன்) lies in every word; everyone else tells the truth.', ...w.facts] },
      ],
      question: 'Who holds the Thief (கள்ளன்) slip? Type their name.',
    };
  }
}

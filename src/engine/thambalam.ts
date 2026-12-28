/**
 * கிச்சுக் கிச்சுத் தாம்பாளம்: a token hidden in a row of sand heaps, followed by deduction instead of a guess.
 *
 * The heaps stand in a row, numbered from the left. The token starts under a heap everyone saw. Each round the hider
 * moves it to the next heap on the left or the right (from Detective up the hider may also leave it where it is).
 * Each player then says one thing they saw: which way it went in one round, a heap it was or was not under after a
 * round, or whether that heap's number was odd or even. From Detective up exactly one of them is lying.
 *
 * The answer is the number of the heap the token is under at the end, so a later puzzle can quote it.
 *
 * Why it has exactly one answer: `solveThambalam` tries every way the rounds could have gone (at most 3^6 = 729) and,
 * when someone lies, every choice of liar. It returns '' unless every way that fits ends under the same heap. The
 * generator keeps a puzzle only when that search gives back the heap it hid the token under, and nobody says where
 * the token was after the last round.
 */
import { PLAYERS } from './kallan';
import type { Rng } from './rng';

export type Move = -1 | 0 | 1;

export type HeapClaim =
  | { kind: 'went'; round: number; move: Move }
  | { kind: 'under'; round: number; heap: number }
  | { kind: 'notUnder'; round: number; heap: number }
  | { kind: 'parity'; round: number; even: boolean };

export interface ThambalamData {
  variant: 'thambalam';
  heaps: number;
  start: number;
  rounds: number;
  /** May the hider leave the token where it is? */
  stay: boolean;
  /** Is exactly one of the players lying? */
  liar: boolean;
  players: { ta: string; en: string }[];
  /** lines[p] = what player p said. */
  lines: HeapClaim[];
}

/** Where the token is after each round (index 0 = the start), or null when a move leaves the row. */
export function trail(start: number, heaps: number, moves: Move[]): number[] | null {
  const at = [start];
  for (const m of moves) {
    const next = at[at.length - 1] + m;
    if (next < 1 || next > heaps) return null;
    at.push(next);
  }
  return at;
}

const claimTrue = (c: HeapClaim, at: number[], moves: Move[]) => {
  switch (c.kind) {
    case 'went': return moves[c.round - 1] === c.move;
    case 'under': return at[c.round] === c.heap;
    case 'notUnder': return at[c.round] !== c.heap;
    case 'parity': return (at[c.round] % 2 === 0) === c.even;
  }
};

function allMoves(rounds: number, stay: boolean): Move[][] {
  const steps: Move[] = stay ? [-1, 0, 1] : [-1, 1];
  let out: Move[][] = [[]];
  for (let r = 0; r < rounds; r++) out = out.flatMap((ms) => steps.map((s) => [...ms, s]));
  return out;
}

/** Every heap the token can end under, given everything said. */
export function endings(d: ThambalamData): Set<number> {
  const ends = new Set<number>();
  for (const moves of allMoves(d.rounds, d.stay)) {
    const at = trail(d.start, d.heaps, moves);
    if (!at) continue;
    const truths = d.lines.map((c) => claimTrue(c, at, moves));
    const lies = truths.filter((t) => !t).length;
    if (lies === (d.liar ? 1 : 0)) ends.add(at[d.rounds]);
  }
  return ends;
}

/** Recomputes the answer from the data alone; '' when the heaps it could be under are not exactly one. */
export function solveThambalam(d: ThambalamData): string {
  if (d.start < 1 || d.start > d.heaps || d.lines.length !== d.players.length) return '';
  const ends = endings(d);
  return ends.size === 1 ? String([...ends][0]) : '';
}

type Words = {
  claim: (c: HeapClaim) => string;
  said: (name: string, words: string) => string;
  name: (p: { ta: string; en: string }) => string;
};

const EN: Words = {
  claim: (c) => {
    switch (c.kind) {
      case 'went': return c.move === 0 ? `In round ${c.round} it stayed where it was.` : `In round ${c.round} it went to the ${c.move < 0 ? 'left' : 'right'}.`;
      case 'under': return `After round ${c.round} it was under heap ${c.heap}.`;
      case 'notUnder': return `After round ${c.round} it was not under heap ${c.heap}.`;
      case 'parity': return `After round ${c.round} it was under an ${c.even ? 'even' : 'odd'}-numbered heap.`;
    }
  },
  said: (name, words) => `${name}: "${words}"`,
  name: (p) => p.en,
};

const TA: Words = {
  claim: (c) => {
    switch (c.kind) {
      case 'went': return c.move === 0 ? `சுற்று ${c.round}-இல் அது இருந்த இடத்திலேயே இருந்தது.` : `சுற்று ${c.round}-இல் அது ${c.move < 0 ? 'இடப்பக்கம்' : 'வலப்பக்கம்'} போனது.`;
      case 'under': return `சுற்று ${c.round}-க்குப் பிறகு அது குவியல் ${c.heap}-இன் அடியில் இருந்தது.`;
      case 'notUnder': return `சுற்று ${c.round}-க்குப் பிறகு அது குவியல் ${c.heap}-இன் அடியில் இல்லை.`;
      case 'parity': return `சுற்று ${c.round}-க்குப் பிறகு அது ${c.even ? 'இரட்டைப்படை' : 'ஒற்றைப்படை'} எண் குவியலின் அடியில் இருந்தது.`;
    }
  },
  said: (name, words) => `${name}: “${words}”`,
  name: (p) => p.ta,
};

const sayLines = (d: ThambalamData, w: Words) => d.players.map((p, i) => w.said(w.name(p), w.claim(d.lines[i])));

const setupEn = (d: ThambalamData) => [
  `${d.heaps} heaps of sand stand in a row, numbered 1 to ${d.heaps} from the left.`,
  `The token started under heap ${d.start}, and ${d.rounds} rounds were played.`,
  `Each round the hider moved it to the next heap on the left or the right${d.stay ? ', or left it where it was' : ''}.`,
];

/** The exhibit lines that carry the data (English, the wording the checks read). */
export const thambalamLines = (d: ThambalamData) => [...setupEn(d), ...sayLines(d, EN)];

/** The same puzzle worded in Tamil, from the same data. */
export function thambalamExhibitsTa(d: ThambalamData) {
  return {
    exhibits: [
      {
        title: 'மணல் குவியல்கள்',
        lines: [
          `${d.heaps} மணல் குவியல்கள் வரிசையாக உள்ளன; இடமிருந்து 1 முதல் ${d.heaps} வரை எண்ணிடப்பட்டவை.`,
          `பொருள் முதலில் குவியல் ${d.start}-இன் அடியில் இருந்தது; ${d.rounds} சுற்றுகள் ஆடப்பட்டன.`,
          `ஒவ்வொரு சுற்றிலும் ஒளிப்பவர் அதை இடப்பக்க அல்லது வலப்பக்க அடுத்த குவியலுக்கு நகர்த்தினார்${d.stay ? ', அல்லது இருந்த இடத்திலேயே விட்டார்' : ''}.`,
        ],
      },
      { title: 'ஆடியவர்கள் சொன்னது', lines: sayLines(d, TA) },
      { title: 'உங்களுக்குத் தெரிந்தது', lines: [d.liar ? 'இவர்களில் ஒருவர் பொய் சொல்கிறார்; மற்றவர்கள் உண்மை சொல்கிறார்கள்.' : 'அனைவரும் உண்மை சொல்கிறார்கள்.'] },
    ],
    question: 'இப்போது பொருள் எந்தக் குவியலின் அடியில் இருக்கிறது? குவியலின் எண்ணைத் தட்டச்சு செய்யுங்கள்.',
  };
}

const LEVELS = [
  { heaps: 5, rounds: 3, players: 3, stay: false, liar: false },
  { heaps: 6, rounds: 4, players: 4, stay: true, liar: true },
  { heaps: 7, rounds: 5, players: 5, stay: true, liar: true },
  { heaps: 8, rounds: 6, players: 6, stay: true, liar: true },
];

export function genThambalam(level: number, rng: Rng) {
  const L = LEVELS[level - 1];
  const steps: Move[] = L.stay ? [-1, 0, 1] : [-1, 1];
  for (;;) {
    const start = rng.int(1, L.heaps);
    const moves = Array.from({ length: L.rounds }, () => rng.pick(steps));
    const at = trail(start, L.heaps, moves);
    if (!at) continue;
    const players = rng.shuffle(PLAYERS.slice()).slice(0, L.players);
    const claimFor = (): HeapClaim => {
      const round = rng.int(1, L.rounds);
      const pick = rng.int(0, 3);
      if (pick === 0) return { kind: 'went', round, move: rng.pick(steps) };
      // nobody says where it ended up
      if (pick === 1) return { kind: 'under', round: rng.int(1, L.rounds - 1), heap: rng.int(1, L.heaps) };
      if (pick === 2) return { kind: 'notUnder', round, heap: rng.int(1, L.heaps) };
      return { kind: 'parity', round, even: rng.next() < 0.5 };
    };
    const liar = L.liar ? rng.int(0, L.players - 1) : -1;
    const lines = players.map((_, p) => {
      let c = claimFor();
      while (claimTrue(c, at, moves) === (p === liar)) c = claimFor();
      return c;
    });
    const data: ThambalamData = { variant: 'thambalam', heaps: L.heaps, start, rounds: L.rounds, stay: L.stay, liar: L.liar, players, lines };
    if (solveThambalam(data) !== String(at[L.rounds])) continue;
    return {
      data,
      exhibits: [
        { title: 'The sand heaps', lines: setupEn(data) },
        { title: 'What the players say', lines: sayLines(data, EN) },
        { title: 'What you know', lines: [L.liar ? 'One of them is lying; the rest tell the truth.' : 'Everyone tells the truth.'] },
      ],
      question: 'Under which heap is the token now? Type the heap number.',
    };
  }
}

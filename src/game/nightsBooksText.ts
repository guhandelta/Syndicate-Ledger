/**
 * Words for the Night's Books prototype (src/engine/nightsBooks.ts). English only while it is a prototype; it stays
 * outside Case 1 until Guha has played it.
 */
import { lineHolds, type NightLine, type NightPuzzle, type NightRecord } from '../engine/nightsBooks';

export const CLERKS = ['Selvi', 'Bharath', 'Umer', 'Thenmozhi', 'Arun', 'Sethu'];
export const ROOMS = ['Ice store', 'Net loft', 'Fish hall', 'Salt store', 'Rope room', 'Tackle shed'];
export const GOODS = ['ice', 'nets', 'fish', 'salt', 'rope', 'tackle'];
export const HOURS = ['10 PM', '11 PM', '12 AM', '1 AM', '2 AM', '3 AM'];

export const RECORD_NAMES: Record<NightRecord, string> = { door: 'Door log', till: 'Till roll', slip: 'Delivery slips' };
export const RECORD_SIDES: Record<NightRecord, string> = {
  door: 'Whose card opened which room, hour by hour.',
  till: 'What each clerk rang up over a run of hours.',
  slip: 'What left on each cart, and who loaded it.',
};

export const RANKS: { size: number; rank: string }[] = [
  { size: 4, rank: 'Junior' },
  { size: 5, rank: 'Detective' },
  { size: 6, rank: 'Inspector' },
];

const names = (xs: string[]) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** A till total as the roll shows it: a smudged digit is drawn as ▒. */
export function tillTotal(line: { total: number; smudge?: 'tens' | 'units' }): string {
  if (!line.smudge) return `$${line.total}k`;
  return line.smudge === 'tens' ? `$▒${line.total % 10}k` : `$${Math.floor(line.total / 10)}▒k`;
}

/** One line of a record, as the player reads it. */
export function describeLine(line: NightLine): string {
  if (line.rec === 'door') {
    const who = CLERKS[line.clerk];
    return line.kind === 'in' ? `${HOURS[line.hour]}: ${who}'s card opened the ${ROOMS[line.room]}.` : `${HOURS[line.hour]}: ${who}'s card was refused at the ${ROOMS[line.room]}.`;
  }
  if (line.rec === 'till') {
    const span = line.to === line.from + 1 ? `at ${HOURS[line.from]} and ${HOURS[line.to]}` : `from ${HOURS[line.from]} to ${HOURS[line.to]}`;
    return `${CLERKS[line.clerk]} rang ${tillTotal(line)} ${span}.`;
  }
  const who = names(line.clerks.map((c) => CLERKS[c]));
  if (line.kind === 'total') return `${HOURS[line.hour]} cart, loaded by ${who}: sold for $${line.total}k.`;
  return `${HOURS[line.hour]} cart, loaded by ${who}: ${names(line.rooms.map((r) => GOODS[r]))}.`;
}

/** The truth the forged line hid, told once the night is solved. */
export function truthOf(p: NightPuzzle): string {
  const line = p.lines[p.forged];
  const at = (h: number, c: number) => p.answer[h][c];
  if (lineHolds(line, p.answer, p.prices)) return 'This line is true.';
  if (line.rec === 'door') return `${CLERKS[line.clerk]} was really in the ${ROOMS[at(line.hour, line.clerk)]} at ${HOURS[line.hour]}, not the ${ROOMS[line.room]}.`;
  if (line.rec === 'till') {
    let real = 0;
    for (let h = line.from; h <= line.to; h++) real += p.prices[at(h, line.clerk)];
    return `${CLERKS[line.clerk]} really rang $${real}k then, not ${tillTotal(line)}.`;
  }
  if (line.kind === 'total') return `That cart really sold for $${line.clerks.reduce((s, c) => s + p.prices[at(line.hour, c)], 0)}k.`;
  return `That cart really carried ${names(line.clerks.map((c) => GOODS[at(line.hour, c)]).sort())}.`;
}

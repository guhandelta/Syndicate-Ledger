/**
 * Linked puzzles (docs/LINKED-PUZZLES.md, "chain"): clues in a later puzzle that quote an earlier answer.
 * `planLinks` picks them from the earlier answers; the generators plant them (true on the new answer, said first);
 * `describeLinked` words them as pointers back; `checkLinks` proves they are real.
 */
import type { CipherClaim } from '../engine/cipher';
import { verifyCipher } from '../engine/cipher';
import type { NetClaim } from '../engine/network';
import { verifyNetwork } from '../engine/network';
import type { Rng } from '../engine/rng';
import type { StakeClaim } from '../engine/stakeout';
import { verifyStakeout } from '../engine/stakeout';
import type { TimeClaim } from '../engine/timeline';
import { verifyTimeline } from '../engine/timeline';
import type { Claim, GeneratedPuzzle } from '../engine/types';
import { verifyUnique } from '../engine/generator';
import { digitsOf, lettersOf, tamilAnswer, refHolder, refNumber, type AnyAnswered, type LinkRef, type Via } from '../engine/via';
import type { CaseFile, Lead, LinkSpec, Preset, Text } from './caseTypes';
import { LINK_RULES } from './presets';
import { getLang } from './lang';
import { caseOf, nthTa } from './tamil';
import { skinNumbers, type NumeralForm } from './tamilNumbers';
import { decodeWords } from './decodeWords';
import { and2, between, watcherTa } from './textTa';
import { cipherPlaces, describeStatement, gridLabels, networkPeople, stakeoutLabels, t, timelineLabels, the, type Tone } from './text';

export interface Planted<C> {
  speaker: string;
  claim: C;
  via: Via;
}

/** The earlier answers, by lead id, for the rank being built. */
export type Answers = Record<string, AnyAnswered | undefined>;

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];

/** The link specs a lead has at a rank. */
export const linksFor = (lead: Lead, preset: Preset): LinkSpec[] => (lead.links ?? []).filter((l) => !l.ranks || l.ranks.includes(preset));

/**
 * The fixed facts this rank's leads lean on from the rank below (`@story` links), as the player learned them there.
 * The rank below's game is gone once the next rank starts, so the board and the evidence sheet list them again.
 */
export function storyFacts(cf: CaseFile, preset: Preset): { story: Text; value: number }[] {
  const out: { story: Text; value: number }[] = [];
  for (const lead of cf.leads)
    for (const spec of linksFor(lead, preset))
      if (spec.fact && !out.some((f) => f.value === spec.fact!.value && JSON.stringify(f.story) === JSON.stringify(spec.fact!.story))) out.push({ story: spec.fact.story, value: spec.fact.value });
  return out;
}

/** Who says a link clue: the spec's speaker, else a witness who tells no lie at this rank. */
function speakerFor(cf: CaseFile, lead: Lead, preset: Preset, spec: LinkSpec): string {
  if (spec.speaker) return spec.speaker;
  const liars = lead.liars[preset] ?? [];
  // not someone an event can send away: the clue would be lost with them
  const leaves = cf.events.flatMap((e) => (e.effect.type === 'removeSpeaker' && e.effect.lead === lead.id ? [e.effect.speaker] : []));
  return lead.speakers.find((s) => !liars.includes(s) && !leaves.includes(s)) ?? lead.speakers.find((s) => !liars.includes(s)) ?? lead.speakers[0];
}

/** Picks a ref in an earlier answer whose number is in [lo, hi]. Null when it has none. */
function pickNumber(src: AnyAnswered, rng: Rng, lo: number, hi: number, indirect: boolean, taken: LinkRef[] = []): { ref: LinkRef; value: number } | null {
  for (let tries = 0; tries < 60; tries++) {
    let ref: LinkRef;
    if (src.type === 'timeline') ref = { kind: 'slot', m: rng.int(0, src.size - 1) };
    else if (src.type === 'network') ref = { kind: 'degree', p: rng.int(0, src.size - 1) };
    else if (src.type === 'cipher') ref = { kind: 'digit', p: rng.int(0, src.size - 1) };
    else if (src.type === 'decode') {
      // a book answer is quoted by where one of its words stands (the same in both languages), a number answer by a digit,
      // a one-word answer by a letter (older saves may still quote a book by a word's length, `wordLen`)
      const digits = digitsOf(src);
      if (src.variant === 'book') ref = { kind: 'pick', i: rng.int(0, src.answer.split(' ').length - 1), part: rng.pick([0, 1, 2] as const) };
      else if (digits.length >= 2 || (digits.length === 1 && src.answer === digits)) ref = { kind: 'digit', p: rng.int(0, digits.length - 1) };
      else ref = { kind: 'letter', p: rng.int(0, lettersOf(src).length - 1) };
    }
    else if (src.type === 'stakeout') ref = { kind: 'spot', z: rng.int(0, src.size - 1), axis: rng.pick(['row', 'col'] as const) };
    else {
      const r = rng.int(0, src.size - 1);
      const c = rng.int(0, src.size - 1);
      const c2 = (c + 1) % src.size;
      ref = { kind: 'cell', r, c, ...(indirect && src.size > 1 ? { by: { c: c2, v: src.solution[r][c2] } } : {}) };
    }
    const value = refNumber(src, ref);
    // two numbers of one puzzle must come from two different places in the earlier answer
    if (value >= lo && value <= hi && !taken.some((r) => JSON.stringify(r) === JSON.stringify(ref))) return { ref, value };
  }
  return null;
}

/**
 * A decode lead's carried numbers: one per slot of its variant, each quoted from an earlier answer.
 * Returns the numbers and where each came from, in slot order.
 */
export function planCarry(lead: Lead, preset: Preset, slots: [number, number][], answers: Answers, rng: Rng): { carry: number[]; via: Via[] } {
  const specs = linksFor(lead, preset);
  if (specs.length !== slots.length) throw new Error(`${lead.id}: ${slots.length} link(s) wanted by this puzzle, ${specs.length} given`);
  const carry: number[] = [];
  const via: Via[] = [];
  specs.forEach((spec, i) => {
    if (spec.fact) {
      if (spec.fact.value < slots[i][0] || spec.fact.value > slots[i][1]) throw new Error(`${lead.id}: story number ${spec.fact.value} does not fit slot ${i + 1}`);
      carry.push(spec.fact.value);
      via.push({ lead: '@story', ref: { kind: 'fact', value: spec.fact.value, says: { crime: t(spec.fact.story, 'crime'), friendly: t(spec.fact.story, 'friendly') } } });
      return;
    }
    const src = answers[spec.from];
    if (!src) throw new Error(`${lead.id}: link quotes ${spec.from}, which is not built yet`);
    // two numbers should come from two places in the earlier answer; when it has just one that fits, both quote it
    const n = pickNumber(src, rng, slots[i][0], slots[i][1], false, via.filter((v) => v.lead === spec.from).map((v) => v.ref)) ?? pickNumber(src, rng, slots[i][0], slots[i][1], false);
    if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for slot ${i + 1}`);
    carry.push(n.value);
    via.push({ lead: spec.from, ref: n.ref });
  });
  return { carry, via };
}

/** A decode lead's carried numbers must be the numbers its links point at in the earlier answers. */
export function carryResolves(lead: Lead, preset: Preset, p: import('../engine/decode').DecodePuzzle, answers: Answers): string | null {
  const specs = linksFor(lead, preset);
  const carry = p.carry ?? [];
  if (carry.length !== specs.length || (p.via ?? []).length !== specs.length) return `has ${carry.length} carried numbers, the case wants ${specs.length}`;
  for (let i = 0; i < specs.length; i++) {
    const via = p.via![i];
    const fact = specs[i].fact;
    if (fact) {
      if (via.ref.kind !== 'fact' || via.ref.value !== fact.value || carry[i] !== fact.value) return `slot ${i + 1} should carry the story number ${fact.value}`;
      continue;
    }
    const src = answers[specs[i].from];
    if (via.lead !== specs[i].from || !src) return `slot ${i + 1} quotes ${via.lead}, the case says ${specs[i].from}`;
    const want = refNumber(src, via.ref);
    if (want !== carry[i]) return `slot ${i + 1} carries ${carry[i]}, but ${via.lead} says ${want}`;
  }
  return null;
}

/** A decode lead's exhibits with each carried number written as the pointer back it stands for. */
export function wordExhibits(cf: CaseFile, p: import('../engine/decode').DecodePuzzle, answers: Answers, tone: Tone, numerals?: NumeralForm) {
  // an old ledger's own numbers are written in Tamil numerals first, so the quoted earlier findings keep theirs
  const worded = decodeWords(p).exhibits;
  const exhibits = numerals ? worded.map((e) => ({ ...e, lines: e.lines.map((line) => skinNumbers(line, numerals)) })) : worded;
  if (!p.via) return exhibits;
  return exhibits.map((e) => ({
    ...e,
    lines: e.lines.map((line) => line.replace(/\u2039(\d)\u203a/g, (_, d: string) => `[${phrase(cf, p.via![Number(d) - 1], answers, tone)}]`)),
  }));
}

/**
 * Chooses a lead's link clues at a rank from the earlier answers. Throws when an earlier lead is missing:
 * links only ever quote leads that open before this one.
 */
export function planLinks(cf: CaseFile, preset: Preset, lead: Lead, size: number, answers: Answers, rng: Rng): Planted<never>[] {
  const out: Planted<never>[] = [];
  const indirect = LINK_RULES[preset].indirect;
  for (const spec of linksFor(lead, preset)) {
    const src = answers[spec.from];
    if (!src) throw new Error(`${lead.id}: link quotes ${spec.from}, which is not built yet`);
    const srcLead = cf.leads.find((l) => l.id === spec.from)!;
    const speaker = speakerFor(cf, lead, preset, spec);
    const herring = spec.herring ? { herring: true as const } : {};
    const cellOf = (): [number, number] => [rng.int(0, size - 1), rng.int(0, size - 1)];
    const done = (claim: unknown, ref: LinkRef) => out.push({ speaker, claim, via: { lead: spec.from, ref, ...herring, ...(spec.story ? { story: { crime: spec.story.crime, ...(spec.story.friendly !== undefined ? { friendly: spec.story.friendly } : {}) } } : {}) } } as Planted<never>);
    const two = (n: number): [number, number] => {
      const a = rng.int(0, n - 1);
      return [a, (a + 1 + rng.int(0, n - 2)) % n];
    };

    if (spec.take === 'person') {
      if (lead.type !== 'network' || spec.use !== 'linked') throw new Error(`${lead.id}: a person link is used in a network lead as "linked"`);
      if (src.type !== 'ledger' && src.type !== 'surveillance') throw new Error(`${lead.id}: a person link quotes a grid lead`);
      // whoever has this value in this row, if the network has them
      const vSrc = spec.valueFrom ? answers[spec.valueFrom] : undefined;
      if (spec.valueFrom && !vSrc) throw new Error(`${lead.id}: link quotes ${spec.valueFrom}, which is not built yet`);
      let placed = false;
      for (let tries = 0; tries < 60 && !placed; tries++) {
        // a two-step clue: the number that picks the person comes from another earlier answer
        const n = vSrc ? pickNumber(vSrc, rng, 1, src.size, false) : null;
        /* v8 ignore next -- a grid always has a number in range; this only guards a case file whose source answer has none */
        if (vSrc && !n) continue;
        const ref: LinkRef = n
          ? { kind: 'holder', r: rng.int(0, src.size - 1), v: n.value, from: { lead: spec.valueFrom!, ref: n.ref } }
          : { kind: 'holder', r: rng.int(0, src.size - 1), v: rng.int(1, src.size) };
        const h = refHolder(src, ref);
        /* v8 ignore next -- every row of a grid holds every value, so the holder always exists */
        if (h < 0) continue;
        const id = srcLead.columns[h];
        const a = lead.columns.slice(0, size).indexOf(id);
        if (a < 0) continue;
        const [b] = two(size).filter((x) => x !== a);
        const claim: NetClaim = { kind: 'linked', a, b };
        done(claim, ref);
        placed = true;
      }
      if (!placed) throw new Error(`${lead.id}: no person of ${spec.from} is in this network`);
      continue;
    }

    if (lead.type === 'ledger' || lead.type === 'surveillance') {
      if (spec.use === 'sum') {
        const n = pickNumber(src, rng, 3, 2 * size - 1, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number to add up to`);
        const r = rng.int(0, size - 1);
        const [a, b] = two(size);
        done({ kind: 'sum', cells: [[r, a], [r, b]], value: n.value } satisfies Claim, n.ref);
      } else {
        const n = pickNumber(src, rng, 1, size, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a cell`);
        done({ kind: 'is', cell: cellOf(), value: n.value } satisfies Claim, n.ref);
      }
    } else if (lead.type === 'timeline') {
      if (spec.use === 'is') {
        // Junior timelines never need "two apart", so the number names the time itself
        const n = pickNumber(src, rng, 1, size, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a time`);
        done({ kind: 'at', m: rng.int(0, size - 1), slot: n.value } satisfies TimeClaim, n.ref);
      } else {
        const n = pickNumber(src, rng, 1, size - 1, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a gap`);
        const [a, b] = two(size);
        done({ kind: 'apart', a, b, gap: n.value } satisfies TimeClaim, n.ref);
      }
    } else if (lead.type === 'cipher') {
      const [a, b] = two(size);
      if (spec.use === 'apart') {
        const n = pickNumber(src, rng, 1, size, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a gap`);
        done({ kind: 'apart', a, b, gap: n.value } satisfies CipherClaim, n.ref);
      } else {
        const n = pickNumber(src, rng, 1, size, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a digit`);
        done({ kind: 'is', p: a, d: n.value } satisfies CipherClaim, n.ref);
      }
    } else if (lead.type === 'stakeout') {
      const axis = rng.pick(['row', 'col'] as const);
      if (spec.use === 'apart') {
        const n = pickNumber(src, rng, 1, size - 1, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a gap`);
        const [a, b] = two(size);
        done({ kind: 'gap', axis, a, b, gap: n.value } satisfies StakeClaim, n.ref);
      } else if (spec.use === 'is') {
        const n = pickNumber(src, rng, 1, size, indirect);
        if (!n) throw new Error(`${lead.id}: ${spec.from} has no number for a row or column`);
        done({ kind: axis, z: rng.int(0, size - 1), value: n.value } satisfies StakeClaim, n.ref);
      } else throw new Error(`${lead.id}: a stakeout lead uses a number as "is" or "apart"`);
    } else {
      throw new Error(`${lead.id}: a number link cannot be used in a ${lead.type} lead`);
    }
  }
  return out;
}

/** The earlier answer, in words: a number or a person, named by where it comes from. */
function phrase(cf: CaseFile, via: Via, answers: Answers, tone: Tone): string {
  if (getLang() === 'ta') return phraseTa(cf, via, answers, tone);
  if (via.ref.kind === 'fact') return (tone === 'friendly' ? via.ref.says.friendly : undefined) ?? via.ref.says.crime;
  const src = answers[via.lead]!;
  const lead = cf.leads.find((l) => l.id === via.lead)!;
  const title = `“${t(lead.title, tone)}”`;
  const { ref } = via;
  if (ref.kind === 'slot') {
    const L = timelineLabels(lead, src.size, tone);
    return `the time number (1 is the earliest) of ${`“${L.moments[ref.m]}”`} in ${title}`;
  }
  if (ref.kind === 'degree') return `how many people ${networkPeople(cf, lead, src.size)[ref.p]} was in contact with in ${title}`;
  if (ref.kind === 'letter' && src.type === 'decode' && tamilAnswer(src.variant)) return `the row number on the Tamil letter chart (க is 1) of the ${ORDINALS[ref.p]} letter of the answer to ${title}`;
  if (ref.kind === 'letter') return `the place in the alphabet (A is 1) of the ${ORDINALS[ref.p]} letter of the answer to ${title}`;
  if (ref.kind === 'wordLen') return `the number of letters in the ${ORDINALS[ref.i]} word of the answer to ${title}`;
  if (ref.kind === 'pick') return `the ${['page', 'line', 'place-in-line'][ref.part]} number of the ${ORDINALS[ref.i]} word of the answer to ${title}`;
  if (ref.kind === 'digit' && src.type === 'decode') return `the ${ORDINALS[ref.p]} digit of the answer to ${title}${/\s/.test(src.answer) ? ' (digits only, skipping the space)' : ''}`;
  if (ref.kind === 'digit') return lead.riddle ? `${cipherPlaces(cf, lead, src.size).long(ref.p)} in ${title}` : `the ${ORDINALS[ref.p]} digit of the code in ${title}`;
  if (ref.kind === 'spot') {
    const L = stakeoutLabels(lead, src.size, tone, cf);
    return `the ${ref.axis === 'row' ? 'row' : 'column'} number of ${L.districts[ref.z]}’s ${L.one} in ${title}`;
  }
  const L = gridLabels(cf, lead, src.size, tone);
  const ledger = lead.type === 'ledger';
  if (ref.kind === 'holder' && ref.from) {
    // two steps: the number is found in one earlier answer, the person in another
    const inner = phrase(cf, { lead: ref.from.lead, ref: ref.from.ref }, answers, tone);
    return `someone you find in two steps. First work out ${inner}. Then take whoever had exactly that number ${L.at(ref.r)} in ${title}`;
  }
  if (ref.kind === 'holder')
    return ledger
      ? `the person who moved ${L.value(ref.v)} ${L.at(ref.r)} in ${title}`
      : `whoever was in ${the(L.value(ref.v))} ${L.at(ref.r)} in ${title}`;
  // a cell
  const P = L.people[ref.c];
  if (ref.by) {
    const Q = L.people[ref.by.c];
    return ledger
      ? `what ${P} moved in the hour ${Q} moved ${L.value(ref.by.v)} in ${title}`
      : `the number of the room ${P} was in when ${Q} was in ${the(L.value(ref.by.v))} in ${title}`;
  }
  return ledger ? `what ${P} moved ${L.at(ref.r)} in ${title}` : `the number of the room ${P} was in ${L.at(ref.r)} in ${title}`;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * The Tamil of a story line the case writes in Tamil, found by its English. Built puzzles keep a copy of a link's story
 * (and the shipped ones were built before the Tamil was written), so the case file is the one place to read the Tamil from.
 */
const tamilIndex = new WeakMap<object, Map<string, string>>();
export function tamilOf(cf: CaseFile, english: string): string | undefined {
  let index = tamilIndex.get(cf);
  if (!index) {
    index = new Map();
    const visit = (n: unknown) => {
      if (Array.isArray(n)) return n.forEach(visit);
      if (!n || typeof n !== 'object') return;
      const o = n as { crime?: unknown; friendly?: unknown; ta?: unknown };
      if (typeof o.crime === 'string' && o.ta !== undefined) {
        const ta = o.ta as string | { crime: string; friendly?: string };
        index!.set(o.crime, typeof ta === 'string' ? ta : ta.crime);
        if (typeof o.friendly === 'string') index!.set(o.friendly, typeof ta === 'string' ? ta : ta.friendly ?? ta.crime);
      }
      Object.values(n).forEach(visit);
    };
    visit(cf);
    tamilIndex.set(cf, index);
  }
  return index.get(english);
}

/** The earlier answer in Tamil words, as a noun the clue can end on: "“துறைமுகப் பதிவேடு”-இல் கேன் இரவு 10 மணிக்கு கைமாற்றிய தொகை". */
function phraseTa(cf: CaseFile, via: Via, answers: Answers, tone: Tone): string {
  if (via.ref.kind === 'fact') {
    const said = (tone === 'friendly' ? via.ref.says.friendly : undefined) ?? via.ref.says.crime;
    return via.ref.says.ta ?? tamilOf(cf, said) ?? said;
  }
  const src = answers[via.lead]!;
  const lead = cf.leads.find((l) => l.id === via.lead)!;
  const title = `“${t(lead.title, tone)}”`;
  const inTitle = caseOf(title, 'loc');
  const { ref } = via;
  if (ref.kind === 'slot') return `${inTitle} (முதல் நேரம் 1 என எண்ணினால்) “${timelineLabels(lead, src.size, tone).moments[ref.m]}” நடந்த நேரத்தின் எண்`;
  if (ref.kind === 'degree') return `${inTitle} ${networkPeople(cf, lead, src.size)[ref.p]} எத்தனை பேருடன் தொடர்பில் இருந்தார் என்ற எண்ணிக்கை`;
  if (ref.kind === 'letter' && src.type === 'decode' && tamilAnswer(src.variant)) return `${title} விடையின் ${nthTa(ref.p + 1)} எழுத்து தமிழ் எழுத்து அட்டவணையில் இருக்கும் வரிசையின் எண் (க = 1)`;
  if (ref.kind === 'letter') return `${title} விடையின் ${nthTa(ref.p + 1)} எழுத்து, ஆங்கில அகரவரிசையில் (A = 1) வரும் இடம்`;
  if (ref.kind === 'wordLen') return `${title} விடையின் ${nthTa(ref.i + 1)} சொல்லில் உள்ள எழுத்துகளின் எண்ணிக்கை`;
  if (ref.kind === 'pick') return `${title} விடையின் ${nthTa(ref.i + 1)} சொல் இருக்கும் ${['பக்கத்தின்', 'வரியின்', 'வரிக்குள் இடத்தின்'][ref.part]} எண்`;
  if (ref.kind === 'digit' && src.type === 'decode') return `${title} விடையின்${/\s/.test(src.answer) ? ' (இடைவெளியை விட்டு, இலக்கங்களை மட்டும் எண்ணினால்)' : ''} ${nthTa(ref.p + 1)} இலக்கம்`;
  if (ref.kind === 'digit') return lead.riddle ? `${inTitle} ${cipherPlaces(cf, lead, src.size).long(ref.p)}` : `${title} குறியீட்டின் ${nthTa(ref.p + 1)} இலக்கம்`;
  if (ref.kind === 'spot') return `${inTitle} ${watcherTa(stakeoutLabels(lead, src.size, tone, cf), ref.z)} நின்ற ${ref.axis === 'row' ? 'வரிசையின்' : 'நெடுவரிசையின்'} எண்`;
  const L = gridLabels(cf, lead, src.size, tone);
  const ledger = lead.type === 'ledger';
  if (ref.kind === 'holder' && ref.from) {
    const inner = phrase(cf, { lead: ref.from.lead, ref: ref.from.ref }, answers, tone);
    return `இரண்டு படிகளில் கண்டுபிடிக்கும் ஒருவர்: முதலில் ${inner} என்ன என்று கண்டுபிடியுங்கள்; பிறகு ${inTitle} ${L.at(ref.r)} சரியாக அந்த எண்ணை வைத்திருந்தவர்`;
  }
  if (ref.kind === 'holder')
    return ledger ? `${inTitle} ${L.at(ref.r)} ${L.value(ref.v)} கைமாற்றியவர்` : `${inTitle} ${L.at(ref.r)} ${caseOf(L.value(ref.v), 'loc')} இருந்தவர்`;
  const P = L.people[ref.c];
  if (ref.by) {
    const Q = L.people[ref.by.c];
    return ledger
      ? `${inTitle} ${Q} ${L.value(ref.by.v)} கைமாற்றிய அதே நேரத்தில் ${P} கைமாற்றிய தொகை`
      : `${inTitle} ${Q} ${caseOf(L.value(ref.by.v), 'loc')} இருந்தபோது ${P} இருந்த அறையின் எண்`;
  }
  return ledger ? `${inTitle} ${P} ${L.at(ref.r)} கைமாற்றிய தொகை` : `${inTitle} ${P} ${L.at(ref.r)} இருந்த அறையின் எண்`;
}

/** A link clue in Tamil. A story wording is used only where the case gives it in Tamil. */
function linkedTa(cf: CaseFile, lead: Lead, p: AnyAnswered, st: { claim: unknown; via: Via }, answers: Answers, tone: Tone): string {
  const q = phrase(cf, st.via, answers, tone);
  const equals = `${caseOf(q, 'dat')}ச் சமம்.`;
  // a built puzzle keeps only the English of its link's story (so the shipped puzzles stay as built); its Tamil is the case's
  const told0 = st.via.story;
  const story = told0 && (told0.ta !== undefined ? t(told0, tone, 'ta') : tamilOf(cf, t(told0, tone, 'en')));
  const told = (fill: { a?: string; b?: string; when?: string }) => story!.replace(/\{(a|b|when|q)\}/g, (_, k: string) => (k === 'q' ? q : fill[k as 'a' | 'b' | 'when'] ?? ''));
  if (p.type === 'timeline') {
    const c = st.claim as TimeClaim;
    const L = timelineLabels(lead, p.size, tone);
    if (story && c.kind === 'at') return told({ a: `“${L.moments[c.m]}”` });
    if (story && c.kind === 'apart') return told({ a: `“${L.moments[c.a]}”`, b: `“${L.moments[c.b]}”` });
    if (c.kind === 'at') return `“${L.moments[c.m]}” நடந்த நேரத்தின் எண் (முதல் நேரம் 1) ${equals}`;
    if (c.kind !== 'apart') return describeStatement(cf, lead, p as never, c, tone);
    return `${between(`“${L.moments[c.a]}”`, `“${L.moments[c.b]}”`)} உள்ள ${L.step} இடைவெளி ${equals}`;
  }
  if (p.type === 'cipher') {
    const c = st.claim as CipherClaim;
    const D = cipherPlaces(cf, lead, p.size).long;
    if (story && c.kind === 'is') return told({ a: D(c.p) });
    if (story && c.kind === 'apart') return told({ a: D(c.a), b: D(c.b) });
    if (c.kind === 'is') return `${D(c.p)} ${equals}`;
    if (c.kind === 'apart') return `${between(D(c.a), D(c.b))} உள்ள வித்தியாசம் ${equals}`;
  }
  if (p.type === 'stakeout') {
    const c = st.claim as StakeClaim;
    const L = stakeoutLabels(lead, p.size, tone, cf);
    const W = (z: number) => watcherTa(L, z);
    if (story && c.kind === 'gap') return told({ a: W(c.a), b: W(c.b), when: c.axis === 'row' ? 'வரிசைகள்' : 'நெடுவரிசைகள்' });
    if (story && (c.kind === 'row' || c.kind === 'col')) return told({ a: W(c.z), when: c.kind === 'row' ? 'வரிசை' : 'நெடுவரிசை' });
    if (c.kind === 'row') return `${W(c.z)} நின்ற வரிசையின் எண் (மேல் வரிசை 1) ${equals}`;
    if (c.kind === 'col') return `${W(c.z)} நின்ற நெடுவரிசையின் எண் (இடது நெடுவரிசை 1) ${equals}`;
    const g = c as StakeClaim & { kind: 'gap' };
    return `${between(W(g.a), W(g.b))} உள்ள ${g.axis === 'row' ? 'வரிசை' : 'நெடுவரிசை'} இடைவெளி ${equals}`;
  }
  if (p.type === 'network') {
    const c = st.claim as NetClaim & { kind: 'linked' };
    const people = networkPeople(cf, lead, p.size);
    if (story) return told({ a: people[c.b] });
    return `${people[c.b]}, ${caseOf(q, 'soc')} தொடர்பில் இருந்தார்.`;
  }
  const L = gridLabels(cf, lead, p.size, tone);
  const c = st.claim as Claim;
  if (story && c.kind === 'is') return told({ a: L.people[c.cell[1]], when: L.at(c.cell[0]) });
  if (story && c.kind === 'sum') return told({ a: L.people[c.cells[0][1]], b: L.people[c.cells[1][1]], when: L.at(c.cells[0][0]) });
  if (c.kind === 'is')
    return p.type === 'ledger' ? `${caseOf(L.people[c.cell[1]], 'gen')} ${L.times[c.cell[0]]} தொகை ${equals}` : `${L.people[c.cell[1]]} ${L.at(c.cell[0])} இருந்த அறையின் எண் ${equals}`;
  if (c.kind === 'sum') return `${L.at(c.cells[0][0])}, ${and2(L.people[c.cells[0][1]], L.people[c.cells[1][1]])} கைமாற்றிய தொகைகள் சேர்த்து ${equals}`;
  return describeStatement(cf, lead, p, c, tone);
}

/** A link clue in plain words, quoting where the number or person comes from. */
export function describeLinked(cf: CaseFile, lead: Lead, p: AnyAnswered, st: { claim: unknown; via: Via }, answers: Answers, tone: Tone): string {
  if (getLang() === 'ta') return linkedTa(cf, lead, p, st, answers, tone);
  const q = phrase(cf, st.via, answers, tone);
  const story = st.via.story;
  const told = (fill: { a?: string; b?: string; when?: string }) =>
    (tone === 'friendly' ? story!.friendly ?? story!.crime : story!.crime).replace(/\{(a|b|when|q)\}/g, (_, k: string) => (k === 'q' ? q : fill[k as 'a' | 'b' | 'when'] ?? ''));
  if (p.type === 'timeline') {
    const c = st.claim as TimeClaim;
    const L = timelineLabels(lead, p.size, tone);
    if (story && c.kind === 'at') return told({ a: `“${L.moments[c.m]}”` });
    if (story && c.kind === 'apart') return told({ a: `“${L.moments[c.a]}”`, b: `“${L.moments[c.b]}”` });
    if (c.kind === 'at') return `“${L.moments[c.m]}” happened at the time numbered ${q} (the first time is 1).`;
    if (c.kind !== 'apart') return describeStatement(cf, lead, p as never, c, tone);
    return `“${L.moments[c.a]}” and “${L.moments[c.b]}” were as many ${L.step}s apart as ${q}.`;
  }
  if (p.type === 'cipher') {
    const c = st.claim as CipherClaim;
    const D = cipherPlaces(cf, lead, p.size).long;
    if (story && c.kind === 'is') return told({ a: D(c.p) });
    if (story && c.kind === 'apart') return told({ a: D(c.a), b: D(c.b) });
    if (c.kind === 'is') return `${cap(D(c.p))} is ${q}.`;
    if (c.kind === 'apart') return `${cap(D(c.a))} and ${D(c.b)} are ${q} apart.`;
  }
  if (p.type === 'stakeout') {
    const c = st.claim as StakeClaim;
    const L = stakeoutLabels(lead, p.size, tone, cf);
    const W = (z: number) => `${L.districts[z]}’s ${L.one}`;
    if (story && c.kind === 'gap') return told({ a: W(c.a), b: W(c.b), when: c.axis === 'row' ? 'rows' : 'columns' });
    if (story && (c.kind === 'row' || c.kind === 'col')) return told({ a: W(c.z), when: c.kind === 'row' ? 'row' : 'column' });
    if (c.kind === 'row') return `${W(c.z)} stood in the row whose number is ${q} (the top row is 1).`;
    if (c.kind === 'col') return `${W(c.z)} stood in the column whose number is ${q} (the left column is 1).`;
    // the only other link clue is a gap
    const g = c as StakeClaim & { kind: 'gap' };
    return `${W(g.a)} and ${W(g.b)} stood as many ${g.axis === 'row' ? 'rows' : 'columns'} apart as ${q}.`;
  }
  if (p.type === 'network') {
    const c = st.claim as NetClaim & { kind: 'linked' };
    const people = networkPeople(cf, lead, p.size);
    if (story) return told({ a: people[c.b] });
    return `${people[c.b]} was in contact with ${q}.`;
  }
  const L = gridLabels(cf, lead, p.size, tone);
  const c = st.claim as Claim;
  if (story && c.kind === 'is') return told({ a: L.people[c.cell[1]], when: L.at(c.cell[0]) });
  if (story && c.kind === 'sum') return told({ a: L.people[c.cells[0][1]], b: L.people[c.cells[1][1]], when: L.at(c.cells[0][0]) });
  if (c.kind === 'is') return p.type === 'ledger' ? `${L.people[c.cell[1]]}’s ${L.times[c.cell[0]]} figure equals ${q}.` : `${L.people[c.cell[1]]}’s room number ${L.at(c.cell[0])} equals ${q}.`;
  if (c.kind === 'sum') return `${cap(L.at(c.cells[0][0]))}, ${L.people[c.cells[0][1]]}’s and ${L.people[c.cells[1][1]]}’s figures add up to ${q}.`;
  return describeStatement(cf, lead, p, c, tone);
}

/** A statement in words, quoting earlier answers when it is a link clue. */
export function wordStatement(cf: CaseFile, lead: Lead, p: AnyAnswered, st: { claim: unknown; via?: Via }, answers: Answers, tone: Tone): string {
  if (st.via && answers[st.via.lead]) return describeLinked(cf, lead, p, { claim: st.claim, via: st.via }, answers, tone);
  return describeStatement(cf, lead, p as never, st.claim as never, tone);
}

export interface LinkCheck {
  ok: boolean;
  reason?: string;
}

/** The puzzle with only some of its statements, for the two proofs below. */
function trimmed(p: AnyAnswered, keep: (i: number) => boolean, liarCounts?: number[]): AnyAnswered {
  const idx = p.statements.map((_, i) => i).filter(keep);
  return { ...p, statements: idx.map((i) => p.statements[i]), truth: idx.map((i) => p.truth[i]), ...(liarCounts ? { liarCounts } : {}) } as AnyAnswered;
}

const unique = (p: AnyAnswered): boolean =>
  (p.type === 'timeline' ? verifyTimeline(p) : p.type === 'cipher' ? verifyCipher(p) : p.type === 'stakeout' ? verifyStakeout(p) : p.type === 'network' ? verifyNetwork(p) : verifyUnique(p as GeneratedPuzzle)).ok;

/**
 * The two proofs that make a link real:
 *  - needed: without the link clues the puzzle has more than one answer, so the player can't skip the link;
 *  - not enough alone: the link clues (with the base clues) don't settle it, so the player can't skip the puzzle.
 * A herring is a true clue left out of the first proof.
 */
export function checkLinks(p: AnyAnswered): LinkCheck {
  const hasLink = p.statements.some((s) => s.via);
  if (!hasLink) return { ok: true };
  const needed = p.statements.some((s) => s.via && !s.via.herring);
  if (needed && unique(trimmed(p, (i) => !(p.statements[i].via && !p.statements[i].via!.herring)))) return { ok: false, reason: 'the puzzle is solved without its link clues' };
  if (unique(trimmed(p, (i) => !!p.statements[i].via, [0]))) return { ok: false, reason: 'the link clues alone settle the puzzle' };
  return { ok: true };
}

/** A link's claim must carry the same number or person its `via` points at in the earlier answer. */
export function linkResolves(cf: CaseFile, lead: Lead, p: AnyAnswered, st: { claim: unknown; via: Via }, answers: Answers): string | null {
  const src = answers[st.via.lead];
  const srcLead = cf.leads.find((l) => l.id === st.via.lead);
  if (!src || !srcLead) return `quotes ${st.via.lead}, which is not there`;
  const { ref } = st.via;
  if (ref.kind === 'holder') {
    if (ref.from) {
      const vSrc = answers[ref.from.lead];
      if (!vSrc) return `quotes ${ref.from.lead}, which is not there`;
      const want = refNumber(vSrc, ref.from.ref);
      if (want !== ref.v) return `quotes ${want} from ${ref.from.lead}, but looks for ${ref.v}`;
    }
    const id = srcLead.columns[refHolder(src, ref)];
    const a = (st.claim as NetClaim & { kind: 'linked' }).a;
    return lead.columns[a] === id ? null : `points at ${id}, but the clue is about ${lead.columns[a]}`;
  }
  const want = refNumber(src, ref);
  const c = st.claim as Record<string, unknown>;
  const got = (c.value ?? c.gap ?? c.d ?? c.slot) as number;
  return got === want ? null : `quotes ${want}, but the clue says ${got}`;
}

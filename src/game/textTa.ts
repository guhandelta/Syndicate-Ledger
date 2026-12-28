/**
 * Generated clues in Tamil. Each function here is the Tamil telling of the one of the same name in text.ts: the
 * same claim, said the way a Tamil reader says it (case endings, word order, numbers before nouns), not a word
 * for word copy of the English.
 */
import type { CipherClaim } from '../engine/cipher';
import type { NetClaim } from '../engine/network';
import type { StakeClaim } from '../engine/stakeout';
import type { TimeClaim } from '../engine/timeline';
import type { Claim } from '../engine/types';
import { caseOf, nthTa } from './tamil';
import type { CipherPlaces, GridLabels, StakeoutLabels, TimelineLabels } from './text';

export const and2 = (a: string, b: string) => `${caseOf(a, 'and')} ${caseOf(b, 'and')}`;
/** "A-க்கும் B-க்கும் இடையே": between two things. */
export const between = (a: string, b: string) => `${caseOf(a, 'dat')}ம் ${caseOf(b, 'dat')}ம் இடையே`;
/** "B-ஐ விட": than B. */
const than = (b: string) => `${caseOf(b, 'acc')} விட`;

export function claimTa(c: Claim, L: GridLabels, type: 'ledger' | 'surveillance'): string {
  const P = (cell: [number, number]) => L.people[cell[1]];
  const W = (cell: [number, number]) => L.at(cell[0]);
  const V = L.value;
  const moved = type === 'ledger';
  switch (c.kind) {
    case 'is':
      return moved ? `${P(c.cell)} ${W(c.cell)} ${V(c.value)} கைமாற்றினார்.` : `${P(c.cell)} ${W(c.cell)} ${caseOf(V(c.value), 'loc')} இருந்தார்.`;
    case 'isNot':
      return moved ? `${P(c.cell)} ${W(c.cell)} ${V(c.value)} கைமாற்றவில்லை.` : `${P(c.cell)} ${W(c.cell)} ${caseOf(V(c.value), 'loc')} இல்லை.`;
    case 'atLeast':
      return `${P(c.cell)} ${W(c.cell)} குறைந்தது ${V(c.value)} கைமாற்றினார்.`;
    case 'atMost':
      return `${P(c.cell)} ${W(c.cell)} ${caseOf(V(c.value), 'dat')} மேல் கைமாற்றவில்லை.`;
    case 'compare': {
      const sameRow = c.a[0] === c.b[0];
      const more = c.op === 'gt';
      if (moved)
        return sameRow
          ? `${W(c.a)}, ${P(c.a)} ${than(P(c.b))} ${more ? 'அதிகமாக' : 'குறைவாக'} கைமாற்றினார்.`
          : `${P(c.a)}, ${W(c.b)} கைமாற்றியதை விட ${W(c.a)} ${more ? 'அதிகமாக' : 'குறைவாக'} கைமாற்றினார்.`;
      const where = more ? 'இன்னும் உள்ளே தள்ளி' : 'தொடக்கத்துக்கு இன்னும் அருகில்';
      return sameRow
        ? `${W(c.a)}, ${P(c.a)} படகுத்துறையில் ${than(P(c.b))} ${where} இருந்தார்.`
        : `${P(c.a)}, ${W(c.b)} இருந்ததை விட ${W(c.a)} படகுத்துறையில் ${where} இருந்தார்.`;
    }
    case 'sum': {
      const [a, b] = c.cells;
      return a[1] === b[1]
        ? `${caseOf(P(a), 'gen')} ${L.times[a[0]]}, ${L.times[b[0]]} கைமாற்றல்கள் சேர்த்து ${V(c.value)}.`
        : `${W(a)}, ${and2(P(a), P(b))} சேர்ந்து ${V(c.value)} கைமாற்றினர்.`;
    }
    case 'adjacent':
      return `${W(c.a)}, ${and2(P(c.a), P(c.b))} அடுத்தடுத்த அறைகளில் இருந்தனர்.`;
    case 'notAdjacent':
      return `${W(c.a)}, ${and2(P(c.a), P(c.b))} அருகருகே இல்லாத அறைகளில் இருந்தனர்.`;
  }
}

/** What one step between times is called in Tamil, before இடைவெளி ("a 2 hour gap"). */
export const STEP_TA: Record<string, string> = { hour: 'மணிநேர', day: 'நாள்', week: 'வார', month: 'மாத' };

export function timeClaimTa(c: TimeClaim, L: TimelineLabels): string {
  const M = (m: number) => `“${L.moments[m]}”`;
  switch (c.kind) {
    case 'at':
      return `${M(c.m)} ${L.at(c.slot)} நடந்தது.`;
    case 'notAt':
      return `${M(c.m)} ${L.at(c.slot)} நடக்கவில்லை.`;
    case 'before':
      return `${M(c.a)}, ${caseOf(M(c.b), 'dat')} முன்பே நடந்தது.`;
    case 'justBefore':
      return `${M(c.a)} நடந்த உடனே, இடையில் வேறு எதுவும் நடக்காமல், ${M(c.b)} நடந்தது.`;
    case 'apart':
      return `${between(M(c.a), M(c.b))} ${c.gap} ${L.step} இடைவெளி.`;
  }
}

export function netClaimTa(c: NetClaim, people: string[]): string {
  const P = (i: number) => people[i];
  switch (c.kind) {
    case 'linked':
      return `${and2(P(c.a), P(c.b))} தொடர்பில் இருந்தனர்.`;
    case 'notLinked':
      return `${and2(P(c.a), P(c.b))} ஒருபோதும் தொடர்பில் இருந்ததில்லை.`;
    case 'common':
      return `${and2(P(c.a), P(c.b))} இருவருமே தொடர்பு வைத்திருந்த ஒருவர் இருக்கிறார்.`;
    case 'noCommon':
      return `${and2(P(c.a), P(c.b))} இருவருமே தொடர்பு வைத்திருந்த பொதுவான ஆள் யாரும் இல்லை.`;
    case 'oneOf':
      return `${P(c.a)}, ${and2(P(c.b), P(c.c))} ஆகிய இருவரில் சரியாக ஒருவருடன் மட்டுமே தொடர்பில் இருந்தார் (இருவருடனும் அல்ல, யாருடனும் இல்லாமலும் அல்ல).`;
  }
}

/** The places of a code in Tamil: "2-வது இலக்கம்", or "கேனின் படகுத்துறை எண்" in a riddle. */
export function cipherPlacesTa(names: string[] | null, noun: string): CipherPlaces {
  if (!names) return { long: (p) => `${nthTa(p + 1)} இலக்கம்`, short: (p) => nthTa(p + 1), thing: 'இலக்கம்' };
  return { long: (p) => `${caseOf(names[p], 'gen')} ${noun} எண்`, short: (p) => names[p], thing: `${noun} எண்` };
}

export function cipherClaimTa(c: CipherClaim, D: (p: number) => string): string {
  switch (c.kind) {
    case 'is':
      return `${D(c.p)} ${c.d} ஆகும்.`;
    case 'isNot':
      return `${D(c.p)} ${c.d} அல்ல.`;
    case 'even':
      return `${D(c.p)} ஓர் இரட்டைப்படை எண்.`;
    case 'odd':
      return `${D(c.p)} ஓர் ஒற்றைப்படை எண்.`;
    case 'greater':
      return `${D(c.a)}, ${than(D(c.b))} பெரியது.`;
    case 'sum':
      return `${and2(D(c.a), D(c.b))} சேர்த்தால் ${c.total}.`;
    case 'apart':
      return `${between(D(c.a), D(c.b))} உள்ள வித்தியாசம் ${c.gap}.`;
  }
}

/** "மீன் கூடத்தின் காவலாளி": the watcher of a district. */
export const watcherTa = (L: StakeoutLabels, z: number) => `${caseOf(L.districts[z], 'gen')} ${L.one}`;

export function stakeClaimTa(c: StakeClaim, L: StakeoutLabels): string {
  const W = (z: number) => watcherTa(L, z);
  switch (c.kind) {
    case 'at':
      return `${W(c.z)} ${nthTa(c.r + 1)} வரிசை, ${nthTa(c.c + 1)} நெடுவரிசைக் கட்டத்தில் நின்றார்.`;
    case 'notAt':
      return `${W(c.z)} ${nthTa(c.r + 1)} வரிசை, ${nthTa(c.c + 1)} நெடுவரிசைக் கட்டத்தில் நிற்கவில்லை.`;
    case 'row':
      return `${W(c.z)} ${nthTa(c.value)} வரிசையில் நின்றார் (மேலிருந்து எண்ணினால்).`;
    case 'col':
      return `${W(c.z)} ${nthTa(c.value)} நெடுவரிசையில் நின்றார் (இடமிருந்து எண்ணினால்).`;
    case 'above':
      return `${W(c.a)}, ${than(W(c.b))} வரைபடத்தில் மேலே நின்றார்.`;
    case 'left':
      return `${W(c.a)}, ${than(W(c.b))} வரைபடத்தில் இடப்பக்கமாக நின்றார்.`;
    case 'gap':
      return `${between(W(c.a), W(c.b))} ${c.gap} ${c.axis === 'row' ? 'வரிசை' : 'நெடுவரிசை'} இடைவெளி.`;
  }
}

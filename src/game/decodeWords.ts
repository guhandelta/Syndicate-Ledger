/**
 * A decode puzzle's exhibits and question in the language picked. The engine words every puzzle in English (its checks
 * read that wording); the puzzles that have a Tamil telling are worded again here, from the same data, when the game is
 * in Tamil. Carried numbers keep their ‹1› marks, so the link clues are filled in the same way.
 */
import { almanacExhibitsTa } from '../engine/almanac';
import { daybookExhibitsTa } from '../engine/daybook';
import { kallanExhibitsTa } from '../engine/kallan';
import { thambalamExhibitsTa } from '../engine/thambalam';
import { kuzhuuExhibitsTa } from '../engine/kuzhuu';
import { uyirmeiExhibitsTa } from '../engine/uyirmei';
import type { DecodePuzzle, Exhibit } from '../engine/decode';
import { getLang } from './lang';

export function decodeWords(p: DecodePuzzle): { exhibits: Exhibit[]; question: string } {
  if (getLang() === 'ta' && (p.data.variant === 'tamilDate' || p.data.variant === 'nazhigai')) return almanacExhibitsTa(p.data, p.carry);
  if (getLang() === 'ta' && p.data.variant === 'uyirmei') return uyirmeiExhibitsTa(p.data, p.carry);
  if (getLang() === 'ta' && p.data.variant === 'daybook') return daybookExhibitsTa(p.data, p.carry);
  if (getLang() === 'ta' && p.data.variant === 'kallan') return kallanExhibitsTa(p.data);
  if (getLang() === 'ta' && p.data.variant === 'thambalam') return thambalamExhibitsTa(p.data);
  if (getLang() === 'ta' && p.data.variant === 'kuzhuu') return kuzhuuExhibitsTa(p.data, p.carry);
  return { exhibits: p.exhibits, question: p.question };
}

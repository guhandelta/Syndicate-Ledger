/**
 * Screen labels in both languages. Story text lives in the case file (`Text.ta`); this is only the
 * game's own wording: buttons, headings, help.
 *
 * Add a label to `en` first, then its Tamil under the same key in `ta`. A label with no Tamil yet reads
 * in English. `{name}` placeholders are filled from the second argument of `ui()`.
 *
 * The Tamil here is a first draft for Guha to rewrite in his own voice.
 */
import { getLang, type Lang } from '../game/lang';
import { caseOf, type Case } from '../game/tamil';
import * as board from './labels/board';
import * as status from './labels/status';
import * as kase from './labels/case';
import * as puzzle from './labels/puzzle';
import * as messages from './labels/session';
import * as help from './labels/help';
import * as idle from './labels/idle';
import * as kinds from './labels/types';
import * as townLabels from './labels/town';

/** The game's name is Tamil in both languages (Guha, 2026-12-28); English readers also get its reading and meaning. */
export const GAME_NAME = 'நிழல் கணக்கு';

const title = {
  'settings.label': 'Settings',
  'lang.label': 'Language',
  'lang.locked': 'The language is set for this case now. You can change it again once the whole case is closed.',
  'lang.note': 'You can change the language until you finish the Junior part. After that it stays fixed until the whole case is closed.',
  'lang.confirm': 'Change the language to {lang}? You can change it only until the Junior part is done; after that it stays fixed until the whole case is closed.',
  'lang.yes': 'Change it',
  'lang.no': 'Cancel',
  'title.nameEn': 'Nizhal Kanakku · The Shadow Ledger',
  'cases.label': 'Cases',
  'cases.case': 'Case {n}',
  'cases.soon': 'coming soon',
  'case.01.where': 'The harbor',
  'case.01.line': 'Festival night. The coin chest is empty. Someone on the docks is lying.',
  'title.lede': "Crack the syndicate's books. Catch the liars. Close the case before the ship sails.",
  'title.chooseRank': 'Choose your rank',
  'title.difficulty': 'Difficulty',
  'title.locked': 'locked',
  'title.solved': 'solved',
  'title.desc.junior': '4×4 grids, friendly story, the fibber is marked, no clock.',
  'title.desc.detective': '5×5 grids, one liar per lead, suspects are flagged.',
  'title.desc.inspector': '6×6 grids, liars unmarked, the clock is on.',
  'title.desc.chief': '7×7 grids, you only know a range of liars.',
  'title.lockedNote': '{rank} opens once you solve the {below} part of the case.',
  'title.replaces': 'Starting a new case replaces your saved {rank} case.',
  'title.building': 'Setting out this case’s clues. This takes a few seconds.',
  'title.buildingBtn': 'Building your case…',
  'title.open': 'Open the case',
  'title.back': 'Back to my case',
  'title.welcome': 'Welcome back, {rank}',
  'title.leadsSolved': '{n} of {total} leads solved',
  'title.clockLeft': '{time} left on the clock',
  'title.noClock': 'No clock on this rank',
  'title.favorOne': '{n} favor in hand',
  'title.favorMany': '{n} favors in hand',
  'title.continue': 'Continue case ({rank})',
  'title.startNew': 'Start a new case',
  'title.board': 'The case so far',
  'title.boardOne': 'The case so far: {n} part uncovered',
  'title.boardMany': 'The case so far: {n} parts uncovered',
  'title.notYet': 'Not uncovered yet.',
  'title.more': 'More',
  'title.moreNote': 'There is more to this case. Uncover the part above to see it.',
  'title.how': 'How to play',
  'title.how1': 'Each lead is a grid. Rows are times, columns are people.',
  'title.how2': 'Fill every row and column with each number once.',
  'title.how3': 'Ledger grids: the numbers are cash, and each outlined zone must add up to its total.',
  'title.how4': 'Camera grids: the numbers are rooms along the pier. A few sightings are filled in for you.',
  'title.how5': "Witnesses make statements. You're told how many are lies. Only one answer fits, and it tells you who lied.",
  'title.how6': 'Mark every statement True or Lie, fill the grid, then close the lead.',
  'title.fullHelp': 'Full help (?)',
} as const;

/** Every screen's labels together; each module in ./labels keeps one screen's English and Tamil side by side. */
const en = { ...title, ...board.en, ...status.en, ...kase.en, ...puzzle.en, ...messages.en, ...help.en, ...idle.en, ...kinds.en, ...townLabels.en };

export type UiKey = keyof typeof en;

const titleTa: Partial<Record<keyof typeof title, string>> = {
  'settings.label': 'அமைப்புகள்',
  'lang.label': 'மொழி',
  'lang.locked': 'இந்த வழக்கின் மொழி இப்போது நிலையாகிவிட்டது. முழு வழக்கையும் முடித்த பிறகு மீண்டும் மாற்றலாம்.',
  'lang.note': 'இளம் துப்பறிவாளர் பகுதியை முடிக்கும் வரை மட்டுமே மொழியை மாற்றலாம். அதன் பிறகு முழு வழக்கும் முடியும் வரை மொழி நிலையாக இருக்கும்.',
  'lang.confirm': 'மொழியை {lang} ஆக மாற்றவா? இளம் துப்பறிவாளர் பகுதி முடியும் வரை மட்டுமே மாற்ற முடியும்; அதன் பிறகு முழு வழக்கும் முடியும் வரை மொழி நிலையாக இருக்கும்.',
  'lang.yes': 'மாற்று',
  'lang.no': 'வேண்டாம்',
  'cases.label': 'வழக்குகள்',
  'cases.case': 'வழக்கு {n}',
  'cases.soon': 'விரைவில்',
  'case.01.where': 'துறைமுகம்',
  'case.01.line': 'திருவிழா இரவு. காசுப் பெட்டி காலி. துறைமுகத்தில் யாரோ பொய் சொல்கிறார்கள்.',
  'title.lede': 'கும்பலின் கணக்குப் புத்தகத்தைத் துருவுங்கள். பொய் சொல்பவர்களைப் பிடியுங்கள். கப்பல் புறப்படும் முன் வழக்கை முடியுங்கள்.',
  'title.chooseRank': 'உங்கள் பதவியைத் தேர்ந்தெடுங்கள்',
  'title.difficulty': 'கடினம்',
  'title.locked': 'பூட்டப்பட்டது',
  'title.solved': 'தீர்ந்தது',
  'title.desc.junior': '4×4 கட்டங்கள், நட்பான கதை, பொய் சொல்பவர் குறிக்கப்பட்டிருப்பார், நேரக் கட்டுப்பாடு இல்லை.',
  'title.desc.detective': '5×5 கட்டங்கள், ஒவ்வொரு தடயத்திலும் ஒரு பொய்யர், சந்தேக நபர்கள் குறிக்கப்பட்டிருப்பார்கள்.',
  'title.desc.inspector': '6×6 கட்டங்கள், பொய்யர்கள் குறிக்கப்படவில்லை, கடிகாரம் ஓடுகிறது.',
  'title.desc.chief': '7×7 கட்டங்கள், எத்தனை பொய்யர்கள் என்பது ஒரு வரம்பாக மட்டுமே தெரியும்.',
  'title.lockedNote': '{below} பகுதியைத் தீர்த்த பிறகே {rank} திறக்கும்.',
  'title.replaces': 'புதிய வழக்கைத் தொடங்கினால், சேமித்த உங்கள் {rank} வழக்கு அழிந்துவிடும்.',
  'title.building': 'இந்த வழக்கின் தடயங்களை அடுக்கி வைக்கிறோம். சில நொடிகள் ஆகும்.',
  'title.buildingBtn': 'வழக்கைத் தயார் செய்கிறோம்…',
  'title.open': 'வழக்கைத் திறங்கள்',
  'title.back': 'என் வழக்குக்குத் திரும்பு',
  'title.welcome': 'மீண்டும் வருக, {rank}',
  'title.leadsSolved': '{total} தடயங்களில் {n} தீர்ந்தன',
  'title.clockLeft': 'கடிகாரத்தில் இன்னும் {time}',
  'title.noClock': 'இந்தப் பதவியில் கடிகாரம் இல்லை',
  'title.favorOne': 'கையில் {n} உதவி',
  'title.favorMany': 'கையில் {n} உதவிகள்',
  'title.continue': 'வழக்கைத் தொடருங்கள் ({rank})',
  'title.startNew': 'புதிய வழக்கைத் தொடங்குங்கள்',
  'title.board': 'இதுவரை வழக்கு',
  'title.boardOne': 'இதுவரை வழக்கு: {n} பகுதி வெளிவந்துள்ளது',
  'title.boardMany': 'இதுவரை வழக்கு: {n} பகுதிகள் வெளிவந்துள்ளன',
  'title.notYet': 'இன்னும் வெளிவரவில்லை.',
  'title.more': 'மேலும்',
  'title.moreNote': 'இந்த வழக்கில் இன்னும் இருக்கிறது. மேலே உள்ள பகுதியை வெளிக்கொணர்ந்தால் தெரியும்.',
  'title.how': 'எப்படி விளையாடுவது',
  'title.how1': 'ஒவ்வொரு தடயமும் ஒரு கட்டம். வரிசைகள் நேரங்கள், நெடுவரிசைகள் ஆட்கள்.',
  'title.how2': 'ஒவ்வொரு வரிசையிலும் நெடுவரிசையிலும் ஒவ்வொரு எண்ணும் ஒரே ஒரு முறை வர வேண்டும்.',
  'title.how3': 'கணக்குக் கட்டங்கள்: எண்கள் பணம்; கோடிட்ட ஒவ்வொரு பகுதியும் அதன் மொத்தத்துக்குச் சமமாக வேண்டும்.',
  'title.how4': 'கேமரா கட்டங்கள்: எண்கள் துறைமுகத்தோர அறை எண்கள். சில பார்வைகள் உங்களுக்காக முன்பே நிரப்பப்பட்டுள்ளன.',
  'title.how5': 'சாட்சிகள் வாக்குமூலம் தருவார்கள். அவற்றில் எத்தனை பொய் என்று சொல்லப்படும். ஒரே ஒரு விடைதான் பொருந்தும்; அதுவே யார் பொய் சொன்னார்கள் என்று காட்டும்.',
  'title.how6': 'ஒவ்வொரு வாக்குமூலத்தையும் உண்மை அல்லது பொய் எனக் குறியுங்கள், கட்டத்தை நிரப்புங்கள், பிறகு தடயத்தை முடியுங்கள்.',
  'title.fullHelp': 'முழு உதவி (?)',
};

const ta: Partial<Record<UiKey, string>> = { ...titleTa, ...board.ta, ...status.ta, ...kase.ta, ...puzzle.ta, ...messages.ta, ...help.ta, ...idle.ta, ...kinds.ta, ...townLabels.ta };

export const UI: Record<Lang, Partial<Record<UiKey, string>>> = { en, ta };

/** A screen label in the language picked, with `{name}` placeholders filled. */
export function ui(key: UiKey, vars: Record<string, string | number> = {}, lang: Lang = getLang()): string {
  const s = UI[lang][key] ?? en[key];
  // {name:acc} takes a Tamil case ending, joined to the word the way Tamil joins it (src/game/tamil.ts)
  return s.replace(/\{(\w+)(?::(\w+))?\}/g, (m, k: string, c?: Case) => (k in vars ? (c ? caseOf(String(vars[k]), c) : String(vars[k])) : m));
}

/** Names or items run together as the language says a list: "Kane and Tip", "Kane, Tip and Lin". */
export function uiList(items: string[], lang: Lang = getLang()): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')}${ui('list.and', {}, lang)}${items[items.length - 1]}`;
}

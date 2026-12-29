import './ui/styles.css';
// Tamil letters only (the font's Latin is left out, the game's own fonts draw it): about 14 KB a weight, bundled so it works offline.
import '@fontsource/noto-sans-tamil/tamil-400.css';
import '@fontsource/noto-sans-tamil/tamil-600.css';
import '@fontsource/noto-sans-tamil/tamil-700.css';
import '@fontsource/noto-sans-tamil/tamil-800.css';
// The game's name only: Tiro Tamil italic (open font license, about 28 KB).
import '@fontsource/tiro-tamil/tamil-400-italic.css';
import { mount } from 'svelte';
import { withTamilNames, withTamilTown } from './game/tamil';
import caseFile from '../cases/case-01-harbor-ledger.json';
import puzzles from '../cases/case-01-harbor-ledger/puzzles.json';
import town from '../cases/case-01-harbor-ledger/town.json';
import type { CaseFile, PuzzleBook } from './game/caseTypes';
import App from './ui/App.svelte';
import type { Town } from './town/townTypes';
import { mountNotepad } from './ui/notepad';
import { NOTEPAD_TA } from './ui/labels/notepad';
import { Session } from './ui/session.svelte';
import { cloud } from './sync/cloud.svelte';
import { getLang, LANG_KEY, pickLang, setLang } from './game/lang';

/** The language comes first, before any text is made. */
function startLang() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANG_KEY);
  } catch {
    /* storage blocked: start in the default */
  }
  const lang = pickLang(saved, new URLSearchParams(location.search).get('lang'));
  setLang(lang);
  document.documentElement.lang = lang;
}

/** Canvas text (the town's signs) does not wait for a web font, so load the Tamil one first; never wait long. */
async function tamilFontReady() {
  if (document.documentElement.lang !== 'ta' || !document.fonts) return;
  await Promise.race([Promise.all([document.fonts.load("400 16px 'Noto Sans Tamil'", 'அ'), document.fonts.load("700 16px 'Noto Sans Tamil'", 'அ')]), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
}

async function start() {
  startLang();
  await tamilFontReady();
  // Sign-in and cloud save first, so the game starts from the newest save. Never wait long: play must not depend on the network.
  await Promise.race([cloud.init(), new Promise((r) => setTimeout(r, 4000))]);
  // in Tamil the cast carry the Tamil forms of their names from the case's word list
  const base = caseFile as unknown as CaseFile;
  const tamil = getLang() === 'ta';
  // and the town names its places, doors and things in Tamil too
  const place = town as unknown as Town;
  const session = new Session(tamil ? withTamilNames(base) : base, puzzles as unknown as PuzzleBook, tamil ? withTamilTown(place, base) : place);
  // open the screen in the address bar (reload, shared link), if the game allows it
  if (location.hash) session.applyRoute(location.hash);
  mount(App, { target: document.getElementById('app')!, props: { session } });
  mountNotepad({ storageKey: `syndicate-ledger:notes:${caseFile.id}`, right: 76, words: getLang() === 'ta' ? NOTEPAD_TA : undefined });
}
void start();

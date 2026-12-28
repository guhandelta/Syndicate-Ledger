import './ui/styles.css';
import { mount } from 'svelte';
import caseFile from '../cases/case-01-harbor-ledger.json';
import puzzles from '../cases/case-01-harbor-ledger/puzzles.json';
import town from '../cases/case-01-harbor-ledger/town.json';
import type { CaseFile, PuzzleBook } from './game/caseTypes';
import App from './ui/App.svelte';
import type { Town } from './town/townTypes';
import { mountNotepad } from './ui/notepad';
import { Session } from './ui/session.svelte';
import { cloud } from './sync/cloud.svelte';
import { LANG_KEY, pickLang, setLang } from './game/lang';

/** The language comes first, before any text is made. */
function startLang() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANG_KEY);
  } catch {
    /* storage blocked: fall back to the browser's languages */
  }
  const lang = pickLang(saved, navigator.languages ?? [navigator.language]);
  setLang(lang);
  document.documentElement.lang = lang;
}

async function start() {
  startLang();
  // Sign-in and cloud save first, so the game starts from the newest save. Never wait long: play must not depend on the network.
  await Promise.race([cloud.init(), new Promise((r) => setTimeout(r, 4000))]);
  const session = new Session(caseFile as unknown as CaseFile, puzzles as unknown as PuzzleBook, town as unknown as Town);
  // open the screen in the address bar (reload, shared link), if the game allows it
  if (location.hash) session.applyRoute(location.hash);
  mount(App, { target: document.getElementById('app')!, props: { session } });
  mountNotepad({ storageKey: `syndicate-ledger:notes:${caseFile.id}`, right: 76 });
}
void start();

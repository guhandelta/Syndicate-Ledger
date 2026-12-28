<script lang="ts">
  import { sound } from './audio.svelte';
  import { moodFor } from './mood';
  import { stepHours } from '../game/clock';
  import { clockHour, clockOn, hoursLeft } from '../game/state';
  import type { Session } from './session.svelte';
  import Title from './components/Title.svelte';
  import Intro from './components/Intro.svelte';
  import Board from './components/Board.svelte';
  import TownScreen from './components/Town.svelte';
  import Puzzle from './components/Puzzle.svelte';
  import Accuse from './components/Accuse.svelte';
  import Verdict from './components/Verdict.svelte';
  import Lost from './components/Lost.svelte';
  import ModalView from './components/Modal.svelte';
  import Help from './components/Help.svelte';
  import IdleTip from './components/IdleTip.svelte';
  import Evidence from './components/Evidence.svelte';
  import LangHint from './components/LangHint.svelte';
  import { storyFacts } from '../game/links';
  import { ui } from './i18n';

  let { session }: { session: Session } = $props();

  // Save after every change to the game state.
  $effect(() => {
    JSON.stringify(session.s);
    session.save();
  });

  // The music and the sound bed follow the screen, the case clock and the time left.
  $effect(() => {
    const g = session.game;
    const ticking = g && clockOn(g);
    sound.setMood(
      moodFor({
        screen: session.screen,
        hour: g ? clockHour(g) : undefined,
        hoursLeft: g && ticking ? hoursLeft(g) * stepHours(g.cf.clock) : undefined,
        rainy: session.town ? session.town.weather !== 'clear' : true,
        junior: session.tone === 'friendly',
      }),
    );
  });

  // Keep the address bar in step with the screen, so back and reload work.
  let first = true;
  $effect(() => {
    const route = session.route();
    if (location.hash !== route) history[first ? 'replaceState' : 'pushState'](null, '', route);
    first = false;
  });

  $effect(() => {
    const onPop = () => session.applyRoute(location.hash);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });

  const MOVES: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

  // Corner tips: check every few seconds whether the player has been still for 5 minutes.
  $effect(() => {
    const timer = setInterval(() => session.checkIdle(), 5000);
    const busy = () => session.poke();
    window.addEventListener('notepad-activity', busy);
    return () => {
      clearInterval(timer);
      window.removeEventListener('notepad-activity', busy);
    };
  });

  function onKey(e: KeyboardEvent) {
    session.poke();
    if (session.helpOpen) return;
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select');
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '?' || e.key === 'h' || e.key === 'H')) {
      session.openHelp();
      e.preventDefault();
      return;
    }
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'm' || e.key === 'M')) {
      sound.toggleMute();
      e.preventDefault();
      return;
    }
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'n' || e.key === 'N')) {
      sound.toggleMusic();
      e.preventDefault();
      return;
    }
    const top = session.modals[0];
    if (top) {
      if (e.key === 'Escape' && top.dismissible) session.closeModal();
      return;
    }
    if (session.screen !== 'puzzle' || !session.game || !session.leadId) return;
    // typing in a text box (a decode answer, the notebook) is the player's own: Backspace and digits must reach it
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    const k = e.key;
    if (session.isStakeout) return networkKey(e);
    if (session.isCipher) return cipherKey(e);
    if (session.isNetwork) return networkKey(e);
    if (session.isTimeline) return timelineKey(e);
    const n = session.puzzle.size;
    if (/^[1-9]$/.test(k) && Number(k) <= n) {
      session.enter(Number(k));
      e.preventDefault();
    } else if (k === 'Backspace' || k === 'Delete' || k === '0') {
      session.enter(0);
      e.preventDefault();
    } else if (k === 'p' || k === 'P' || k === 'n') {
      session.togglePencil();
    } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') {
      if (e.shiftKey) session.redo();
      else session.undo();
      e.preventDefault();
    } else if (MOVES[k]) {
      session.move(...MOVES[k]);
      e.preventDefault();
    }
  }

  /** Cipher keys: a number puts that digit at the picked place, 0 clears it, arrows pick another place. */
  function cipherKey(e: KeyboardEvent) {
    // the digit pickers handle their own keys
    if ((e.target as HTMLElement | null)?.tagName === 'SELECT') return;
    const k = e.key;
    const n = session.anyPuzzle.size;
    const pos = session.pui.pos;
    if (/^[1-9]$/.test(k) && Number(k) <= n + 1 && pos !== null) {
      session.placeDigit(pos, Number(k));
      e.preventDefault();
    } else if ((k === 'Backspace' || k === 'Delete' || k === '0') && pos !== null) {
      session.placeDigit(pos, 0);
      e.preventDefault();
    } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') {
      if (e.shiftKey) session.redo();
      else session.undo();
      e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowDown' || k === 'ArrowUp') {
      const fwd = k === 'ArrowRight' || k === 'ArrowDown';
      session.pui.pos = ((pos ?? (fwd ? -1 : 0)) + (fwd ? 1 : n - 1)) % n;
      e.preventDefault();
    }
  }

  /** Network and stakeout keys: Ctrl+Z undoes a decision. Pairs and squares are decided with the buttons themselves. */
  function networkKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) session.redo();
      else session.undo();
      e.preventDefault();
    }
  }

  /** Timeline keys: a number puts the picked moment at that time, 0 takes it off, arrows pick another moment. */
  function timelineKey(e: KeyboardEvent) {
    // the time pickers handle their own keys
    if ((e.target as HTMLElement | null)?.tagName === 'SELECT') return;
    const k = e.key;
    const n = session.anyPuzzle.size;
    const m = session.pui.moment;
    if (/^[1-9]$/.test(k) && Number(k) <= n && m !== null) {
      session.placeMoment(m, Number(k));
      e.preventDefault();
    } else if ((k === 'Backspace' || k === 'Delete' || k === '0') && m !== null) {
      session.placeMoment(m, 0);
      e.preventDefault();
    } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') {
      if (e.shiftKey) session.redo();
      else session.undo();
      e.preventDefault();
    } else if (k === 'ArrowDown' || k === 'ArrowUp') {
      session.pui.moment = ((m ?? -1) + (k === 'ArrowDown' ? 1 : n - 1 + (m === null ? 1 : 0))) % n;
      e.preventDefault();
    }
  }
</script>

<svelte:window onkeydown={onKey} onpointerdown={() => session.poke()} onwheel={() => session.poke()} />

{#if session.screen === 'title' || !session.game}
  <Title {session} />
{:else if session.screen === 'intro'}
  <Intro {session} />
{:else if session.screen === 'board'}
  <Board {session} />
{:else if session.screen === 'town' && session.town}
  <TownScreen {session} />
{:else if session.screen === 'puzzle' && session.leadId}
  {#key session.leadId}
    <Puzzle {session} />
  {/key}
{:else if session.screen === 'accuse'}
  <Accuse {session} />
{:else if session.screen === 'verdict'}
  <Verdict {session} />
{:else if session.screen === 'lost' && session.cf.lost}
  <Lost {session} />
{/if}

<LangHint />

{#if session.modals.length}
  {#key session.modals[0]}
    <ModalView modal={session.modals[0]} />
  {/key}
{/if}


{#if session.idleTip && !session.helpOpen}
  <IdleTip {session} hint={session.idleTip} />
{/if}

{#if session.helpOpen}
  <Help {session} />
{/if}

<!-- the corner buttons sit in one row that wraps instead of overlapping when their labels are long (Tamil) or the screen is narrow; the Notes button joins it from notepad.ts -->
<div class="fab-dock" id="fab-dock">
  {#if session.game && (session.screen === 'puzzle' || session.screen === 'board') && (session.cf.leads.some((l) => session.g.s.leads[l.id]?.solved) || storyFacts(session.cf, session.g.s.preset).length)}
    <button class="evidence-btn" title={ui('fab.evidenceTip')} onclick={() => (session.evidenceOpen = true)}>{ui('fab.evidence')}</button>
  {/if}
  <button class="whatnow-btn" aria-expanded={!!session.idleTip} title={ui('fab.whatNowTip')} onclick={session.askForTip}>{ui('fab.whatNow')}</button>
  <button class="help-fab" aria-label={ui('fab.help')} title={ui('fab.helpTip')} onclick={() => session.openHelp()}>?</button>
</div>

{#if session.evidenceOpen}
  <Evidence {session} />
{/if}

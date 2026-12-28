<script lang="ts">
  import { PRESETS, type Preset } from '../../game/caseTypes';
  import { PRESET_RULES } from '../../game/presets';
  import { caseBoard, caseClosed, partsTotal, partsUncovered } from '../../game/rankStory';
  import { clockOn, hoursLeft, hoursWords, mainLeads } from '../../game/state';
  import { t } from '../../game/text';
  import type { Session } from '../session.svelte';
  import Account from './Account.svelte';
  import Settings from './Settings.svelte';
  import { getLang } from '../../game/lang';
  import { GAME_NAME, ui, type UiKey } from '../i18n';

  let { session }: { session: Session } = $props();

  const desc = (p: Preset) => ui(`title.desc.${p}` as UiKey);
  const hasSave = $derived(!!session.s && !session.s.endingId);
  /** A returning player sees the welcome-back page until they choose to start a new case. */
  let picking = $state(false);
  const showPicker = $derived(!hasSave || picking);
  const mainIds = $derived(hasSave ? mainLeads(session.g.cf).map((l) => l.id) : []);
  const solved = $derived(mainIds.filter((id) => session.s!.leads[id].solved).length);
  const total = $derived(mainIds.length);

  const cf = $derived(session.base);
  const parts = $derived(partsTotal(cf));
  const found = $derived(partsUncovered(cf, session.progress));
  const closed = $derived(caseClosed(cf, session.progress));
  const board = $derived(caseBoard(cf, session.progress));
  const below = (p: Preset) => PRESET_RULES[PRESETS[PRESETS.indexOf(p) - 1]]?.label;
  const pickOpen = $derived(session.unlocked(session.titlePreset));
  /** Text on the start page is not tied to a running game, so it reads in the tone of the rank picked. */
  const T = (x: Parameters<typeof t>[0]) => t(x, PRESET_RULES[session.titlePreset].tone as 'crime' | 'friendly');
</script>

<main class="title-screen">
  <div class="title-card">
    <Settings corner />
    <p class="eyebrow">{ui('title.eyebrow')}</p>
    <h1 class="game-name" lang="ta">{GAME_NAME}</h1>
    {#if getLang() === 'en'}<p class="game-name-en">{ui('title.nameEn')}</p>{/if}
    <Account />
    <p class="lede">{ui('title.lede')}</p>
    {#if showPicker}
      <h2 class="small-h">{ui('title.chooseRank')}</h2>
      <div class="preset-grid" role="radiogroup" aria-label={ui('title.difficulty')}>
        {#each PRESETS as p}
          {@const r = PRESET_RULES[p]}
          {@const open = session.unlocked(p)}
          <button class="preset" class:on={session.titlePreset === p} class:locked={!open} role="radio" aria-checked={session.titlePreset === p} onclick={() => (session.titlePreset = p)}>
            <span class="preset-name">{r.label}{#if !open} <span class="lock" aria-label={ui('title.locked')}>🔒</span>{:else if session.progress.parts[p]} <span class="done-mark" aria-label={ui('title.solved')}>✓</span>{/if}</span><span class="preset-age">{r.age}</span><span class="preset-desc">{desc(p)}</span>
          </button>
        {/each}
      </div>
      {#if !pickOpen}<p class="lede locked-note">{ui('title.lockedNote', { rank: PRESET_RULES[session.titlePreset].label, below: below(session.titlePreset) ?? '' })}</p>{/if}
      {#if hasSave}<p class="lede">{ui('title.replaces', { rank: PRESET_RULES[session.s!.preset].label })}</p>{/if}
      {#if session.building}<p class="lede" role="status">{ui('title.building')}</p>{/if}
      <div class="title-actions">
        <button class="btn primary" disabled={!pickOpen || session.building} onclick={() => session.newCase()}>{session.building ? ui('title.buildingBtn') : ui('title.open')}</button>
        {#if hasSave}<button class="btn" onclick={() => (picking = false)}>{ui('title.back')}</button>{/if}
      </div>
    {:else}
      <h2 class="small-h">{ui('title.welcome', { rank: PRESET_RULES[session.s!.preset].label })}</h2>
      <ul class="welcome-stats">
        <li>{ui('title.leadsSolved', { n: solved, total })}</li>
        <li>{clockOn(session.g) ? ui('title.clockLeft', { time: hoursWords(session.g, hoursLeft(session.g)) }) : ui('title.noClock')}</li>
        <li>{ui(session.s!.favors === 1 ? 'title.favorOne' : 'title.favorMany', { n: session.s!.favors })}</li>
      </ul>
      <div class="title-actions">
        <button class="btn primary" onclick={() => session.continueCase()}>{ui('title.continue', { rank: PRESET_RULES[session.s!.preset].label })}</button>
        <button class="btn" onclick={() => (picking = true)}>{ui('title.startNew')}</button>
      </div>
    {/if}
    {#if parts.length}
      <section class="case-board" aria-label={ui('title.board')}>
        <h2 class="small-h">{ui(found.length === 1 ? 'title.boardOne' : 'title.boardMany', { n: found.length })}</h2>
        {#if closed && cf.closing}
          <p class="closing"><strong>{T(cf.closing.title)}</strong> {T(cf.closing.text)}</p>
        {/if}
        <ol class="parts">
          {#each board.filter((r) => r.state !== 'hidden') as row (row.preset)}
            <li class:got={row.state === 'found'}>
              <span class="part-rank">{PRESET_RULES[row.preset].label}</span>
              {#if row.state === 'found'}
                <strong>{T(row.part!.title)}</strong> <span class="muted">{T(row.part!.reveal)}</span>
              {:else}
                <strong>{T(row.part!.question)}</strong> <span class="muted">{ui('title.notYet')}</span>
              {/if}
            </li>
          {/each}
          {#if board.some((r) => r.state === 'hidden')}
            <li class="locked">
              <span class="part-rank">{ui('title.more')}</span>
              <strong>???</strong> <span class="muted">{ui('title.moreNote')}</span>
            </li>
          {/if}
        </ol>
      </section>
    {/if}
    <details class="how">
      <summary>{ui('title.how')}</summary>
      <ul>
        {#each ['title.how1', 'title.how2', 'title.how3', 'title.how4', 'title.how5', 'title.how6'] as const as k}<li>{ui(k)}</li>{/each}
      </ul>
      <button class="btn sm" onclick={() => session.openHelp('play')}>{ui('title.fullHelp')}</button>
    </details>
  </div>
</main>

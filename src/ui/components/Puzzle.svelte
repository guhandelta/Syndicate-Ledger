<script lang="ts">
  import { ui } from '../i18n';
  import Clipping from './Clipping.svelte';
  import { rules, stepOf } from '../../game/state';
  import { getLang } from '../../game/lang';
  import { leadCode, wordTa } from '../../game/tamil';
  import { liarLine } from '../puzzleHelpers';
  import type { Session } from '../session.svelte';
  import AllyPanel from './AllyPanel.svelte';
  import Cipher from './Cipher.svelte';
  import Decode from './Decode.svelte';
  import Stakeout from './Stakeout.svelte';
  import Network from './Network.svelte';
  import Grid from './Grid.svelte';
  import NumeralKey from './NumeralKey.svelte';
  import NumberPad from './NumberPad.svelte';
  import Statements from './Statements.svelte';
  import StatusBar from './StatusBar.svelte';
  import Timeline from './Timeline.svelte';

  let { session }: { session: Session } = $props();
  const lead = $derived(session.lead);
  const homeLabel = $derived(session.homeLabel(lead));
  const p = $derived(session.anyPuzzle);
  const kind = $derived(ui(lead.type === 'ledger' ? 'kind.ledger' : lead.type === 'surveillance' ? 'kind.camera' : lead.type === 'decode' ? 'kind.decode' : lead.type === 'cipher' ? 'kind.cipher' : lead.type === 'stakeout' ? 'kind.stakeout' : lead.type === 'network' ? 'kind.network' : lead.map ? 'kind.map' : 'kind.timeline'));
  const steps = $derived(stepOf(session.cf, lead.id));
  const lp = $derived(session.lp);
  const pui = $derived(session.pui);
  const n = $derived(p.size);
  const partner = $derived(session.cf.cast.find((c) => c.ability === 'partner'));
  const undercover = $derived(session.cf.cast.find((c) => c.ability === 'undercover'));
  /** A decode lead answered by typing: its check and close buttons sit on the same line as the answer box. */
  const typedAnswer = $derived(p.type === 'decode' && session.decode.data.variant !== 'nonogram');
</script>

{#snippet actions()}
  {#if rules(session.g).mistakes === 'on-request'}<button class="btn" onclick={() => session.checkGrid()}>{ui(p.type === 'decode' ? 'check.answer' : p.type === 'stakeout' ? 'check.map' : p.type === 'cipher' ? 'check.code' : p.type === 'network' ? 'check.network' : p.type === 'timeline' ? (lead.map ? 'check.map' : 'check.timeline') : 'check.grid')}</button>{/if}
  <button class="btn primary" onclick={() => session.closeLead()}>{ui(lead.stageOf ? 'puzzle.solveStep' : 'puzzle.close')}</button>
{/snippet}

<StatusBar {session} />
<main class="page puzzle">
  <div class="puzzle-head">
    <button class="btn ghost" onclick={session.goBoard}>{ui(session.hub === 'town' ? 'puzzle.backTown' : 'puzzle.backBoard')}</button>
    <div>
      <p class="eyebrow">{leadCode(lead.stageOf ?? lead.id, getLang() === 'ta')} · {kind}{#if steps.of > 1} · {ui('puzzle.step', { i: steps.step, n: steps.of })}{/if}</p>
      <h1>{session.T(lead.title)}</h1>
    </div>
  </div>
  <p class="intro">{session.T(lead.intro)}</p>
  {#if homeLabel}<p class="home">{ui('puzzle.from', { where: homeLabel })}</p>{/if}
  {#if lead.clippings?.length}
    <div class="clippings">{#each lead.clippings as clip, k (k)}<Clipping {session} {clip} tilt={k} />{/each}</div>
  {/if}
  {#if lead.type === 'surveillance'}
    <p class="room-key"><strong>{ui('puzzle.rooms')}</strong> {lead.rooms!.slice(0, n).map((rm, k) => `${k + 1} ${getLang() === 'ta' ? wordTa(session.cf, rm) : rm}`).join(' · ')}</p>
  {/if}
  <div class="puzzle-layout">
    <div class="left">
      {#if p.type === 'decode'}
        <Decode {session} actions={lp.solved ? undefined : actions} />
        {#if lp.solved}<p class="solved-banner">{ui('puzzle.solved')} {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'stakeout'}
        <Stakeout {session} />
        {#if lp.solved}<p class="solved-banner">{ui('puzzle.solved')} {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'cipher'}
        <Cipher {session} />
        {#if lp.solved}<p class="solved-banner">{ui('puzzle.solved')} {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'network'}
        <Network {session} />
        {#if lp.solved}<p class="solved-banner">{ui('puzzle.solved')} {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'timeline'}
        <Timeline {session} />
        {#if lp.solved}<p class="solved-banner">{ui('puzzle.solved')} {session.T(lead.fact)}</p>{/if}
      {:else}
        {#if session.numerals}<NumeralKey form={session.numerals} />{/if}
        <Grid {session} />
        {#if lp.solved}
          <p class="solved-banner">{ui('puzzle.solved')} {session.T(lead.fact)}</p>
        {:else}
          <NumberPad {session} />
        {/if}
      {/if}
      {#if pui.hint}
        <div class="hint-box" role="status"><strong>{partner?.name}:</strong> “{pui.hint.text}”</div>
      {/if}
      {#if pui.zoneInfo}
        <div class="hint-box" role="status">
          {pui.zoneInfo.text}
          {#each pui.zoneInfo.combos as cb}{' '}<span class="combo">{cb.join(' + ')}</span>{:else}{' '}{ui('puzzle.nothing')}{/each}
        </div>
      {/if}
      {#if pui.message}<div class="msg" role="status">{pui.message}</div>{/if}
      {#if !lp.solved && !typedAnswer}
        <div class="close-row">{@render actions()}</div>
      {/if}
    </div>
    {#if p.type !== 'decode'}
    <aside class="sidebar" aria-labelledby="stmts-h">
      <h2 id="stmts-h">{ui('puzzle.statements')}</h2>
      <p class="liar-line">{liarLine(p.liarCounts, p.statements.length, session.tone === 'friendly')}</p>
      {#if pui.pickStatementFor}
        <p class="pick-hint">{ui('puzzle.pick', { name: undercover?.name ?? '' })} <button class="btn sm" onclick={() => session.cancelPick()}>{ui('puzzle.cancel')}</button></p>
      {/if}
      <Statements {session} />
      {#if !lp.solved}<AllyPanel {session} />{/if}
    </aside>
    {/if}
  </div>
</main>

<script lang="ts">
  import Clipping from './Clipping.svelte';
  import { rules, stepOf } from '../../game/state';
  import { liarLine } from '../puzzleHelpers';
  import type { Session } from '../session.svelte';
  import AllyPanel from './AllyPanel.svelte';
  import Cipher from './Cipher.svelte';
  import Decode from './Decode.svelte';
  import Stakeout from './Stakeout.svelte';
  import Network from './Network.svelte';
  import Grid from './Grid.svelte';
  import NumberPad from './NumberPad.svelte';
  import Statements from './Statements.svelte';
  import StatusBar from './StatusBar.svelte';
  import Timeline from './Timeline.svelte';

  let { session }: { session: Session } = $props();
  const lead = $derived(session.lead);
  const homeLabel = $derived(session.homeLabel(lead));
  const p = $derived(session.anyPuzzle);
  const kind = $derived(lead.type === 'ledger' ? 'Cash ledger' : lead.type === 'surveillance' ? 'Camera log' : lead.type === 'decode' ? 'Decode' : lead.type === 'cipher' ? 'Code' : lead.type === 'stakeout' ? 'Stakeout' : lead.type === 'network' ? 'Network' : lead.map ? 'Map' : 'Timeline');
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
  {#if rules(session.g).mistakes === 'on-request'}<button class="btn" onclick={() => session.checkGrid()}>Check my {p.type === 'decode' ? 'answer' : p.type === 'stakeout' ? 'map' : p.type === 'cipher' ? 'code' : p.type === 'network' ? 'network' : p.type === 'timeline' ? (lead.map ? 'map' : 'timeline') : 'grid'}</button>{/if}
  <button class="btn primary" onclick={() => session.closeLead()}>{lead.stageOf ? 'Solve this puzzle' : 'Close this lead'}</button>
{/snippet}

<StatusBar {session} />
<main class="page puzzle">
  <div class="puzzle-head">
    <button class="btn ghost" onclick={session.goBoard}>{session.hub === 'town' ? '← Town' : '← Board'}</button>
    <div>
      <p class="eyebrow">{lead.stageOf ?? lead.id} · {kind}{#if steps.of > 1} · Puzzle {steps.step} of {steps.of}{/if}</p>
      <h1>{session.T(lead.title)}</h1>
    </div>
  </div>
  <p class="intro">{session.T(lead.intro)}</p>
  {#if homeLabel}<p class="home">Comes from: {homeLabel}</p>{/if}
  {#if lead.clippings?.length}
    <div class="clippings">{#each lead.clippings as clip, k (k)}<Clipping {session} {clip} tilt={k} />{/each}</div>
  {/if}
  {#if lead.type === 'surveillance'}
    <p class="room-key"><strong>Rooms along the pier:</strong> {lead.rooms!.slice(0, n).map((rm, k) => `${k + 1} ${rm}`).join(' · ')}</p>
  {/if}
  <div class="puzzle-layout">
    <div class="left">
      {#if p.type === 'decode'}
        <Decode {session} actions={lp.solved ? undefined : actions} />
        {#if lp.solved}<p class="solved-banner">✓ Solved. {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'stakeout'}
        <Stakeout {session} />
        {#if lp.solved}<p class="solved-banner">✓ Solved. {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'cipher'}
        <Cipher {session} />
        {#if lp.solved}<p class="solved-banner">✓ Solved. {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'network'}
        <Network {session} />
        {#if lp.solved}<p class="solved-banner">✓ Solved. {session.T(lead.fact)}</p>{/if}
      {:else if p.type === 'timeline'}
        <Timeline {session} />
        {#if lp.solved}<p class="solved-banner">✓ Solved. {session.T(lead.fact)}</p>{/if}
      {:else}
        <Grid {session} />
        {#if lp.solved}
          <p class="solved-banner">✓ Solved. {session.T(lead.fact)}</p>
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
          {#each pui.zoneInfo.combos as cb}{' '}<span class="combo">{cb.join(' + ')}</span>{:else}{' '}nothing. Something on your grid is wrong.{/each}
        </div>
      {/if}
      {#if pui.message}<div class="msg" role="status">{pui.message}</div>{/if}
      {#if !lp.solved && !typedAnswer}
        <div class="close-row">{@render actions()}</div>
      {/if}
    </div>
    {#if p.type !== 'decode'}
    <aside class="sidebar" aria-labelledby="stmts-h">
      <h2 id="stmts-h">Witness statements</h2>
      <p class="liar-line">{liarLine(p.liarCounts, p.statements.length, session.tone === 'friendly')}</p>
      {#if pui.pickStatementFor}
        <p class="pick-hint">Tap a statement for {undercover?.name} to check. <button class="btn sm" onclick={() => session.cancelPick()}>Cancel</button></p>
      {/if}
      <Statements {session} />
      {#if !lp.solved}<AllyPanel {session} />{/if}
    </aside>
    {/if}
  </div>
</main>

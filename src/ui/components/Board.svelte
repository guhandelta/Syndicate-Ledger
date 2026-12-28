<script lang="ts">
  import { getLang } from '../../game/lang';
  import { leadCode } from '../../game/tamil';
  import { tick } from 'svelte';
  import type { Lead } from '../../game/caseTypes';
  import { chainOf, clockOn, currentStep, hoursShort, leadCost, leadName, leadTitle, leadStatus, puzzleOf, refusing, rules, shownLeads, trustOf, windowNote, windowState } from '../../game/state';
  import type { Session } from '../session.svelte';
  import { PRESET_RULES } from '../../game/presets';
  import { carriedInto, rankBelow } from '../../game/rankStory';
  import { storyFacts } from '../../game/links';
  import { bought, inFile, ONE_CLUE_FAVORS, WHOLE_FILE_FAVORS } from '../../game/caseFiles';
  import CastCard from './CastCard.svelte';
  import StatusBar from './StatusBar.svelte';
  import { ui, uiList } from '../i18n';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
  const cf = $derived(session.cf);
  const r = $derived(rules(g));
  const rumors = $derived(cf.events.filter((e) => !g.s.firedEvents.includes(e.id) && !(r.events === 'some-hidden' && e.ifFlag)));
  const facts = $derived(cf.leads.filter((l) => g.s.leads[l.id].solved));
  const fired = $derived(
    cf.events.filter(
      (e) =>
        g.s.firedEvents.includes(e.id) &&
        (!e.ifFlag || g.s.flags.includes(e.ifFlag)) &&
        e.effect.type !== 'endCase' &&
        (!e.unlessSolved || !g.s.leads[e.unlessSolved].solved || e.effect.type === 'removeSpeaker'),
    ),
  );

  const carried = $derived(carriedInto(session.base, g.s.preset));
  /** What this rank's clues lean on from the rank below, listed again because that game is over. */
  const remembered = $derived(storyFacts(cf, g.s.preset));
  const below = $derived(rankBelow(g.s.preset));
  /** Findings of the rank below already bought back, and the ones still in its case file. */
  const bay = $derived(bought(g, session.base));
  const drawer = $derived(inFile(g, session.base));

  const stateLabel = (s: 'solved' | 'locked' | 'started' | 'open') => ui(`board.state.${s}` as const);

  const leadState = (l: Lead) => leadStatus(g, l.id);
  /** A fact's name in the notes: a step of a chain by its own title, the lead itself by its name. */
  const factName = (l: Lead) => session.T(l.stageOf ? l.title : leadName(cf, l.id));
  /** People who won't talk freely any more, and who speak in this lead (it costs an hour more while the clock runs). */
  const refusers = (l: Lead) =>
    clockOn(g) && !g.s.leads[l.id].started
      ? cf.cast.filter((c) => refusing(g, c.id) && puzzleOf(g, l.id).statements.some((s) => s.speaker === c.id)).map((c) => c.name)
      : [];
  // The red string: a thread from each solved lead to the solved lead it opened, pinned on the cards.
  let grid: HTMLElement | undefined = $state();
  let strings = $state<{ id: string; d: string }[]>([]);
  let box = $state({ w: 0, h: 0 });
  const pairs = $derived.by(() => {
    const shown = shownLeads(g);
    const solved = (id: string) => !!g.s.leads[id]?.solved && shown.some((m) => m.id === id);
    // each solved lead is joined to the solved leads that had to be closed before it could open
    return shown.flatMap((l) => (solved(l.id) ? chainOf(cf, l.id)[0].opensAfter.filter(solved).map((from) => [from, l.id] as const) : []));
  });
  /** Measures the pinned cards and redraws the threads; any failure just leaves the board without strings. */
  async function drawStrings() {
    try {
      await tick();
      if (!grid) return;
      const base = grid.getBoundingClientRect();
      const pin = (id: string) => {
        const el = grid!.querySelector<HTMLElement>(`[data-lead="${id}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left - base.left + r.width - 24, y: r.top - base.top + 2 };
      };
      box = { w: base.width, h: base.height };
      strings = pairs.flatMap(([a, b]) => {
        const from = pin(a);
        const to = pin(b);
        if (!from || !to) return [];
        // the thread sags a little, as a real one would
        const mx = (from.x + to.x) / 2;
        const my = Math.max(from.y, to.y) + 14;
        return [{ id: `${a}-${b}`, d: `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}` }];
      });
    } catch {
      strings = [];
    }
  }
  $effect(() => {
    void pairs;
    void grid;
    void drawStrings();
    if (!grid || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => void drawStrings());
    ro.observe(grid);
    return () => ro.disconnect();
  });
  const needs = (l: Lead) => uiList(chainOf(cf, l.id)[0].opensAfter.map((id) => session.T(leadName(cf, id))));
</script>

<StatusBar {session} />
<main class="page board">
  <section aria-labelledby="leads-h">
    <h2 id="leads-h">{ui('board.leads')}</h2>
    <div class="lead-grid" bind:this={grid}>
      {#if strings.length}
        <svg class="strings" aria-hidden="true" width={box.w} height={box.h} viewBox="0 0 {box.w} {box.h}">
          {#each strings as st (st.id)}<path d={st.d} pathLength="1" />{/each}
        </svg>
      {/if}
      {#each shownLeads(g) as l (l.id)}
        {@const state = leadState(l)}
        {@const steps = chainOf(cf, l.id)}
        {@const now = currentStep(g, l.id)}
        {@const p = puzzleOf(g, now.id)}
        <article class="lead lead-{state}" data-lead={l.id}>
          {#if state === 'solved'}<span class="pin" aria-hidden="true"></span>{/if}
          <div class="lead-top">
            <span class="lead-id">{leadCode(l.id, getLang() === 'ta')}</span>
            <span class="lead-kind">{ui(l.side ? 'board.kind.side' : steps.length > 1 ? 'board.kind.lead' : p.type === 'decode' ? 'board.kind.decode' : l.type === 'ledger' ? 'board.kind.ledger' : 'board.kind.camera')}{#if steps.length > 1} · {ui('board.puzzles', { n: steps.length })}{:else if p.type !== 'decode'} · {p.size}×{p.size}{/if}</span>
            <span class="lead-state">{stateLabel(state)}</span>
          </div>
          <h3>{session.T(leadName(cf, l.id))}</h3>
          {#if steps.length > 1 && state !== 'locked'}<p class="lead-step">{state === 'solved' ? ui('board.allSolved', { n: steps.length }) : ui('board.puzzleOf', { i: steps.indexOf(now) + 1, n: steps.length })}</p>{/if}
          <p>{state === 'locked' ? ui('board.opensAfter', { needs: needs(l) }) : session.T(state === 'solved' ? l.intro : now.intro)}</p>
          {#if state !== 'solved' && refusers(l).length}<p class="muted">{ui('board.refusers', { names: uiList(refusers(l)), cost: hoursShort(g, 1) })}</p>{/if}
          {#if (state === 'open' || state === 'started') && windowNote(g, now.id)}<p class="lead-window" class:shut={!windowState(g, now.id).open}>🕒 {windowNote(g, now.id)}</p>{/if}
          {#if state === 'open'}
            <button class="btn primary" onclick={() => session.work(l.id)}>{ui('board.work')}{clockOn(g) ? ` (${hoursShort(g, leadCost(g, steps[0].id))})` : ''}</button>
          {:else if state === 'started'}
            <button class="btn primary" onclick={() => session.work(l.id)}>{ui('board.keep')}</button>
          {:else if state === 'solved'}
            <button class="btn" onclick={() => session.work(l.id)}>{ui('board.review')}</button>
          {/if}
        </article>
      {/each}
    </div>
  </section>
  <div class="board-cols">
    <section aria-labelledby="notes-h">
      <h2 id="notes-h">{ui('board.notes')}</h2>
      {#if facts.length || carried || remembered.length || bay.length}
        <ul class="facts">
          {#if carried}<li class="carried"><strong>{session.T(carried.title)}:</strong> {session.T(carried.fact)} <span class="tag">{ui('board.fromRank', { rank: PRESET_RULES[carried.from].label })}</span></li>{/if}
          {#if carried?.changed}<li class="carried"><strong>{ui('board.changed')}</strong> {session.T(carried.changed)}</li>{/if}
          {#if carried?.open}<li class="carried"><strong>{ui('board.unanswered')}</strong> {session.T(carried.open)}</li>{/if}
          {#each remembered as f, i (i)}<li class="carried"><strong>{ui('board.fromNotes')}</strong> {session.T(f.story)}: {f.value}{#if below} <span class="tag">{ui('board.fromRank', { rank: PRESET_RULES[below].label })}</span>{/if}</li>{/each}
          {#each bay as l (l.id)}<li class="carried"><strong>{session.T(leadTitle(l))}:</strong> {session.T(l.fact)}{#if below} <span class="tag">{ui('board.fromRankFile', { rank: PRESET_RULES[below].label })}</span>{/if}</li>{/each}
          {#each facts as l (l.id)}<li><strong>{factName(l)}:</strong> {session.T(l.fact)}</li>{/each}
        </ul>
      {:else}
        <p class="muted">{ui('board.nothing')}</p>
      {/if}
      {#if below && drawer.length}
        <h3>{ui('board.files')}</h3>
        <p class="muted">{ui(session.tone === 'friendly' ? 'board.drawer.friendly' : 'board.drawer.crime', { rank: PRESET_RULES[below].label, n: g.s.favors })}</p>
        <ul class="facts">
          {#each drawer as l (l.id)}
            <li>
              {session.T(leadTitle(l))}
              <button class="btn" disabled={g.s.favors < ONE_CLUE_FAVORS} onclick={() => session.fromFile(l.id)}>{ui('board.pullPage', { n: ONE_CLUE_FAVORS })}</button>
            </li>
          {/each}
        </ul>
        {#if drawer.length > 1}<button class="btn" disabled={g.s.favors < WHOLE_FILE_FAVORS} onclick={() => session.fromFile(null)}>{ui('board.pullAll', { n: WHOLE_FILE_FAVORS })}</button>{/if}
      {/if}
      {#if fired.length}
        <h3>{ui('board.happened')}</h3>
        <ul class="facts">{#each fired as e (e.id)}<li>{session.T(e.message)}</li>{/each}</ul>
      {/if}
      {#if r.clock !== 'off' && rumors.length}
        <h3>{ui(r.events === 'hints' ? 'board.hints' : 'board.rumors')}</h3>
        <ul class="rumors">{#each rumors as e (e.id)}<li>{session.T(e.rumor)}</li>{/each}</ul>
      {/if}
    </section>
    <section aria-labelledby="cast-h">
      <h2 id="cast-h">{ui('board.people')}</h2>
      <div class="cast-list">
        {#each cf.cast.filter((c) => c.role !== 'ally') as c (c.id)}<CastCard {session} person={c} trust={trustOf(g, c.id)} />{/each}
      </div>
    </section>
  </div>
  <div class="page-actions">
    {#if session.town}
      <button class="btn town-link" onclick={() => session.show('town')}>{ui('board.town')}</button>
    {/if}
    <button class="btn danger" onclick={session.goAccuse}>{ui('board.accuse')}</button>
  </div>
</main>

<style>
  .lead-grid {
    position: relative;
  }
  .lead {
    position: relative;
  }
  .pin {
    position: absolute;
    top: -4px;
    right: 18px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #ff7b6b, #b3261e);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
    z-index: 2;
  }
  .strings {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
    overflow: visible;
  }
  .strings path {
    fill: none;
    stroke: #c0392b;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: draw-string 0.9s ease-out forwards;
  }
  @keyframes draw-string {
    to {
      stroke-dashoffset: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .strings path {
      animation: none;
      stroke-dashoffset: 0;
    }
  }
</style>

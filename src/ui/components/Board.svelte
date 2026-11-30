<script lang="ts">
  import type { Lead } from '../../game/caseTypes';
  import { chainOf, clockOn, currentStep, hoursShort, leadCost, leadName, leadTitle, leadStatus, puzzleOf, refusing, rules, shownLeads, trustOf, windowNote, windowState } from '../../game/state';
  import type { Session } from '../session.svelte';
  import { PRESET_RULES } from '../../game/presets';
  import { carriedInto, rankBelow } from '../../game/rankStory';
  import { storyFacts } from '../../game/links';
  import { bought, inFile, ONE_CLUE_FAVORS, WHOLE_FILE_FAVORS } from '../../game/caseFiles';
  import CastCard from './CastCard.svelte';
  import StatusBar from './StatusBar.svelte';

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

  const STATE_LABEL = { solved: '✓ Solved', locked: 'Locked', started: 'In progress', open: 'Open' };

  const leadState = (l: Lead) => leadStatus(g, l.id);
  /** A fact's name in the notes: a step of a chain by its own title, the lead itself by its name. */
  const factName = (l: Lead) => session.T(l.stageOf ? l.title : leadName(cf, l.id));
  /** People who won't talk freely any more, and who speak in this lead (it costs an hour more while the clock runs). */
  const refusers = (l: Lead) =>
    clockOn(g) && !g.s.leads[l.id].started
      ? cf.cast.filter((c) => refusing(g, c.id) && puzzleOf(g, l.id).statements.some((s) => s.speaker === c.id)).map((c) => c.name)
      : [];
  const needs = (l: Lead) => chainOf(cf, l.id)[0].opensAfter.map((id) => session.T(leadName(cf, id))).join(' and ');
</script>

<StatusBar {session} />
<main class="page board">
  <section aria-labelledby="leads-h">
    <h2 id="leads-h">Leads</h2>
    <div class="lead-grid">
      {#each shownLeads(g) as l (l.id)}
        {@const state = leadState(l)}
        {@const steps = chainOf(cf, l.id)}
        {@const now = currentStep(g, l.id)}
        {@const p = puzzleOf(g, now.id)}
        <article class="lead lead-{state}">
          <div class="lead-top">
            <span class="lead-id">{l.id}</span>
            <span class="lead-kind">{l.side ? 'Side lead' : steps.length > 1 ? 'Lead' : p.type === 'decode' ? 'Decode' : l.type === 'ledger' ? 'Cash ledger' : 'Camera log'}{#if steps.length > 1} · {steps.length} puzzles{:else if p.type !== 'decode'} · {p.size}×{p.size}{/if}</span>
            <span class="lead-state">{STATE_LABEL[state]}</span>
          </div>
          <h3>{session.T(leadName(cf, l.id))}</h3>
          {#if steps.length > 1 && state !== 'locked'}<p class="lead-step">{state === 'solved' ? `All ${steps.length} puzzles solved` : `Puzzle ${steps.indexOf(now) + 1} of ${steps.length}`}</p>{/if}
          <p>{state === 'locked' ? `Opens after: ${needs(l)}.` : session.T(state === 'solved' ? l.intro : now.intro)}</p>
          {#if state !== 'solved' && refusers(l).length}<p class="muted">⚠ {refusers(l).join(' and ')} won't talk freely: +{hoursShort(g, 1)}.</p>{/if}
          {#if (state === 'open' || state === 'started') && windowNote(g, now.id)}<p class="lead-window" class:shut={!windowState(g, now.id).open}>🕒 {windowNote(g, now.id)}</p>{/if}
          {#if state === 'open'}
            <button class="btn primary" onclick={() => session.work(l.id)}>Work this lead{clockOn(g) ? ` (${hoursShort(g, leadCost(g, steps[0].id))})` : ''}</button>
          {:else if state === 'started'}
            <button class="btn primary" onclick={() => session.work(l.id)}>Keep working</button>
          {:else if state === 'solved'}
            <button class="btn" onclick={() => session.work(l.id)}>Review</button>
          {/if}
        </article>
      {/each}
    </div>
  </section>
  <div class="board-cols">
    <section aria-labelledby="notes-h">
      <h2 id="notes-h">Case notes</h2>
      {#if facts.length || carried || remembered.length || bay.length}
        <ul class="facts">
          {#if carried}<li class="carried"><strong>{session.T(carried.title)}:</strong> {session.T(carried.fact)} <span class="tag">From the {PRESET_RULES[carried.from].label} case</span></li>{/if}
          {#if carried?.changed}<li class="carried"><strong>What changed:</strong> {session.T(carried.changed)}</li>{/if}
          {#if carried?.open}<li class="carried"><strong>Still unanswered:</strong> {session.T(carried.open)}</li>{/if}
          {#each remembered as f, i (i)}<li class="carried"><strong>From your notes:</strong> {session.T(f.story)}: {f.value}{#if below} <span class="tag">From the {PRESET_RULES[below].label} case</span>{/if}</li>{/each}
          {#each bay as l (l.id)}<li class="carried"><strong>{session.T(leadTitle(l))}:</strong> {session.T(l.fact)}{#if below} <span class="tag">From the {PRESET_RULES[below].label} case file</span>{/if}</li>{/each}
          {#each facts as l (l.id)}<li><strong>{factName(l)}:</strong> {session.T(l.fact)}</li>{/each}
        </ul>
      {:else}
        <p class="muted">Nothing proven yet. Solve a lead to add facts here.</p>
      {/if}
      {#if below && drawer.length}
        <h3>Case files</h3>
        <p class="muted">{session.T({ crime: `The ${PRESET_RULES[below].label} case file is still in the drawer. Pulling a page costs favors, and you have ${g.s.favors}.`, friendly: `The old case file is still in the drawer. Taking a page costs favors, and you have ${g.s.favors}.` })}</p>
        <ul class="facts">
          {#each drawer as l (l.id)}
            <li>
              {session.T(leadTitle(l))}
              <button class="btn" disabled={g.s.favors < ONE_CLUE_FAVORS} onclick={() => session.fromFile(l.id)}>Pull this page ({ONE_CLUE_FAVORS} favor)</button>
            </li>
          {/each}
        </ul>
        {#if drawer.length > 1}<button class="btn" disabled={g.s.favors < WHOLE_FILE_FAVORS} onclick={() => session.fromFile(null)}>Pull the whole file ({WHOLE_FILE_FAVORS} favors)</button>{/if}
      {/if}
      {#if fired.length}
        <h3>What happened</h3>
        <ul class="facts">{#each fired as e (e.id)}<li>{session.T(e.message)}</li>{/each}</ul>
      {/if}
      {#if r.clock !== 'off' && rumors.length}
        <h3>{r.events === 'hints' ? 'Hints' : 'Rumors'}</h3>
        <ul class="rumors">{#each rumors as e (e.id)}<li>{session.T(e.rumor)}</li>{/each}</ul>
      {/if}
    </section>
    <section aria-labelledby="cast-h">
      <h2 id="cast-h">People</h2>
      <div class="cast-list">
        {#each cf.cast.filter((c) => c.role !== 'ally') as c (c.id)}<CastCard {session} person={c} trust={trustOf(g, c.id)} />{/each}
      </div>
    </section>
  </div>
  <div class="page-actions">
    {#if session.town}
      <button class="btn town-link" onclick={() => session.show('town')}>Walk the town (PC)</button>
    {/if}
    <button class="btn danger" onclick={session.goAccuse}>Make an accusation</button>
  </div>
</main>

<script lang="ts">
  import { ui } from '../i18n';
  import { linkedIn } from '../../engine/network';
  import type { CipherPuzzle } from '../../engine/cipher';
  import type { DecodePuzzle } from '../../engine/decode';
  import type { NetworkPuzzle } from '../../engine/network';
  import { whereOf, type StakeoutPuzzle } from '../../engine/stakeout';
  import type { TimelinePuzzle } from '../../engine/timeline';
  import type { GeneratedPuzzle } from '../../engine/types';
  import { gridLabels, networkPeople, stakeoutLabels, timelineLabels } from '../../game/text';
  import { storyFacts } from '../../game/links';
  import { PRESET_RULES } from '../../game/presets';
  import { rankBelow } from '../../game/rankStory';
  import type { Session } from '../session.svelte';

  let { session }: { session: Session } = $props();
  let panel: HTMLElement;
  const g = $derived(session.g);
  const solved = $derived(session.cf.leads.filter((l) => g.s.leads[l.id]?.solved && session.answers[l.id]));

  const remembered = $derived(storyFacts(session.cf, g.s.preset));
  const below = $derived(rankBelow(g.s.preset));

  $effect(() => panel.focus());
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      session.evidenceOpen = false;
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="help-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (session.evidenceOpen = false)}>
  <div class="help" role="dialog" aria-modal="true" aria-labelledby="evidence-title" tabindex="-1" bind:this={panel} onkeydown={onKey}>
    <div class="help-head">
      <h2 id="evidence-title">{ui('ev.title')}</h2>
      <button class="btn ghost" aria-label={ui('ev.close')} onclick={() => (session.evidenceOpen = false)}>✕</button>
    </div>
    <div class="help-body">
      <p class="muted">{ui('ev.note')}</p>
      {#if remembered.length}
        <section class="evidence-sheet">
          <h3>{below ? ui('ev.fromNotesRank', { rank: PRESET_RULES[below].label }) : ui('ev.fromNotes')}</h3>
          <ul>
            {#each remembered as f, i (i)}<li>{session.T(f.story)}: <strong>{f.value}</strong></li>{/each}
          </ul>
        </section>
      {/if}
      {#each solved as lead (lead.id)}
        {@const p = session.answers[lead.id]!}
        <section class="evidence-sheet">
          <h3>{session.T(lead.title)}</h3>
          {#if p.type === 'timeline'}
            {@const tp = p as TimelinePuzzle}
            {@const L = timelineLabels(lead, tp.size, session.tone)}
            <ol>
              {#each Array.from({ length: tp.size }, (_, k) => tp.solution.indexOf(k + 1)) as m, k}
                <li><strong>{L.times[k]}</strong>: {L.moments[m]}</li>
              {/each}
            </ol>
          {:else if p.type === 'network'}
            {@const np = p as NetworkPuzzle}
            {@const people = networkPeople(session.cf, lead, np.size)}
            <ul>
              {#each people as who, a}
                <li><strong>{who}</strong>: {people.filter((_, b) => b !== a && linkedIn(np.size, np.links, a, b)).join(', ') || ui('ev.nobody')}</li>
              {/each}
            </ul>
          {:else if p.type === 'stakeout'}
            {@const sp = p as StakeoutPuzzle}
            {@const L = stakeoutLabels(lead, sp.size, session.tone, session.cf)}
            <ul>
              {#each whereOf(sp.regions, sp.cols) as [r, c], z}
                <li><strong>{L.districts[z]}</strong>: {ui('ev.rowCol', { r: r + 1, c: c + 1 })}</li>
              {/each}
            </ul>
          {:else if p.type === 'decode'}
            <p class="evidence-code" aria-label={ui('ev.answer')}>{(p as DecodePuzzle).answer}</p>
          {:else if p.type === 'cipher'}
            <div class="evidence-code" aria-label={ui('ev.code')}>{#each (p as CipherPuzzle).code as d}<span>{d}</span>{/each}</div>
          {:else}
            {@const gp = p as GeneratedPuzzle}
            {@const L = gridLabels(session.cf, lead, gp.size, session.tone)}
            <table class="evidence-table">
              <thead><tr><th></th>{#each L.people as who}<th>{who}</th>{/each}</tr></thead>
              <tbody>
                {#each gp.solution as row, r}
                  <tr><th>{L.times[r]}</th>{#each row as v}<td title={L.value(v)}>{gp.type === 'ledger' ? L.value(v) : v}</td>{/each}</tr>
                {/each}
              </tbody>
            </table>
            {#if gp.type === 'surveillance'}<p class="muted">{ui('ev.rooms')} {(lead.rooms ?? []).slice(0, gp.size).map((room, k) => `${k + 1} ${room}`).join(' · ')}</p>{/if}
          {/if}
        </section>
      {:else}
        <p>{ui('ev.none')}</p>
      {/each}
    </div>
  </div>
</div>

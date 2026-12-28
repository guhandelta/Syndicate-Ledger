<script lang="ts">
  import { ui } from '../i18n';
  import type { Session } from '../session.svelte';

  /**
   * A timeline lead: put each moment at the time it happened. Every time takes exactly one moment.
   * Pick a moment, then press a time (or a number key); each moment also has its own time picker.
   */
  let { session }: { session: Session } = $props();
  const p = $derived(session.timeline);
  const lp = $derived(session.lp);
  const L = $derived(session.timeLabels);
  const order = $derived(lp.order ?? []);
  const picked = $derived(session.pui.moment);
  const wrong = (m: number) => session.pui.flashWrong && order[m] !== 0 && order[m] !== p.solution[m];
  const atSlot = (slot: number) => order.findIndex((s) => s === slot);
</script>

<div class="timeline-wrap">
  <ol class="timeline" aria-label={ui('tl.label')}>
    {#each L.times as time, i}
      {@const m = atSlot(i + 1)}
      <li class="slot" class:filled={m >= 0}>
        <button
          class="slot-btn"
          class:wrong={m >= 0 && wrong(m)}
          disabled={lp.solved || picked === null}
          aria-label="{time}: {m >= 0 ? L.moments[m] : ui('a11y.empty')}{picked !== null && !lp.solved ? ui('a11y.putHere', { moment: L.moments[picked] }) : ''}"
          onclick={() => picked !== null && session.placeMoment(picked, i + 1)}
        >
          <span class="slot-time">{time}</span>
          <span class="slot-moment">{#if m >= 0}{L.moments[m]}{#if session.momentLocked(m)}{' '}<span class="pin" aria-hidden="true">📌</span>{/if}{:else}<span class="empty">{ui('tl.empty')}</span>{/if}</span>
        </button>
      </li>
    {/each}
  </ol>

  {#if p.edges}
    <h2 class="moments-h" id="corridors-h">{ui('tl.corridors')}</h2>
    <p class="corridors-note">{ui('tl.corridorsNote')}</p>
    <ul class="corridors" aria-labelledby="corridors-h">
      {#each p.edges as [a, b]}<li>{L.moments[a]} <span aria-label={ui('tl.joined')}>↔</span> {L.moments[b]}</li>{/each}
    </ul>
  {/if}

  <h2 class="moments-h" id="moments-h">{ui('tl.happened')}</h2>
  <ul class="moments" aria-labelledby="moments-h">
    {#each L.moments as moment, m}
      {@const locked = session.momentLocked(m)}
      <li class="moment" class:picked={picked === m} class:placed={order[m] !== 0} class:wrong={wrong(m)}>
        <button class="moment-btn" aria-pressed={picked === m} disabled={lp.solved} onclick={() => session.pickMoment(m)}>{moment}</button>
        {#if locked}
          <span class="moment-when">{L.times[order[m] - 1]} <span class="tag">{ui('tl.fixed')}</span></span>
        {:else}
          <select
            aria-label={ui('tl.when', { moment })}
            value={order[m]}
            disabled={lp.solved}
            onchange={(e) => session.placeMoment(m, Number((e.target as HTMLSelectElement).value))}
          >
            <option value={0}>{ui('tl.notPlaced')}</option>
            {#each L.times as time, i}<option value={i + 1}>{time}</option>{/each}
          </select>
        {/if}
      </li>
    {/each}
  </ul>
</div>

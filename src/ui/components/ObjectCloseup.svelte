<script lang="ts">
  import { sound } from '../audio.svelte';
  import type { Session } from '../session.svelte';
  import { isJoined, pieceOrder, swapPieces } from '../../town/townLogic';
  import type { ClueObject } from '../../town/townTypes';

  let { session, object, onclose }: { session: Session; object: ClueObject; onclose: () => void } = $props();

  /** Which side is up, how close it is held and whether the lamp is on. None of this is saved: it is only looking. */
  let side = $state<'front' | 'back'>('front');
  let zoom = $state(1);
  let lamp = $state(false);
  const text = $derived(session.T(object[side]));
  const faint = $derived(object.lamp ? session.T(object.lamp) : '');

  /** Torn pieces: laid out shuffled, and swapped two at a time into reading order. Already put together once, they start in order. */
  const pieces = $derived(object.pieces ?? []);
  let order = $state<number[]>([]);
  let held = $state<number | null>(null);
  $effect(() => {
    order = session.s?.pieced?.includes(object.id) ? pieces.map((_, i) => i) : pieceOrder(object.id, pieces.length);
  });
  const joined = $derived(pieces.length > 0 && isJoined(order));
  function pick(i: number) {
    if (joined) return;
    if (held === null) held = i;
    else {
      order = swapPieces(order, held, i);
      held = null;
      if (isJoined(order)) {
        sound.play('page');
        session.joinPieces(object);
      }
    }
  }

  function key(e: KeyboardEvent) {
    if (e.code === 'KeyT') side = side === 'front' ? 'back' : 'front';
    else if (e.code === 'KeyL') lamp = !lamp;
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoom = Math.min(2.2, zoom + 0.3);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoom = Math.max(0.8, zoom - 0.3);
    else if (e.code === 'Escape' || e.code === 'KeyE') onclose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
</script>

<svelte:window onkeydown={key} />

<div class="closeup" role="dialog" aria-modal="true" aria-label="Close look: {object.name}">
  <div class="closeup-card">
    <h2>{object.name}</h2>
    <div class="closeup-view" class:lamp style="--zoom:{zoom}" data-look={object.look} data-side={side}>
      <svg class="drawing" viewBox="0 0 200 130" aria-hidden="true">
        {#if object.look === 'cashbox'}
          <rect x="30" y="40" width="140" height="70" rx="6" fill="#6b5a3a" stroke="#2e2616" stroke-width="3" />
          <rect x="30" y="40" width="140" height="18" rx="6" fill="#7d6a44" stroke="#2e2616" stroke-width="3" />
          <rect x="92" y="52" width="16" height="18" rx="3" fill="#b9b49a" stroke="#2e2616" stroke-width="2" />
          <path d="M44 48 l14 -12 h84 l14 12" fill="none" stroke="#2e2616" stroke-width="3" />
        {:else if object.look === 'tag'}
          <circle cx="100" cy="65" r="46" fill="#b8b0a0" stroke="#3a3830" stroke-width="3" />
          <circle cx="100" cy="30" r="6" fill="#2a2a28" />
          <circle cx="100" cy="65" r="34" fill="none" stroke="#3a3830" stroke-width="1.5" stroke-dasharray="3 3" />
        {:else}
          <rect x="34" y="22" width="132" height="92" rx="4" fill="#4a2f2a" stroke="#1d1210" stroke-width="3" />
          <rect x="42" y="30" width="116" height="76" fill="#e6dcc0" stroke="#1d1210" stroke-width="2" />
          <path d="M50 46 h100 M50 58 h100 M50 70 h100 M50 82 h70" stroke="#8a7f62" stroke-width="2" />
        {/if}
      </svg>
      <p class="written">{text}</p>
      {#if pieces.length}
        <ol class="pieces" aria-label="Torn pieces: pick two to swap them">
          {#each order as piece, i (piece)}
            <li><button class="piece" class:held={held === i} onclick={() => pick(i)} disabled={joined}>{session.T(pieces[piece])}</button></li>
          {/each}
        </ol>
        {#if joined && object.joined}<p class="joined" role="status">{session.T(object.joined)}</p>{:else}<p class="muted">Pick two pieces to swap them until it reads right.</p>{/if}
      {/if}
      {#if faint}<p class="faint" aria-hidden={!lamp}>{faint}</p>{/if}
    </div>
    <div class="closeup-bar">
      <button class="btn sm" onclick={() => (side = side === 'front' ? 'back' : 'front')}>Turn over <kbd>T</kbd></button>
      <button class="btn sm" onclick={() => (zoom = Math.max(0.8, zoom - 0.3))} aria-label="Zoom out">−</button>
      <button class="btn sm" onclick={() => (zoom = Math.min(2.2, zoom + 0.3))} aria-label="Zoom in">+</button>
      {#if object.lamp}<button class="btn sm" class:on={lamp} aria-pressed={lamp} onclick={() => (lamp = !lamp)}>Lamp <kbd>L</kbd></button>{/if}
      <button class="btn primary sm" onclick={onclose}>Put it back <kbd>E</kbd></button>
    </div>
    <p class="muted closeup-note">It went into your Notebook. Nothing here is needed to win.</p>
  </div>
</div>

<style>
  .closeup { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(10, 14, 22, 0.72); z-index: 20; padding: 16px; }
  .closeup-card { background: #1b2230; border: 1px solid #3a475e; border-radius: 12px; padding: 16px; max-width: 420px; width: 100%; color: #e8ecf4; }
  h2 { margin: 0 0 10px; font-size: 1.1rem; }
  .closeup-view { overflow: hidden; border-radius: 8px; background: #0f141d; padding: 12px; min-height: 210px; }
  .drawing { width: 100%; max-height: 140px; transform: scale(var(--zoom)); transform-origin: center; transition: transform 0.2s; }
  .written { margin: 10px 0 0; font-size: calc(0.95rem * var(--zoom)); line-height: 1.4; }
  .faint { margin: 6px 0 0; font-size: calc(0.95rem * var(--zoom)); color: transparent; transition: color 0.25s; user-select: none; }
  .lamp .faint { color: #f0c050; user-select: text; }
 .pieces { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 6px; }
  .piece { width: 100%; text-align: left; background: #e6dcc0; color: #2a2418; border: 2px dashed #8a7f62; border-radius: 4px; padding: 6px 8px; font: inherit; cursor: pointer; }
  .piece.held { outline: 3px solid #f0c050; }
  .piece:disabled { cursor: default; border-style: solid; }
  .joined { margin: 8px 0 0; color: #f0c050; }
  .closeup-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .closeup-note { margin: 8px 0 0; font-size: 0.8rem; }
  @media (prefers-reduced-motion: reduce) { .drawing, .faint { transition: none; } }
</style>

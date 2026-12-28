<script lang="ts">
  import { ui } from '../i18n';
  import type { Session } from '../session.svelte';
  import type { RumorSpot } from '../../town/townTypes';
  import type { Text } from '../../game/caseTypes';

  let { session, spot, rumor, onclose }: { session: Session; spot: RumorSpot; rumor: Text; onclose: () => void } = $props();

  function key(e: KeyboardEvent) {
    if (e.code !== 'Escape' && e.code !== 'KeyE') return;
    e.preventDefault();
    e.stopPropagation();
    onclose();
  }
</script>

<svelte:window onkeydown={key} />

<div class="overheard" role="dialog" aria-modal="true" aria-label={ui('rumor.label', { name: spot.name })}>
  <div class="card">
    <h2>{spot.name}</h2>
    <p class="scene muted">{session.T(spot.scene)}</p>
    <p class="said">“{session.T(rumor)}”</p>
    <button class="btn primary sm" onclick={onclose}>{ui('rumor.on')} <kbd>E</kbd></button>
  </div>
</div>

<style>
  .overheard { position: absolute; inset: 0; display: grid; place-items: end center; padding: 16px 16px 72px; z-index: 20; pointer-events: none; }
  .card { pointer-events: auto; background: #1b2230; border: 1px solid #3a475e; border-radius: 12px; padding: 14px 16px; max-width: 460px; width: 100%; color: #e8ecf4; }
  h2 { margin: 0 0 6px; font-size: 1.05rem; }
  .scene { margin: 0 0 8px; font-size: 0.9rem; }
  .said { margin: 0 0 12px; font-style: italic; }
</style>

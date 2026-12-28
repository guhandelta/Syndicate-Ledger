<script lang="ts">
  import { ui } from '../i18n';
  import type { Session } from '../session.svelte';
  import type { KeepsakeObject } from '../../town/townTypes';

  let { session, things, onclose }: { session: Session; things: KeepsakeObject[]; onclose: () => void } = $props();

  function key(e: KeyboardEvent) {
    if (e.code !== 'Escape' && e.code !== 'KeyI' && e.code !== 'KeyE') return;
    e.preventDefault();
    e.stopPropagation();
    onclose();
  }
</script>

<svelte:window onkeydown={key} />

<div class="satchel" role="dialog" aria-modal="true" aria-label={ui('satchel.title')}>
  <div class="satchel-card">
    <h2>{ui('satchel.title')}</h2>
    {#if things.length}
      <ul>
        {#each things as k (k.id)}
          <li><strong>{k.name}</strong><span>{session.T(k.line)}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="muted">{ui('satchel.empty')}</p>
    {/if}
    <button class="btn primary sm" onclick={onclose}>{ui('satchel.close')} <kbd>I</kbd></button>
  </div>
</div>

<style>
  .satchel { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(10, 14, 22, 0.72); z-index: 20; padding: 16px; }
  .satchel-card { background: #1b2230; border: 1px solid #3a475e; border-radius: 12px; padding: 16px; max-width: 420px; width: 100%; color: #e8ecf4; }
  h2 { margin: 0 0 10px; font-size: 1.1rem; }
  ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 8px; }
  li { display: grid; gap: 2px; background: #0f141d; border-radius: 8px; padding: 8px 10px; }
  li span { font-size: 0.9rem; opacity: 0.85; }
</style>

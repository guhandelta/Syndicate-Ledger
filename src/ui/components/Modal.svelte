<script lang="ts">
  import { ui } from '../i18n';
  import type { Modal } from '../session.svelte';
  import { unquote } from '../voices';
  import Dialogue from './Dialogue.svelte';
  import Portrait from './Portrait.svelte';

  let { modal }: { modal: Modal } = $props();
  let box: HTMLElement;

  $effect(() => {
    box.querySelector<HTMLElement>('button')?.focus();
  });
</script>

<div class="modal-back">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" bind:this={box}>
    {#if modal.stamp}<div class="stamp" aria-hidden="true">{modal.stamp}</div>{/if}
    <h2 id="modal-title">{modal.title}</h2>
    {#if modal.speaker}
      <Dialogue person={modal.speaker} voice={modal.voice ?? modal.speaker.voice ?? 'speech'} friendly={modal.friendly} size={72}>
        {#each modal.paragraphs as p}<p>{unquote(p)}</p>{/each}
      </Dialogue>
    {:else if modal.thought}
      <Dialogue voice="thought" side="right" size={48}>
        {#each modal.paragraphs as p}<p>{p}</p>{/each}
      </Dialogue>
    {:else}
      {#each modal.paragraphs as p}<p>{p}</p>{/each}
    {/if}
    {#if modal.fact}<p class="fact">{modal.fact}</p>{/if}
    {#if modal.exposed?.length}
      <ul class="exposed" aria-label={ui('modal.caught')}>
        {#each modal.exposed as p (p.id)}
          <li><Portrait person={p} expression="caught-lying" friendly={modal.friendly} size={56} /><span>{p.name}<br /><small class="muted">{ui('modal.caughtSmall')}</small></span></li>
        {/each}
      </ul>
    {/if}
    {#if modal.note}<p class="muted">{modal.note}</p>{/if}
    <div class="modal-actions">
      {#each modal.actions as a}
        <button class="btn" class:primary={a.primary} onclick={a.run}>{a.label}</button>
      {/each}
    </div>
  </div>
</div>

<style>
  .stamp {
    display: inline-block;
    margin-bottom: 8px;
    padding: 2px 10px;
    border: 3px solid #c0392b;
    border-radius: 6px;
    color: #c0392b;
    font-weight: 800;
    letter-spacing: 0.12em;
    transform: rotate(-4deg);
    transform-origin: left center;
    opacity: 0.9;
    pointer-events: none;
    animation: stamp-down 0.35s cubic-bezier(0.2, 1.3, 0.4, 1) both;
  }
  @keyframes stamp-down {
    from {
      transform: rotate(-4deg) scale(2.4);
      opacity: 0;
    }
    to {
      transform: rotate(-4deg) scale(1);
      opacity: 0.9;
    }
  }
  .exposed {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
  }
  .exposed li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.9rem;
  }
  @media (prefers-reduced-motion: reduce) {
    .stamp {
      animation: none;
    }
  }
</style>

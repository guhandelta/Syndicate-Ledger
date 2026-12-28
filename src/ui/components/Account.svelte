<script lang="ts">
  import { ui } from '../i18n';
  import { cloud } from '../../sync/cloud.svelte';
</script>

{#if cloud.status !== 'off'}
  <p class="account" aria-live="polite">
    {#if cloud.status === 'signed-in'}
      <span>{cloud.name ? ui('account.savedAs', { name: cloud.name }) : ui('account.saved')}</span>
      <button class="btn sm" onclick={() => cloud.logout()}>{ui('account.out')}</button>
    {:else if cloud.status === 'signed-out'}
      <span>{ui('account.guest')}</span>
      <button class="btn sm" onclick={() => cloud.login()}>{ui('account.in')}</button>
    {:else if cloud.status === 'error'}
      <span>{ui('account.down')}</span>
    {:else}
      <span>{ui('account.checking')}</span>
    {/if}
  </p>
{/if}

<style>
  .account { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; justify-content: center; margin: 0.4rem 0; font-size: 0.85rem; opacity: 0.85; }
</style>

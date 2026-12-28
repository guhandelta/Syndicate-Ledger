<script lang="ts">
  import { getLang, LANG_KEY, LANG_NAMES, LANGS, type Lang } from '../../game/lang';
  import { ui } from '../i18n';

  /** Past the Junior part the language is fixed until the case is closed. */
  let { locked = false }: { locked?: boolean } = $props();
  const now = getLang();
  /** The language picked but not yet confirmed: changing it says first that it soon stays fixed. */
  let pending: Lang | null = $state(null);
  function pick(l: Lang) {
    pending = l === now || locked ? null : l;
  }
  /** Keep the choice and reload, so every screen and the town read in the new language from the start. */
  function confirm() {
    try {
      localStorage.setItem(LANG_KEY, pending!);
    } catch {
      /* private mode: the choice lasts only this visit */
    }
    location.reload();
  }
</script>

<div class="lang-switch" role="radiogroup" aria-label={ui('lang.label')}>
  {#each LANGS as l}
    <button class="btn sm" class:on={l === now} role="radio" aria-checked={l === now} disabled={locked && l !== now} lang={l} onclick={() => pick(l)}>{LANG_NAMES[l]}</button>
  {/each}
</div>
{#if locked}
  <p class="muted lang-locked">{ui('lang.locked')}</p>
{:else if pending}
  <div class="lang-confirm" role="alert">
    <p>{ui('lang.confirm', { lang: LANG_NAMES[pending] })}</p>
    <div class="lang-confirm-actions">
      <button class="btn sm primary" onclick={confirm}>{ui('lang.yes')}</button>
      <button class="btn sm" onclick={() => (pending = null)}>{ui('lang.no')}</button>
    </div>
  </div>
{:else}
  <p class="muted lang-locked">{ui('lang.note')}</p>
{/if}

<style>
  .lang-switch {
    display: flex;
    gap: 0.4rem;
    justify-content: flex-start;
  }
  .lang-locked,
  .lang-confirm p {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
    max-width: 16rem;
  }
  .lang-confirm-actions {
    display: flex;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
  .lang-switch .on {
    outline: 2px solid currentColor;
    outline-offset: 1px;
    font-weight: 700;
  }
</style>

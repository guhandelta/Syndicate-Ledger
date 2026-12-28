<script lang="ts">
  import { getLang, LANG_KEY, LANG_NAMES, LANGS, type Lang } from '../../game/lang';
  import { ui } from '../i18n';

  /** Past the Junior part the language is fixed until the case is closed. */
  let { locked = false }: { locked?: boolean } = $props();
  const now = getLang();
  /** Keep the choice and reload, so every screen and the town read in the new language from the start. */
  function choose(l: Lang) {
    if (l === now || locked) return;
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* private mode: the choice lasts only this visit */
    }
    location.reload();
  }
</script>

<div class="lang-switch" role="radiogroup" aria-label={ui('lang.label')}>
  {#each LANGS as l}
    <button class="btn sm" class:on={l === now} role="radio" aria-checked={l === now} disabled={locked && l !== now} lang={l} onclick={() => choose(l)}>{LANG_NAMES[l]}</button>
  {/each}
</div>
{#if locked}<p class="muted lang-locked">{ui('lang.locked')}</p>{/if}

<style>
  .lang-switch {
    display: flex;
    gap: 0.4rem;
    justify-content: flex-start;
  }
  .lang-locked {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
    max-width: 16rem;
  }
  .lang-switch .on {
    outline: 2px solid currentColor;
    outline-offset: 1px;
    font-weight: 700;
  }
</style>

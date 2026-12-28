<script lang="ts">
  import { getLang, LANG_KEY, LANG_NAMES, LANGS, type Lang } from '../../game/lang';
  import { ui } from '../i18n';

  const now = getLang();
  /** Keep the choice and reload, so every screen and the town read in the new language from the start. */
  function choose(l: Lang) {
    if (l === now) return;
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
    <button class="btn sm" class:on={l === now} role="radio" aria-checked={l === now} lang={l} onclick={() => choose(l)}>{LANG_NAMES[l]}</button>
  {/each}
</div>

<style>
  .lang-switch {
    display: flex;
    gap: 0.4rem;
    justify-content: center;
    margin: 0.25rem 0 0.75rem;
  }
  .lang-switch .on {
    outline: 2px solid currentColor;
    outline-offset: 1px;
    font-weight: 700;
  }
</style>

<script lang="ts">
  import { ui } from '../i18n';
  import LangSwitch from './LangSwitch.svelte';

  /** Where the panel sits: in the game's top bar, or in the corner of the start page. */
  let { corner = false, locked = false }: { corner?: boolean; locked?: boolean } = $props();
</script>

<!-- Game settings. The language lives here on purpose, not on the start page (Guha, 2026-12-28). -->
<details class="settings" class:corner>
  <summary class="btn ghost" aria-label={ui('settings.label')} title={ui('settings.label')}>⚙</summary>
  <div class="settings-pop">
    <h2 class="small-h">{ui('settings.label')}</h2>
    <p class="muted settings-h">{ui('lang.label')}</p>
    <LangSwitch {locked} />
  </div>
</details>

<style>
  .settings {
    position: relative;
  }
  .settings.corner {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
  }
  .settings summary {
    list-style: none;
    cursor: pointer;
  }
  .settings summary::-webkit-details-marker {
    display: none;
  }
  .settings-pop {
    position: absolute;
    right: 0;
    top: 100%;
    z-index: 20;
    display: grid;
    gap: 0.4rem;
    padding: 0.7rem 0.9rem;
    min-width: 13rem;
    background: var(--panel, #1c2230);
    border: 1px solid var(--line, #3a4256);
    border-radius: 8px;
  }
  /* on a phone the top bar wraps and the gear can land on the left, so open the panel rightwards */
  @media (max-width: 600px) {
    .settings:not(.corner) .settings-pop {
      left: 0;
      right: auto;
    }
  }
  .settings-pop h2 {
    margin: 0;
  }
  .settings-h {
    margin: 0;
  }
</style>

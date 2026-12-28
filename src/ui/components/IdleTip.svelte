<script lang="ts">
  import { ui } from '../i18n';
  import type { IdleHint } from '../idleHint';
  import type { Session } from '../session.svelte';

  let { session, hint }: { session: Session; hint: IdleHint } = $props();
</script>

<aside class="idle-tip" role="status" aria-live="polite" aria-label={ui('tip.label')}>
  <div class="idle-tip-top">
    <span class="eyebrow">{ui(session.tipAsked ? 'tip.whatNow' : 'tip.nudge')} · {hint.where}</span>
    <button class="btn ghost sm" aria-label={ui('tip.dismiss')} onclick={() => session.dismissIdle()}>✕</button>
  </div>
  {#if session.tipAsked}
    <p class="idle-tip-h">{ui('tip.can')}</p>
    <ul>{#each hint.can as c}<li>{c}</li>{/each}</ul>
    <p class="idle-tip-h">{ui('tip.next')}</p>
  {/if}
  <p>{hint.todo}</p>
  <button class="btn sm" onclick={() => session.openHelp()}>{ui('tip.help')}</button>
</aside>

<script lang="ts">
  import { ui } from '../i18n';
  import { PRESET_RULES } from '../../game/presets';
  import type { Session } from '../session.svelte';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
  const lost = $derived(session.cf.lost!);
</script>

<main class="page verdict">
  <p class="eyebrow">{ui('lost.eyebrow', { rank: PRESET_RULES[g.s.preset].label })}</p>
  <h1>{session.T(lost.title)}</h1>
  <p class="setup">{session.T(g.s.lost === 'time' ? lost.time : lost.limits)}</p>
  <p class="muted">{ui('lost.note')}</p>
  <div class="page-actions"><button class="btn primary" onclick={() => session.afterLost()}>{ui('lost.again')}</button></div>
</main>

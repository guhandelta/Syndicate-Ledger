<script lang="ts">
  import { clockOn, dayLabel, endLabel, hoursLeft, hoursWords, totalHours } from '../../game/state';
  import { sound } from '../audio.svelte';
  import type { Session } from '../session.svelte';
  import Settings from './Settings.svelte';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
</script>

<header class="status">
  <button class="btn ghost" aria-label="Back to title" onclick={session.goTitle}>☰</button>
  <span class="case-name">{session.T(session.cf.title)}</span>
  {#if clockOn(g)}
    {#if endLabel(g)}
      <span class="pill" title="Investigation clock: time only moves when you spend it">{dayLabel(g)} · <strong>{hoursWords(g, hoursLeft(g))}</strong> left, until {endLabel(g)}</span>
    {:else}
      <span class="pill" title="Investigation clock">{dayLabel(g)} · <strong>{hoursLeft(g)}</strong> of {totalHours(g)} hours left</span>
    {/if}
  {:else}
    <span class="pill">No clock in Junior mode</span>
  {/if}
  <span class="pill" title="Favors pay for allies and informants">Favors <strong>{g.s.favors}</strong></span>
  <details class="sound">
    <summary class="btn ghost" aria-label={sound.settings.muted ? 'Sound is off' : 'Sound is on'} title="Sound (M mutes all, N toggles the music)">{sound.settings.muted ? '🔇' : '🔊'}</summary>
    <div class="sound-pop">
      <label><input type="checkbox" checked={sound.settings.musicOn} onchange={() => sound.toggleMusic()} /> Background music (N)</label>
      <label>Music volume <input type="range" min="0" max="1" step="0.05" value={sound.settings.music} oninput={(e) => sound.setVolume('music', Number(e.currentTarget.value))} /></label>
      <label>Sound bed (sea, gulls, rain) <input type="range" min="0" max="1" step="0.05" value={sound.settings.ambience} oninput={(e) => sound.setVolume('ambience', Number(e.currentTarget.value))} /></label>
      <label>Effects <input type="range" min="0" max="1" step="0.05" value={sound.settings.effects} oninput={(e) => sound.setVolume('effects', Number(e.currentTarget.value))} /></label>
      <label><input type="checkbox" checked={sound.settings.muted} onchange={() => sound.toggleMute()} /> Mute all sound (M)</label>
    </div>
  </details>
  <Settings />
</header>

<style>
  .sound {
    position: relative;
  }
  .sound summary {
    list-style: none;
    cursor: pointer;
  }
  .sound summary::-webkit-details-marker {
    display: none;
  }
  .sound-pop {
    position: absolute;
    right: 0;
    top: 100%;
    z-index: 20;
    display: grid;
    gap: 0.5rem;
    padding: 0.7rem 0.9rem;
    min-width: 12rem;
    background: var(--panel, #1c2230);
    border: 1px solid var(--line, #3a4256);
    border-radius: 8px;
  }
</style>

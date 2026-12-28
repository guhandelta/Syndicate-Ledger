<script lang="ts">
  import { clockOn, dayLabel, endLabel, hoursLeft, hoursWords, totalHours } from '../../game/state';
  import { sound } from '../audio.svelte';
  import type { Session } from '../session.svelte';
  import Settings from './Settings.svelte';
  import { ui } from '../i18n';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
</script>

<header class="status">
  <button class="btn ghost" aria-label={ui('status.back')} onclick={session.goTitle}>☰</button>
  <span class="case-name">{session.T(session.cf.title)}</span>
  {#if clockOn(g)}
    {#if endLabel(g)}
      <span class="pill" title={ui('status.clockTip')}>{@html ui('status.clockEnd', { now: dayLabel(g), left: hoursWords(g, hoursLeft(g)), end: endLabel(g) })}</span>
    {:else}
      <span class="pill" title={ui('status.clockOld')}>{@html ui('status.clockHours', { now: dayLabel(g), left: hoursLeft(g), total: totalHours(g) })}</span>
    {/if}
  {:else}
    <span class="pill">{ui('status.noClock')}</span>
  {/if}
  <span class="pill" title={ui('status.favorsTip')}>{ui('status.favors')} <strong>{g.s.favors}</strong></span>
  <details class="sound">
    <summary class="btn ghost" aria-label={ui(sound.settings.muted ? 'sound.off' : 'sound.on')} title={ui('sound.tip')}>{sound.settings.muted ? '🔇' : '🔊'}</summary>
    <div class="sound-pop">
      <label><input type="checkbox" checked={sound.settings.musicOn} onchange={() => sound.toggleMusic()} /> {ui('sound.music')}</label>
      <label>{ui('sound.musicVol')} <input type="range" min="0" max="1" step="0.05" value={sound.settings.music} oninput={(e) => sound.setVolume('music', Number(e.currentTarget.value))} /></label>
      <label>{ui('sound.bed')} <input type="range" min="0" max="1" step="0.05" value={sound.settings.ambience} oninput={(e) => sound.setVolume('ambience', Number(e.currentTarget.value))} /></label>
      <label>{ui('sound.effects')} <input type="range" min="0" max="1" step="0.05" value={sound.settings.effects} oninput={(e) => sound.setVolume('effects', Number(e.currentTarget.value))} /></label>
      <label><input type="checkbox" checked={sound.settings.muted} onchange={() => sound.toggleMute()} /> {ui('sound.mute')}</label>
    </div>
  </details>
  <Settings locked={session.langLocked} />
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

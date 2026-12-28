<script lang="ts">
  import { letterTiles, tamilLetters } from '../../engine/tamilLetters';
  import { ui } from '../i18n';

  /** Tamil letter tiles: tap them in order to spell a word, without a Tamil keyboard. */
  let { word, seed, extra, typed, disabled, set }: { word: string; seed: number; extra: number; typed: string; disabled: boolean; set: (v: string) => void } = $props();
  const tiles = $derived(letterTiles(word, seed, extra));
  function back() {
    const ls = tamilLetters(typed);
    set(ls ? ls.slice(0, -1).join('') : [...typed].slice(0, -1).join(''));
  }
</script>

<div class="letter-tiles" role="group" aria-label={ui('dec.tiles')}>
  {#each tiles as t (t)}
    <button type="button" class="tile" lang="ta" {disabled} onclick={() => set(typed + t)}>{t}</button>
  {/each}
  <button type="button" class="tile tile-tool" {disabled} aria-label={ui('dec.back')} onclick={back}>⌫</button>
  <button type="button" class="tile tile-tool" {disabled} onclick={() => set('')}>{ui('dec.clear')}</button>
</div>

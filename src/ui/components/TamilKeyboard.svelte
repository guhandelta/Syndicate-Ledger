<script lang="ts">
  import { backspace, endsInConsonant, keyboardRows } from '../../engine/tamilLetters';
  import { ui } from '../i18n';

  /**
   * An on-screen Tamil keyboard, so a Tamil answer can be typed without one on the device. Like the phone keyboards,
   * the vowel keys turn into vowel signs once a consonant is typed, and turn back once the letter is made.
   */
  let { typed, disabled, set }: { typed: string; disabled: boolean; set: (v: string) => void } = $props();
  const signs = $derived(endsInConsonant(typed));
  const rows = $derived(keyboardRows(signs));
</script>

<div class="ta-keyboard" class:signs role="group" aria-label={ui('dec.keyboard')} lang="ta">
  {#each rows as row, i}
    <div class="kb-row">
      {#each row as [face, types] (face)}
        <button type="button" class="key" {disabled} onclick={() => set(typed + types)}>{face}</button>
      {/each}
      {#if i === rows.length - 1}
        <button type="button" class="key key-tool" {disabled} aria-label={ui('dec.back')} onclick={() => set(backspace(typed))}>⌫</button>
      {/if}
    </div>
  {/each}
</div>

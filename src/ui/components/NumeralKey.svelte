<script lang="ts">
  import { CREDIT, DEBIT, DITTO } from '../../engine/daybook';
  import { numeralKey, type NumeralForm } from '../../game/tamilNumbers';
  import { ui } from '../i18n';

  /** The key beside an exhibit written the Tamil way: which sign stands for which number, and the clerk's signs. */
  let { form, signs = false }: { form?: NumeralForm; signs?: boolean } = $props();
  const key = $derived(form ? numeralKey(form) : []);
  const marks = $derived(signs ? [{ sign: CREDIT, value: ui('num.in') }, { sign: DEBIT, value: ui('num.out') }, { sign: DITTO, value: ui('num.ditto') }] : []);
</script>

<details class="numeral-key" open>
  <summary>{ui('num.key')}</summary>
  {#if form}
    <p class="numeral-note">{ui(form === 'old' ? 'num.oldNote' : 'num.tamilNote')}</p>
    <ul>
      {#each key as k (k.sign)}<li><span class="sign" lang="ta">{k.sign}</span> = {k.value}</li>{/each}
    </ul>
  {/if}
  {#if signs}
    <p class="numeral-note">{ui('num.signsNote')}</p>
    <ul class="sign-key">
      {#each marks as k (k.sign)}<li><span class="sign" lang="ta">{k.sign}</span> = {k.value}</li>{/each}
    </ul>
  {/if}
</details>

<script lang="ts">
  import { numeralKey, type NumeralForm } from '../../game/tamilNumbers';
  import { ui } from '../i18n';

  /** The key beside an exhibit written in Tamil numbers: which sign stands for which number. */
  let { form }: { form: NumeralForm } = $props();
  const key = $derived(numeralKey(form));
</script>

<details class="numeral-key" open>
  <summary>{ui('num.key')}</summary>
  <p class="numeral-note">{ui(form === 'old' ? 'num.oldNote' : 'num.tamilNote')}</p>
  <ul>
    {#each key as k (k.sign)}<li><span class="sign" lang="ta">{k.sign}</span> = {k.value}</li>{/each}
  </ul>
</details>

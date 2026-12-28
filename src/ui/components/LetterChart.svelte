<script lang="ts">
  import { letterAt, MEI, MEI_EN, PULLI, ROWS, UYIR, UYIR_EN } from '../../engine/tamilLetters';
  import { getLang } from '../../game/lang';
  import { ui } from '../i18n';

  /**
   * The Tamil letter chart the உயிர்மெய் cipher is read from: vowels across (column 0 is the dot), consonants down
   * (row 0 is the vowels alone). In English every row and column also gives its sound in Latin letters.
   */
  const en = getLang() === 'en';
  const rows = Array.from({ length: ROWS }, (_, r) => r);
  const cols = Array.from({ length: UYIR.length + 1 }, (_, c) => c);
</script>

<details class="letter-chart" open>
  <summary>{ui('dec.chart')}</summary>
  <p class="numeral-note">{ui('dec.chartNote')}</p>
  <div class="chart-scroll">
    <table lang="ta">
      <thead>
        <tr>
          <th></th>
          {#each cols as c}
            <th scope="col"><span class="n">{c}</span><span class="h">{c === 0 ? PULLI : UYIR[c - 1]}</span>{#if en}<span class="sound">{c === 0 ? '·' : UYIR_EN[c - 1]}</span>{/if}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as r}
          <tr>
            <th scope="row"><span class="n">{r}</span><span class="h">{r === 0 ? '' : MEI[r - 1]}</span>{#if en}<span class="sound">{r === 0 ? '' : MEI_EN[r - 1]}</span>{/if}</th>
            {#each cols as c}<td>{letterAt(r, c)}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</details>

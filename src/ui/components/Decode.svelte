<script lang="ts">
  import NumeralKey from './NumeralKey.svelte';
  import LetterChart from './LetterChart.svelte';
  import TamilKeyboard from './TamilKeyboard.svelte';
  import { decodeWords } from '../../game/decodeWords';
  import { ui } from '../i18n';
  import { getLang } from '../../game/lang';
  import type { Snippet } from 'svelte';
  import type { Session } from '../session.svelte';

  /**
   * A decode lead: read the exhibits, apply the rule, type the one answer. There are no witnesses to question here.
   */
  /** `actions`: the check and close buttons, drawn on the answer line (beside the box) when the answer is typed. */
  let { session, actions }: { session: Session; actions?: Snippet } = $props();
  const p = $derived(session.decode);
  const lp = $derived(session.lp);
  /** The clerk's day book shows the Tamil accounting signs in Tamil; English words them as in, out and as above. */
  const signs = $derived(getLang() === 'ta' && p.data.variant === 'daybook');
  /** A nonogram is answered by shading its grid; the typed answer is the grid as rows of 1s and 0s. */
  const grid = $derived(p.data.variant === 'nonogram' ? p.data : null);
  const cells = $derived.by(() => {
    if (!grid) return [] as number[][];
    const n = grid.cols.length;
    const typed = (lp.typed ?? '').split(' ');
    return grid.rows.map((_, r) => Array.from({ length: n }, (_, c) => (typed[r]?.[c] === '1' ? 1 : 0)));
  });
  function toggle(r: number, c: number) {
    if (lp.solved) return;
    const next = cells.map((row) => [...row]);
    next[r][c] = next[r][c] ? 0 : 1;
    session.setTyped(next.map((row) => row.join('')).join(' '));
  }
  const wrong = $derived(session.pui.flashWrong && !!lp.typed && session.pui.message === ui('chk.notYet'));
</script>

<div class="decode-wrap">
  {#if session.numerals || signs}<NumeralKey form={session.numerals} {signs} />{/if}
  {#if p.data.variant === 'uyirmei'}<LetterChart />{/if}
  {#each session.decodeExhibits as ex}
    <section class="exhibit" aria-label={ex.title}>
      <h3 class="exhibit-h">{ex.title}</h3>
      <ul class="exhibit-lines">
        {#each ex.lines as line}<li>{line}</li>{/each}
      </ul>
    </section>
  {/each}
  <p class="corridors-note">{decodeWords(p).question}</p>
  {#if grid}
    <table class="nono" aria-label={ui('dec.grid')}>
      <thead>
        <tr>
          <td></td>
          {#each grid.cols as clue, c}<th scope="col" class="nono-clue" aria-label={ui('dec.col', { n: c + 1, clue: clue.join(' ') })}>{#each clue as n}<span>{n}</span>{/each}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each grid.rows as clue, r}
          <tr>
            <th scope="row" class="nono-clue nono-row" aria-label={ui('dec.row', { n: r + 1, clue: clue.join(' ') })}>{clue.join(' ')}</th>
            {#each cells[r] as on, c}
              <td>
                <button type="button" class="nono-cell" class:on class:wrong aria-pressed={on === 1} aria-label={ui('dec.cell', { r: r + 1, c: c + 1 })} disabled={lp.solved} onclick={() => toggle(r, c)}></button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
  <div class="decode-answer">
    <label for="decode-answer-box">{ui('dec.answer')}</label>
    <div class="answer-row">
      <input
        id="decode-answer-box"
        class:wrong
        type="text"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        value={lp.typed ?? ''}
        disabled={lp.solved}
        oninput={(e) => session.setTyped((e.target as HTMLInputElement).value)}
      />
      {#if actions}<div class="answer-actions">{@render actions()}</div>{/if}
    </div>
    {#if p.data.variant === 'uyirmei' || ((p.data.variant === 'kallan' || p.data.variant === 'book') && getLang() === 'ta')}
      <TamilKeyboard typed={lp.typed ?? ''} disabled={!!lp.solved} spaced={p.data.variant === 'book'} set={(v) => session.setTyped(v)} />
    {/if}
  </div>
  {/if}
</div>

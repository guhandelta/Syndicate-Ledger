<script lang="ts">
  import { GAME_NAME, ui, type UiKey } from '../i18n';
  import { getLang } from '../../game/lang';

  /**
   * The game's name, the same in every case and language (Guha, 2026-12-28): நிழல் rises out of the shadow and
   * கணக்கு stands lit over a ledger rule. Under it, a small tag per case: the open one with where it happens and
   * a one-line teaser; the ones to come show only their number and "soon", no hints (Guha, 2026-12-28).
   */
  const [shadow, ledger] = GAME_NAME.split(' ');
  const CASES = [
    { n: '01', open: true },
    { n: '02', open: false },
    { n: '03', open: false },
    { n: '04', open: false },
  ] as const;
  const k = (n: string, part: 'where' | 'line') => `case.${n}.${part}` as UiKey;
</script>

<div class="game-title">
  <h1 class="game-name" lang="ta" aria-label={GAME_NAME}>
    <span class="gn-shadow" data-text={shadow} aria-hidden="true">{shadow}</span>
    <span class="gn-ledger" aria-hidden="true">{ledger}</span>
  </h1>
  <div class="gn-rule" aria-hidden="true"></div>
  {#if getLang() === 'en'}<p class="game-name-en">{ui('title.nameEn')}</p>{/if}
  <ul class="case-tags" aria-label={ui('cases.label')}>
    {#each CASES as c (c.n)}
      <li class="case-tag" class:open={c.open}>
        <span class="ct-head">{ui('cases.case', { n: c.n })}{#if !c.open}<span class="ct-soon">{ui('cases.soon')}</span>{/if}</span>
        {#if c.open}
          <span class="ct-where">{ui(k(c.n, 'where'))}</span>
          <span class="ct-line">{ui(k(c.n, 'line'))}</span>
        {/if}
      </li>
    {/each}
  </ul>
</div>

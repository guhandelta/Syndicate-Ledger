<script lang="ts">
  import { ui } from '../i18n';
  import { PRESET_RULES } from '../../game/presets';
  import { clockOn, hoursWords, mainLeads, puzzleOf, stars, totalHours } from '../../game/state';
  import { caseClosed, partOf, rankAbove } from '../../game/rankStory';
  import { wordStatement } from '../../game/links';
  import type { Session } from '../session.svelte';
  import Scene from './Scene.svelte';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
  const cf = $derived(session.cf);
  const ending = $derived(cf.endings.find((e) => e.id === g.s.endingId)!);
  const st = $derived(stars(g));
  const boss = $derived(cf.cast.find((c) => c.role === 'boss')!);
  /** A full bust uncovers this rank's part of the case and opens the next rank. */
  const part = $derived(g.s.endingId === cf.endings[0].id ? partOf(session.base, g.s.preset) : undefined);
  const next = $derived(rankAbove(g.s.preset));
  /** The handover scene plays after the part is uncovered, so it only follows a full bust. */
  const handover = $derived(part ? session.base.rankStories?.[g.s.preset]?.handover : undefined);
  const closed = $derived(caseClosed(session.base, session.progress));

  /** Every lie in the case, caught or missed, with who the liar was protecting (rule book section 6). */
  const lies = $derived(
    cf.leads.flatMap((lead) => {
      const p = puzzleOf(g, lead.id);
      const caught = g.s.leads[lead.id].solved;
      return p.statements.flatMap((s, i) => {
        if (p.truth[i]) return [];
        const who = session.person(s.speaker);
        const motive =
          who.reliability === 'mistaken'
            ? ui('verdict.mixup', { name: who.name })
            : who.protects
              ? ui('verdict.covering', { name: who.name, other: session.person(who.protects).name })
              : '';
        return [{ key: `${lead.id}-${i}`, caught, who, said: wordStatement(cf, lead, p, s, session.answers, session.tone), motive }];
      });
    }),
  );
</script>

<main class="page verdict">
  <p class="eyebrow">{ui('verdict.eyebrow', { rank: PRESET_RULES[g.s.preset].label })}</p>
  <h1>{session.T(ending.title)}</h1>
  <p class="stars" aria-label={ui('verdict.stars', { n: st })}>{'★'.repeat(st)}{'☆'.repeat(3 - st)}</p>
  <p class="setup">{session.T(ending.text)}</p>
  <p>
    {#if boss.id === g.s.accused}
      {@html ui('verdict.right', { name: boss.name })}
    {:else}
      {@html ui('verdict.wrong', { name: session.person(g.s.accused!).name, boss: boss.name })}
    {/if}
  </p>
  {#if part}
    <section class="case-board" aria-label={ui('verdict.partLabel')}>
      <h2>{ui('verdict.part', { title: session.T(part.title) })}</h2>
      <p>{session.T(part.reveal)}</p>
      {#if closed && session.base.closing}
        <p class="closing"><strong>{session.T(session.base.closing.title)}</strong> {session.T(session.base.closing.text)}</p>
      {:else if next}
        <p>{ui('verdict.nextOpen', { rank: PRESET_RULES[next].label })} {session.T(partOf(session.base, next)!.question)}</p>
      {/if}
    </section>
    {#if handover}<Scene {session} lines={handover.scene} label={ui('verdict.after')} />{/if}
  {/if}
  <h2>{ui('verdict.lies')}</h2>
  <ul class="lie-list">
    {#each lies as l (l.key)}
      <li class={l.caught ? 'caught' : 'missed'}>
        <span class="tag {l.caught ? 'ok' : 'bad'}">{ui(l.caught ? 'verdict.caught' : 'verdict.missed')}</span>
        {@html ui('verdict.said', { name: l.who.name, said: l.said })} {l.motive}
      </li>
    {/each}
  </ul>
  <h2>{ui('verdict.yours')}</h2>
  <ul class="facts">
    <li>{ui('verdict.leads', { n: mainLeads(cf).filter((l) => g.s.leads[l.id].solved).length, total: mainLeads(cf).length })}</li>
    {#if clockOn(g)}<li>{ui('verdict.time', { used: hoursWords(g, g.s.hoursUsed), total: hoursWords(g, totalHours(g)) })}</li>{/if}
    <li>{ui('verdict.hints', { n: g.s.hintsUsed })}</li>
  </ul>
  <div class="page-actions"><button class="btn primary" onclick={session.goTitle}>{ui('verdict.again')}</button></div>
</main>

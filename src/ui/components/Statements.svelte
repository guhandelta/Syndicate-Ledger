<script lang="ts">
  import { hoursShort, rules } from '../../game/state';
  import type { Session } from '../session.svelte';
  import type { Voice } from '../../game/caseTypes';
  import Avatar from './Avatar.svelte';
  import Dialogue from './Dialogue.svelte';

  let { session }: { session: Session } = $props();
  const p = $derived(session.anyPuzzle);
  const lp = $derived(session.lp);
  const r = $derived(rules(session.g));
  const picking = $derived(!!session.pui.pickStatementFor);

  function recoverCost(speaker: string) {
    const ev = session.cf.events.find((e) => e.effect.type === 'removeSpeaker' && e.effect.speaker === speaker);
    return ev && ev.effect.type === 'removeSpeaker' ? ev.effect.recover : { hours: 1, favors: 1 };
  }

  function unverified(i: number) {
    const who = session.person(p.statements[i].speaker);
    return r.flagLiars === 'exact' ? !p.truth[i] : r.flagLiars === 'possible' ? who.reliability !== 'honest' : false;
  }

  const friendly = $derived(session.tone === 'friendly');
  /** Junior and Detective are told where a link clue points; higher ranks work it out. */
  const notesMark = $derived(session.g.s.preset === 'junior' || session.g.s.preset === 'detective');

  /** Before the lead is solved a line sounds the way the person talks (or shifty, once the player calls it a lie). */
  function voiceOf(i: number): Voice {
    if (lp.solved) return p.truth[i] ? (session.person(p.statements[i].speaker).voice ?? 'speech') : 'lying';
    return lp.marks[i] === 'lie' ? 'suspicious' : (session.person(p.statements[i].speaker).voice ?? 'speech');
  }

  function pick(e: Event, i: number) {
    // inside a pickable statement, the mark buttons still work as marks
    if ((e.target as HTMLElement).closest('.mark-btns')) return;
    session.pickStatement(i);
  }
</script>

<ul class="stmts">
  {#each p.statements as s, i}
    {@const who = session.person(s.speaker)}
    {#if lp.missingSpeakers.includes(s.speaker)}
      {@const rec = recoverCost(s.speaker)}
      <li class="stmt missing">
        <Avatar person={who} small />
        <div class="stmt-body">
          <div class="stmt-who">{who.name}</div>
          <p>{who.name} has left town. This statement is lost unless you track them down.</p>
          <button class="btn sm" onclick={() => session.recover(s.speaker)}>Track down ({hoursShort(session.g, rec.hours)} + {rec.favors} favor)</button>
        </div>
      </li>
    {:else}
      {@const m = lp.marks[i]}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <li class="stmt said mark-{m}" class:pickable={picking} onclick={picking ? (e) => pick(e, i) : undefined}>
        <div class="stmt-who">{who.name} {#if unverified(i)}<span class="tag">Unverified</span>{/if} {#if s.via && notesMark}<span class="tag link-tag" title="This clue points back to a puzzle you solved. Open Evidence to look it up.">From your notes</span>{/if}</div>
        <Dialogue person={who} voice={voiceOf(i)} {friendly} size={48}>
          <p>{session.say(s)}</p>
        </Dialogue>
        {#if lp.solved}
          <div class="verdict-tag {p.truth[i] ? 'ok' : 'bad'}">{p.truth[i] ? 'True' : 'Lie'}</div>
        {:else}
          <div class="mark-btns" role="group" aria-label="Your verdict">
            <button class="btn sm" class:on-true={m === 'true'} aria-pressed={m === 'true'} onclick={() => session.mark(i, 'true')}>True</button>
            <button class="btn sm" class:on-lie={m === 'lie'} aria-pressed={m === 'lie'} onclick={() => session.mark(i, 'lie')}>Lie</button>
          </div>
        {/if}
      </li>
    {/if}
  {/each}
  {#each lp.paidTips as tip}
    {@const who = session.person(tip.speaker)}
    <li class="stmt said paid">
      <div class="stmt-who">{who.name} <span class="tag paid-tag">Paid tip</span></div>
      <Dialogue person={who} voice="whisper" {friendly} size={48}>
        <p>{session.describe(tip.claim)}</p>
      </Dialogue>
    </li>
  {/each}
</ul>

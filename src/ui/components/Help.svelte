<script lang="ts">
  import type { Preset } from '../../game/caseTypes';
  import { PRESET_RULES } from '../../game/presets';
  import { clockSteps, endWords, realClock, spanWords } from '../../game/clock';
  import { chainOf, clockOn, leadCost, leadName, leadStatus as stateOf, mainLeads, puzzleOf } from '../../game/state';
  import { t } from '../../game/text';
  import { abilityLabel } from '../puzzleHelpers';
  import type { Session } from '../session.svelte';
  import { ui, uiList } from '../i18n';

  let { session }: { session: Session } = $props();

  type Tab = 'play' | 'rank' | 'case' | 'controls';
  const TABS: [Tab, string][] = (['play', 'rank', 'case', 'controls'] as const).map((id) => [id, ui(`help.tab.${id}` as const)]);

  const g = $derived(session.game);
  const preset = $derived<Preset>(g ? g.s.preset : session.titlePreset);
  const r = $derived(PRESET_RULES[preset]);
  const tone = $derived(r.tone);
  const T = (x: Parameters<typeof t>[0]) => t(x, tone);
  const cf = $derived(session.cf);
  const hours = $derived(clockSteps(cf.clock) + r.extraHours);
  const informant = $derived(cf.cast.find((c) => c.role === 'informant'));
  const allies = $derived(cf.cast.filter((c) => c.role === 'ally'));
  const people = $derived(cf.cast.filter((c) => c.role !== 'ally'));

  const FLAGS = { exact: ui('help.flag.exact'), possible: ui('help.flag.possible'), none: ui('help.flag.none') };
  const MISTAKES = { instant: ui('help.mistakes.instant'), 'on-request': ui('help.mistakes.onRequest'), off: ui('help.mistakes.off') };
  const EVENTS = { hints: ui('help.events.hints'), rumors: ui('help.events.rumors'), 'some-hidden': ui('help.events.hidden') };

  function leadLine(id: string) {
    const lead = cf.leads.find((l) => l.id === id)!;
    const after = chainOf(cf, id)[0].opensAfter.map((a) => T(leadName(cf, a)));
    return after.length ? ui('help.lead.after', { list: uiList(after) }) : ui('help.lead.start');
  }
  function leadStatusText(id: string) {
    if (!g) return '';
    return ui(`help.lead.${stateOf(g, id)}` as const);
  }
  const size = (id: string) => (g ? puzzleOf(g, id).size : r.size);
  function kindLine(id: string) {
    const steps = chainOf(cf, id);
    if (steps.length > 1) return ui('help.kind.chain', { n: steps.length });
    const l = cf.leads.find((x) => x.id === id)!;
    return l.type === 'decode' ? ui('help.kind.decode') : ui(l.type === 'ledger' ? 'help.kind.ledger' : 'help.kind.camera', { n: size(id) });
  }
  const cost = (id: string) => (g ? leadCost(g, chainOf(cf, id)[0].id) : chainOf(cf, id)[0].cost);
  const timed = $derived(r.clock !== 'off');

  let panel: HTMLElement;
  $effect(() => {
    panel?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus();
  });
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      session.helpOpen = false;
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="help-back" role="presentation" onclick={(e) => e.target === e.currentTarget && (session.helpOpen = false)}>
  <div class="help" role="dialog" aria-modal="true" aria-labelledby="help-title" tabindex="-1" bind:this={panel} onkeydown={onKey}>
    <div class="help-head">
      <h2 id="help-title">{ui('help.title', { rank: r.label })}</h2>
      <button class="btn ghost" aria-label={ui('help.close')} onclick={() => (session.helpOpen = false)}>✕</button>
    </div>
    <div class="help-tabs" role="tablist" aria-label={ui('help.topics')}>
      {#each TABS as [id, label]}
        <button role="tab" class="help-tab" aria-selected={session.helpTab === id} onclick={() => (session.helpTab = id)}>{label}</button>
      {/each}
    </div>

    <div class="help-body" role="tabpanel" tabindex="0" aria-label={TABS.find(([id]) => id === session.helpTab)![1]}>
      {#if session.helpTab === 'play'}
        <p>{@html ui('help.play.intro')}</p>
        <ol>
          <li>{@html ui(timed ? 'help.play.pick' : 'help.play.pickFree')}</li>
          <li>{@html ui('help.play.solve')}
            <ul>
              <li>{@html ui(tone === 'friendly' ? 'help.play.ledgerCoins' : 'help.play.ledger')}</li>
              <li>{@html ui('help.play.camera')}</li>
              <li>{@html ui('help.play.timeline')}</li>
              <li>{@html ui('help.play.floor')}</li>
              <li>{@html ui('help.play.network')}</li>
              <li>{@html ui('help.play.code')}</li>
            </ul>
          </li>
          <li>{@html ui('help.play.test')}</li>
          <li>{@html ui('help.play.close')}</li>
          <li>{@html ui(timed ? 'help.play.accuseClock' : 'help.play.accuse', { people: r.accuse.people, tries: r.accuse.tries, hours })}</li>
        </ol>
        <h3>{ui('help.favors.h')}</h3>
        <p>{ui('help.favors', { n: r.startFavors })}</p>
        <ul>
          {#each allies as a (a.id)}<li><strong>{a.name}</strong>: {abilityLabel(a)}</li>{/each}
          {#if informant}<li>{@html timed ? ui('help.informantClock', { name: informant.name.replace(/"/g, ''), hours: spanWords(cf.clock, 1) }) : ui('help.informant', { name: informant.name.replace(/"/g, '') })}</li>{/if}
        </ul>
        <p class="muted">{ui('help.stars')}</p>
        <h3>{ui('help.wall.h')}</h3>
        <p>{@html ui('help.wall')}</p>
        <h3>{ui('help.notebook.h')}</h3>
        <p>{@html ui('help.notebook')}</p>
        <h3>{ui('help.people.h')}</h3>
        <p>{ui('help.people')}</p>
      {:else if session.helpTab === 'rank'}
        <p>{@html ui('help.rank.age', { rank: r.label, age: r.age })} {ui(tone === 'friendly' ? 'help.rank.friendly' : 'help.rank.crime')}</p>
        <table class="help-table">
          <tbody>
            <tr><th scope="row">{ui('help.row.grid')}</th><td>{r.size}×{r.size}</td></tr>
            <tr><th scope="row">{ui('help.row.clock')}</th><td>{timed ? realClock(cf.clock) ? ui('help.clock.real', { span: spanWords(cf.clock, hours), end: endWords(cf.clock, hours) }) : ui('help.clock.old', { hours, days: cf.clock.days ?? '', perDay: cf.clock.hoursPerDay ?? '' }) : ui('help.clock.none')}</td></tr>
            <tr><th scope="row">{ui('help.row.favors')}</th><td>{r.startFavors}</td></tr>
            <tr><th scope="row">{ui('help.row.liars')}</th><td>{FLAGS[r.flagLiars]}{r.liarRange ? ui('help.liarRange') : ''}</td></tr>
            <tr><th scope="row">{ui('help.row.accuse')}</th><td>{ui('help.accuse', { people: r.accuse.people, tries: r.accuse.tries })}</td></tr>
            <tr><th scope="row">{ui('help.row.mistakes')}</th><td>{MISTAKES[r.mistakes]}</td></tr>
            <tr><th scope="row">{ui('help.row.events')}</th><td>{EVENTS[r.events]}</td></tr>
          </tbody>
        </table>
        <h3>{ui('help.think.h')}</h3>
        {#if preset === 'junior'}
          <p>{ui('help.think.junior')}</p>
        {:else if preset === 'detective'}
          <p>{ui('help.think.detective')}</p>
        {:else if preset === 'inspector'}
          <p>{ui('help.think.inspector')}</p>
        {:else}
          <p>{ui('help.think.chief')}</p>
        {/if}
        {#if !g}<p class="muted">{ui('help.otherRank')}</p>{/if}
      {:else if session.helpTab === 'case'}
        <p>{T(cf.setup)}</p>
        <h3>{ui('help.leads.h')}</h3>
        <ol>
          {#each mainLeads(cf) as l (l.id)}
            <li>
              <strong>{T(leadName(cf, l.id))}</strong>: {kindLine(l.id)}, {leadLine(l.id)}{timed ? ui('help.leadCost', { hours: spanWords(cf.clock, cost(l.id)) }) : ''}.
              {#if g}<span class="help-status">{leadStatusText(l.id)}</span>{/if}
            </li>
          {/each}
        </ol>
        {#if timed}
          <h3>{ui('help.clock.h')}</h3>
          <ul>
            {#each cf.events as e (e.id)}
              {#if !(r.events === 'some-hidden' && e.ifFlag)}<li>{T(e.rumor)}</li>{/if}
            {/each}
          </ul>
          {#if r.events === 'some-hidden'}<p class="muted">{ui('help.clock.hidden')}</p>{/if}
          <p>{ui('help.clock.safe')}</p>
        {/if}
        <h3>{ui('help.who.h')}</h3>
        <ul>
          {#each people as c (c.id)}<li><strong>{c.name.replace(/"/g, '')}</strong>: {T(c.blurb)}</li>{/each}
        </ul>
        <h3>{ui('help.end.h')}</h3>
        <ul>
          <li>{ui('help.end.full')}</li>
          <li>{ui('help.end.part')}</li>
          <li>{ui('help.end.wrong')}</li>
        </ul>
      {:else}
        <h3>{ui('help.ctl.lead')}</h3>
        <ul>
          <li>{ui('help.ctl.cell', { n: r.size })}</li>
          <li>{ui('help.ctl.erase')}</li>
          <li>{ui('help.ctl.undo')}</li>
          <li>{ui('help.ctl.mark')}</li>
        </ul>
        <h3>{ui('help.ctl.town')}</h3>
        <ul>
          <li>{ui('help.ctl.walk')}</li>
          <li>{ui('help.ctl.talk')}</li>
          <li>{ui('help.ctl.look')}</li>
          <li>{ui('help.ctl.cam')}</li>
        </ul>
        <h3>{ui('help.ctl.any')}</h3>
        <ul>
          <li>{ui('help.ctl.help')}</li>
          <li>{@html ui('help.ctl.whatNow')}</li>
          <li>{ui('help.ctl.notebook')}</li>
          <li>{ui('help.ctl.home')}</li>
        </ul>
      {/if}
    </div>
  </div>
</div>

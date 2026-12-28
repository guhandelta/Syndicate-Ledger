<script lang="ts">
  import { ui } from '../i18n';
  import { carriedEvidence } from '../../game/rankStory';
  import { PRESET_RULES } from '../../game/presets';
  import { accuseStatus, accusedPeople, clockOn, evidenceLeads, hoursLeft, leadName, rules, triesLeft, trustOf } from '../../game/state';
  import type { Session } from '../session.svelte';
  import { expressionFor } from '../voices';
  import Portrait from './Portrait.svelte';
  import StatusBar from './StatusBar.svelte';
  import { TRUST_LABEL } from './labels';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
  const forced = $derived(clockOn(g) && hoursLeft(g) <= 0);
  const suspects = $derived(session.cf.cast.filter((c) => c.role !== 'ally'));
  const limits = $derived(rules(g).accuse);
  const target = $derived(session.accuseTarget);
  const facts = $derived(evidenceLeads(g));
  const carried = $derived(carriedEvidence(session.base, g.s.preset));
</script>

<StatusBar {session} />
<main class="page">
  {#if target}
    <p class="eyebrow">{ui('accuse.eyebrow')}</p>
    <h1>{ui('accuse.prove', { name: target.name })}</h1>
    <p>{ui('accuse.proveNote', { name: target.name })}</p>
    {#each session.accuseNudges(target) as nudge}<p class="hint-box" role="status">{nudge}</p>{/each}
    {#if facts.length || carried}
      <fieldset class="evidence">
        <legend>{ui('accuse.facts')}</legend>
        {#each facts as lead (lead.id)}
          <label class="evidence-item">
            <input type="checkbox" checked={session.evidence.includes(lead.id)} onchange={() => session.toggleEvidence(lead.id)} />
            <span><strong>{session.T(leadName(session.cf, lead.id))}</strong><br />{session.T(lead.fact)}</span>
          </label>
        {/each}
        {#if carried}
          <label class="evidence-item">
            <input type="checkbox" checked={session.evidence.includes(carried.id)} onchange={() => session.toggleEvidence(carried.id)} />
            <span><strong>{session.T(carried.title)}</strong> <span class="tag">{ui('accuse.fromRank', { rank: PRESET_RULES[carried.from].label })}</span><br />{session.T(carried.fact)}</span>
          </label>
        {/if}
      </fieldset>
    {:else}
      <p class="muted">{ui('accuse.none')}</p>
    {/if}
    <p class="muted">{ui(triesLeft(g) === 1 ? 'accuse.triesOne' : 'accuse.triesMany', { n: triesLeft(g) })}</p>
    <div class="page-actions">
      <button class="btn" onclick={() => session.backToPeople()}>{ui('accuse.back')}</button>
      <button class="btn danger" disabled={!session.evidence.length} onclick={() => session.submitAccuse()}>{ui('accuse.make')}</button>
    </div>
  {:else}
    <h1>{ui('accuse.who')}</h1>
    <p>{forced ? ui('accuse.forced') : ''}{ui('accuse.whoNote')}</p>
    <p class="muted">{ui('accuse.limits', { people: limits.people, tries: limits.tries, n: accusedPeople(g).length })}</p>
    <div class="accuse-grid">
      {#each suspects as c (c.id)}
        {@const trust = trustOf(g, c.id)}
        {@const status = accuseStatus(g, c.id)}
        <button class="accuse-card" disabled={status !== 'ok'} onclick={() => session.pickAccused(c)}>
          <Portrait person={c} expression={expressionFor(trust)} friendly={session.tone === 'friendly'} size={72} /><span class="cast-name">{c.name}</span><span class="trust trust-{trust}">{TRUST_LABEL[trust]}</span>
          <span class="muted accuse-tries">
            {status === 'locked' ? ui('accuse.noTries') : ui(triesLeft(g) === 1 ? 'accuse.cardOne' : 'accuse.cardMany', { n: triesLeft(g) })}
          </span>
        </button>
      {/each}
    </div>
    {#if !forced}
      <div class="page-actions"><button class="btn" onclick={session.goBoard}>{ui(session.hub === 'town' ? 'accuse.backTown' : 'accuse.backBoard')}</button></div>
    {/if}
  {/if}
</main>

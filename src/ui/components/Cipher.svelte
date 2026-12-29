<script lang="ts">
  import { ui } from '../i18n';
  import { decodeMessage, decodeMessageTa, encodeMessageTa, maxDigit } from '../../engine/cipher';
  import { getLang } from '../../game/lang';
  import { cipherPlaces } from '../../game/text';
  import type { Session } from '../session.svelte';

  /**
   * A cipher lead: crack a code. Each place of the code takes one digit, and no digit is used twice.
   * Pick a place, then press a number key; each place also has its own digit picker.
   */
  let { session }: { session: Session } = $props();
  const p = $derived(session.cipher);
  const lp = $derived(session.lp);
  const digits = $derived(lp.digits ?? []);
  const picked = $derived(session.pui.pos);
  const wrong = (k: number) => session.pui.flashWrong && digits[k] !== 0 && digits[k] !== p.code[k];
  const dups = (k: number) => digits[k] !== 0 && digits.filter((d) => d === digits[k]).length > 1;
  const places = $derived(cipherPlaces(session.cf, session.lead, p.size));
  const names = $derived(Array.from({ length: p.size }, (_, k) => places.short(k)));
  const riddle = $derived(session.lead.riddle);
  // a word-cipher lead: the scrambled letters, and what the digits placed so far read back
  // in Tamil the scrap is the lead's Tamil message, moved on by the same code
  const ta = $derived(getLang() === 'ta' && !!session.lead.messageTa);
  const message = $derived(p.message && ta ? { cipher: encodeMessageTa(session.lead.messageTa!, p.code) } : p.message ? { cipher: [...p.message.cipher] } : undefined);
  const reading = $derived(message ? (ta ? decodeMessageTa(message.cipher, digits) : [...decodeMessage(message.cipher.join(''), digits)]) : []);
  const options = $derived(Array.from({ length: maxDigit(p.size) }, (_, i) => i + 1));
</script>

<div class="cipher-wrap">
  <h2 class="moments-h" id="code-h">{ui(riddle ? 'code.riddle' : 'code.code')}</h2>
  {#if riddle}
    <p class="corridors-note">{ui('code.riddleNote', { noun: riddle.noun, max: maxDigit(p.size) })}</p>
  {:else}
    <p class="corridors-note">{ui('code.note', { max: maxDigit(p.size) })}</p>
  {/if}
  {#if message}
    <p class="corridors-note">{ui(ta ? 'code.scrapNoteTa' : 'code.scrapNote')}</p>
    <p class="scrap" aria-label={ui('code.scrap', { text: message.cipher.join(' ') })}>
      {#each message.cipher as ch}<span class="scrap-letter">{ch}</span>{/each}
    </p>
  {/if}
  <ol class="code" aria-labelledby="code-h">
    {#each digits as d, k}
      {@const locked = session.digitLocked(k)}
      <li class="code-slot" class:picked={picked === k} class:wrong={wrong(k)} class:dup={dups(k)}>
        <button class="code-pick" aria-pressed={picked === k} disabled={lp.solved} aria-label={ui(riddle ? 'code.pickWho' : 'code.pickDigit', { name: names[k] })} onclick={() => session.pickPos(k)}>{names[k]}</button>
        {#if locked}
          <span class="code-digit">{d} <span class="tag">{ui('tl.fixed')}</span></span>
        {:else}
          <select aria-label={riddle ? ui('code.whoNumber', { name: names[k], noun: riddle.noun }) : ui('code.digit', { name: names[k] })} value={d} disabled={lp.solved} onchange={(e) => session.placeDigit(k, Number((e.target as HTMLSelectElement).value))}>
            <option value={0}>{ui('code.emptyOpt')}</option>
            {#each options as o}<option value={o}>{o}</option>{/each}
          </select>
        {/if}
        {#if message}<span class="decoded" aria-label={ui('code.letter', { name: names[k], v: reading[k] === '·' ? ui('code.nothingYet') : reading[k] })}>{reading[k]}</span>{/if}
      </li>
    {/each}
  </ol>
  {#if message}<p class="reads" role="status" aria-label={ui('code.readsLabel')}>{ui('code.reads')} <strong>{reading.join('')}</strong></p>{/if}
  {#if digits.some((_, k) => dups(k))}<p class="corridors-note" role="status">{riddle ? ui('code.dupRiddle', { noun: riddle.noun }) : ui('code.dup')}</p>{/if}
</div>

<script lang="ts">
  import { LANG_HINT_KEY, LANG_KEY } from '../../game/lang';

  /**
   * The first time the game opens, in Tamil, a note says where the language is changed, in both languages so an
   * English reader can find the switch too. A language asked for in the link (`?lang=`) counts as chosen.
   */
  const firstVisit = () => {
    try {
      return !localStorage.getItem(LANG_KEY) && !localStorage.getItem(LANG_HINT_KEY) && !new URLSearchParams(location.search).get('lang');
    } catch {
      return false;
    }
  };
  let open = $state(firstVisit());
  let ok: HTMLButtonElement | undefined = $state();
  $effect(() => ok?.focus());
  function close() {
    try {
      localStorage.setItem(LANG_HINT_KEY, '1');
    } catch {
      /* private mode: it shows again next visit */
    }
    open = false;
  }
</script>

{#if open}
  <div class="modal-back">
    <div class="modal lang-hint" role="dialog" aria-modal="true" aria-labelledby="lang-hint-title">
      <h2 id="lang-hint-title" lang="ta">மொழி <span lang="en">· Language</span></h2>
      <p lang="ta">இந்த விளையாட்டு தமிழில் உள்ளது. மொழியை மாற்ற, மேல் மூலையில் உள்ள ⚙ அமைப்புகளைத் திறங்கள். இளம் துப்பறிவாளர் பகுதியை முடிக்கும் வரை மட்டுமே மொழியை மாற்ற முடியும்; அதன் பிறகு முழு வழக்கும் முடியும் வரை அது நிலையாக இருக்கும்.</p>
      <p lang="en">This game is in Tamil. To switch to English, open Settings (⚙) in the top corner. You can change the language only until you finish the Junior part; after that it stays fixed until the whole case is closed.</p>
      <div class="modal-actions">
        <button class="btn primary" bind:this={ok} onclick={close}>சரி · OK</button>
      </div>
    </div>
  </div>
{/if}

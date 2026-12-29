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
      <p lang="ta">இந்த விளையாட்டு தமிழில் உள்ளது. மொழியை மாற்ற, மேல் மூலையில் உள்ள ⚙ அமைப்புகளைத் திறங்கள். எப்போது வேண்டுமானாலும் மாற்றலாம்.</p>
      <p lang="en">This game is in Tamil. To switch to English, open Settings (⚙) in the top corner. You can change it at any time.</p>
      <div class="modal-actions">
        <button class="btn primary" bind:this={ok} onclick={close}>சரி · OK</button>
      </div>
    </div>
  </div>
{/if}

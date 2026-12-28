<script lang="ts">
  import { checkNight, generateNight, nudge, ruleOf, type NightPuzzle, type NightRecord } from '../engine/nightsBooks';
  import { CLERKS, GOODS, HOURS, RANKS, RECORD_NAMES, RECORD_SIDES, ROOMS, describeLine, truthOf } from '../game/nightsBooksText';

  /**
   * The Night's Books, playable prototype. Fill the grid (hours down, clerks across) with rooms, strike the one
   * doctored line, then press Check. Hovering or focusing a line lights up the squares it talks about.
   */
  const params = new URLSearchParams(location.search);
  let size = $state(Number(params.get('size')) || 5);
  let seed = $state(Number(params.get('seed')) || Math.floor(Math.random() * 1e6) + 1);
  let p = $state<NightPuzzle | null>(null);
  let grid = $state<number[][]>([]);
  let marks = $state<number[][]>([]);
  let struck = $state<number | null>(null);
  let sel = $state<[number, number] | null>(null);
  let pencil = $state(false);
  let lit = $state<number[]>([]);
  let clue = $state<number[]>([]);
  let message = $state('');
  let solved = $state(false);
  let nudges = $state(0);
  let checks = $state(0);
  let flashed = $state<[number, number] | null>(null);

  const ROOM_TINTS = ['#bfe0ee', '#e3d3a8', '#c9e2c2', '#eeeeee', '#e8c3a8', '#d6c8ea'];

  function load() {
    p = null;
    message = '';
    setTimeout(() => {
      const night = generateNight({ size, seed });
      grid = night.answer.map((row) => row.map(() => -1));
      marks = night.answer.map((row) => row.map(() => 0));
      struck = null;
      clue = [];
      sel = null;
      solved = false;
      nudges = 0;
      checks = 0;
      p = night;
      try {
        history.replaceState(null, '', `?size=${size}&seed=${seed}`);
      } catch {
        /* some hosts frame the page and refuse address changes; the night number stays on screen */
      }
    }, 20);
  }
  load();

  function newNight(n = size) {
    size = n;
    seed = Math.floor(Math.random() * 1e6) + 1;
    load();
  }

  const recs: NightRecord[] = ['door', 'till', 'slip'];
  const linesOf = (rec: NightRecord) => (p ? p.lines.flatMap((l, i) => (l.rec === rec ? [i] : [])) : []);
  const cellsOf = (i: number) => (p ? ruleOf(p.lines[i], p.size, p.prices).cells : []);
  const litCells = $derived(new Set([...lit, ...clue].flatMap(cellsOf)));

  function put(room: number) {
    if (!sel || solved) return;
    const [h, c] = sel;
    if (pencil && room >= 0) marks[h][c] ^= 1 << room;
    else grid[h][c] = grid[h][c] === room ? -1 : room;
    message = '';
  }

  function strike(i: number) {
    if (solved) return;
    struck = struck === i ? null : i;
    clue = [];
    message = '';
  }

  function check() {
    if (!p) return;
    checks++;
    const r = checkNight(p, grid, struck);
    if (r.solved) {
      solved = true;
      message = `Case closed. The ${RECORD_NAMES[p.lines[p.forged].rec].toLowerCase()} was doctored. ${truthOf(p)}`;
      return;
    }
    const parts: string[] = [];
    if (struck === null) parts.push('No line struck yet: one line in these books is false.');
    else if (!r.forgeryFound) parts.push('The struck line is honest; another one is false.');
    if (r.wrong) parts.push(`${r.wrong} square${r.wrong > 1 ? 's are' : ' is'} wrong.`);
    if (r.empty) parts.push(`${r.empty} square${r.empty > 1 ? 's are' : ' is'} still empty.`);
    message = parts.join(' ');
  }

  function askPartner() {
    if (!p) return;
    nudges++;
    const n = nudge(p, grid, struck);
    if (n.kind === 'clash') {
      clue = n.lines;
      message = 'Forensic Partner: the lit lines are honest, and they fall into two separate groups. Each group, worked through, clashes with the same one line somewhere in the books. Only one line is false.';
    } else if (n.kind === 'square') {
      sel = [n.hour, n.clerk];
      flashed = [n.hour, n.clerk];
      setTimeout(() => (flashed = null), 1600);
      message = `Forensic Partner: look at ${CLERKS[n.clerk]} at ${HOURS[n.hour]}. The honest lines leave one room there.`;
    } else message = 'Forensic Partner: everything you have right is all the lines give. Check your grid.';
  }

  function onKey(e: KeyboardEvent) {
    if (!p || !sel) return;
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (d[e.key]) {
      const [h, c] = sel;
      sel = [Math.min(p.size - 1, Math.max(0, h + d[e.key][0])), Math.min(p.size - 1, Math.max(0, c + d[e.key][1]))];
      (document.querySelector(`[data-sq="${sel[0]}-${sel[1]}"]`) as HTMLElement | null)?.focus();
      e.preventDefault();
    } else if (/^[1-6]$/.test(e.key) && Number(e.key) <= p.size) put(Number(e.key) - 1);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      grid[sel[0]][sel[1]] = -1;
      marks[sel[0]][sel[1]] = 0;
    } else if (e.key === 'p') pencil = !pencil;
  }
  const clash = (h: number, c: number) => {
    const r = grid[h][c];
    return r >= 0 && (grid[h].some((x, j) => j !== c && x === r) || grid.some((row, i) => i !== h && row[c] === r));
  };
</script>

<svelte:window onkeydown={onKey} />

<main class="nb">
  <header>
    <p class="eyebrow">Prototype · not in Case 1 yet</p>
    <h1>The Night's Books</h1>
    <p class="muted">
      The Greybay cold store, one night. Every hour each clerk works one room and each room has one clerk; over the night every clerk works every room once. Each room's till rings
      its own price, so what a clerk rings in an hour is the price of the room they are in. Three records survive. <strong>One line in them was doctored.</strong> Find it and strike it,
      then fill in who was where.
    </p>
    <div class="ranks" role="group" aria-label="Size">
      {#each RANKS as r}
        <button class="btn" class:on={size === r.size} onclick={() => newNight(r.size)}>{r.rank} {r.size}×{r.size}</button>
      {/each}
      <button class="btn" onclick={() => newNight()}>New night</button>
      <span class="muted seed">Night #{seed}</span>
    </div>
  </header>

  {#if !p}
    <p class="loading" role="status">Writing the night's books…</p>
  {:else}
    <div class="board">
      <section class="left">
        <h2>Price board</h2>
        <ul class="prices">
          {#each p.prices as price, r}
            <li><span class="chip" style:background={ROOM_TINTS[r]}>{r + 1}</span> {ROOMS[r]} <span class="muted">({GOODS[r]})</span> <b>${price}k</b></li>
          {/each}
        </ul>

        <h2>Who was where</h2>
        <table class="night" aria-label="Rooms by hour and clerk">
          <thead>
            <tr>
              <th></th>
              {#each Array(p.size) as _, c}<th scope="col">{CLERKS[c]}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each Array(p.size) as _, h}
              <tr>
                <th scope="row">{HOURS[h]}</th>
                {#each Array(p.size) as _, c}
                  {@const r = grid[h][c]}
                  <td>
                    <button
                      class="sq"
                      data-sq="{h}-{c}"
                      class:sel={sel && sel[0] === h && sel[1] === c}
                      class:lit={litCells.has(h * p.size + c)}
                      class:clash={clash(h, c)}
                      class:flash={flashed && flashed[0] === h && flashed[1] === c}
                      style:background={r >= 0 ? ROOM_TINTS[r] : undefined}
                      aria-label="{CLERKS[c]} at {HOURS[h]}: {r >= 0 ? ROOMS[r] : 'empty'}"
                      onclick={() => (sel = [h, c])}
                    >
                      {#if r >= 0}
                        <span class="room">{r + 1}</span>
                      {:else if marks[h][c]}
                        <span class="pm">{#each Array(p.size) as _, k}<i>{marks[h][c] & (1 << k) ? k + 1 : ''}</i>{/each}</span>
                      {/if}
                    </button>
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>

        <div class="pad" role="group" aria-label="Put a room in the chosen square">
          {#each Array(p.size) as _, r}
            <button class="btn chipbtn" style:background={ROOM_TINTS[r]} disabled={!sel || solved} onclick={() => put(r)} title={ROOMS[r]}>{r + 1}</button>
          {/each}
          <button class="btn" disabled={!sel || solved} onclick={() => put(-1)}>Clear</button>
          <button class="btn" class:on={pencil} aria-pressed={pencil} onclick={() => (pencil = !pencil)}>Pencil {pencil ? 'on' : 'off'}</button>
        </div>
        <p class="muted small">Pick a square, then a room (or keys 1–{p.size}; arrows move, P toggles pencil). Red means a room repeats in a row or column.</p>

        <div class="actions">
          <button class="btn primary" onclick={check} disabled={solved}>Check</button>
          <button class="btn" onclick={askPartner} disabled={solved}>Forensic Partner</button>
          <span class="muted small">Checks {checks} · Partner {nudges}</span>
        </div>
        {#if message}<p class="msg" class:win={solved} role="status">{message}</p>{/if}
      </section>

      <section class="right">
        {#each recs as rec}
          <article class="record {rec}">
            <h2>{RECORD_NAMES[rec]}</h2>
            <p class="muted small">{RECORD_SIDES[rec]}{rec === 'till' ? ' ▒ is a smudged digit.' : ''}</p>
            <ol>
              {#each linesOf(rec) as i}
                <li
                  class:struck={struck === i}
                  class:litline={lit.includes(i) || clue.includes(i)}
                  onmouseenter={() => (lit = [i])}
                  onmouseleave={() => (lit = [])}
                >
                  <span class="text">{describeLine(p.lines[i])}</span>
                  <button class="strike" aria-pressed={struck === i} onfocus={() => (lit = [i])} onblur={() => (lit = [])} onclick={() => strike(i)}>
                    {struck === i ? 'Struck' : 'Strike'}
                  </button>
                </li>
              {/each}
            </ol>
          </article>
        {/each}
      </section>
    </div>
  {/if}
</main>

<style>
  .nb { max-width: 1180px; margin: 0 auto; padding: 1rem 1.2rem 3rem; }
  .ranks { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .btn.on { border-color: var(--accent); background: #3a3220; }
  .seed { margin-left: 0.4rem; font-size: 0.9rem; }
  .loading { padding: 3rem 0; text-align: center; }
  .board { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.6rem; margin-top: 0.6rem; }
  @media (max-width: 860px) { .board { grid-template-columns: 1fr; } }
  .prices { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.25rem 1rem; }
  .chip { display: inline-grid; place-items: center; width: 1.6em; height: 1.6em; border-radius: 6px; color: #1a1408; font-weight: 700; }
  .night { border-collapse: separate; border-spacing: 4px; }
  
  .night th { font-size: 0.85rem; max-width: 64px; overflow: hidden; text-overflow: ellipsis; color: var(--muted); font-weight: 600; padding: 0 0.3rem; }
  
  .night th[scope='row'] { text-align: right; white-space: nowrap; }
  .sq { width: 54px; height: 54px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel-2); color: #1a1408; cursor: pointer; padding: 0; position: relative; }
  .sq.sel { outline: 3px solid var(--sel); outline-offset: 1px; }
  .sq.lit { box-shadow: 0 0 0 3px #5aa9e6 inset; }
  .sq.clash { border-color: var(--bad); }
  .sq.clash .room { color: #9a1d10; }
  .sq.flash { animation: flash 0.5s 3; }
  @keyframes flash { 50% { outline: 4px solid #5aa9e6; } }
  .room { font-size: 1.4rem; font-weight: 800; }
  .pm { display: grid; grid-template-columns: repeat(3, 1fr); font-size: 0.68rem; color: var(--muted); padding: 2px; }
  .pm i { font-style: normal; }
  .pad, .actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.8rem; align-items: center; }
  .chipbtn { color: #1a1408; font-weight: 800; min-width: 44px; }
  .primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .small { font-size: 0.85rem; }
  .msg { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem 0.9rem; }
  .msg.win { border-color: var(--ok); }
  .record { background: var(--paper); color: var(--paper-ink); border-radius: var(--radius); padding: 0.6rem 1rem 0.8rem; margin-bottom: 1rem; }
  .record h2 { margin: 0.3rem 0 0; }
  .record .muted { color: #6b604a; }
  .record ol { margin: 0.4rem 0 0; padding-left: 1.4rem; }
  .record li { display: flex; gap: 0.6rem; align-items: center; justify-content: space-between; padding: 0.15rem 0.3rem; border-radius: 6px; }
  .record li.litline, .record li:hover { background: #e3d6b4; }
  .record li.struck .text { text-decoration: line-through 2px #b0281a; color: #7d6f55; }
  .strike { font: inherit; font-size: 0.8rem; border: 1px solid #b9a982; background: transparent; color: var(--paper-ink); border-radius: 6px; padding: 0.2rem 0.6rem; cursor: pointer; min-height: 32px; }
  .strike[aria-pressed='true'] { background: #b0281a; color: #fff; border-color: #b0281a; }
</style>

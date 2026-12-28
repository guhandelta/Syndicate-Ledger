<script lang="ts">
  import { getLang } from '../../game/lang';
  import { leadCode } from '../../game/tamil';
  import { ui, uiList } from '../i18n';
  import { untrack } from 'svelte';
  import type { CastMember, Line, Opinion } from '../../game/caseTypes';
  import { greetingFor, hearOpinion, opinionsOf } from '../../game/talk';
  import { chainOf, clockOn, clockHour, hoursShort, leadCost, leadName, leadStatus, puzzleOf, sailHour, trustOf } from '../../game/state';
  import { FIGURES } from '../../town/figures';
  import { storyHour } from '../../town/looks';
  import { dueShots, objectKind, rumorFor, type Nearby } from '../../town/townLogic';
  import { TownScene, type DoorState } from '../../town/TownScene';
  import type { CameraKind, ClueObject, Door, KeepsakeObject, RumorSpot, Shot } from '../../town/townTypes';
  import { roleLabel } from '../puzzleHelpers';
  import type { Session } from '../session.svelte';
  import { VOICE_STYLE, expressionFor, voiceFor } from '../voices';
  import Dialogue from './Dialogue.svelte';
  import ObjectCloseup from './ObjectCloseup.svelte';
  import RumorCard from './RumorCard.svelte';
  import Satchel from './Satchel.svelte';
  import { sound } from '../audio.svelte';
  import { rules } from '../../game/state';
  import Spoken from './Spoken.svelte';
  import StatusBar from './StatusBar.svelte';
  import { TRUST_LABEL } from './labels';

  let { session }: { session: Session } = $props();
  const g = $derived(session.g);
  const cf = $derived(session.cf);
  const town = $derived(session.town!);

  let canvas: HTMLCanvasElement;
  let scene: TownScene | null = null;
  let failed = $state(false);
  let nearby = $state<Nearby | null>(null);
  let talking = $state<CastMember | null>(null);
  /** The clue object held up for a close look. */
  let looking = $state<ClueObject | null>(null);
  /** The rumor spot the player is overhearing, with what is said there now. */
  let overhearing = $state<{ spot: RumorSpot; rumor: import('../../game/caseTypes').Text } | null>(null);
  /** The satchel of pocketed keepsakes is open. */
  let satchelOpen = $state(false);
  /** The line of the toy the player has just used, shown for a moment. */
  let toyLine = $state('');
  let toyTimer: ReturnType<typeof setTimeout> | undefined;
  /** The opinion the player last asked the person they are talking to for. */
  let asked = $state<Opinion | null>(null);
  let explore = $state<CameraKind>('angled');
  let live = $state(false);
  /** The story shot on screen, if any. */
  let shot = $state<Shot | null>(null);
  let shotTimer: number | undefined;
  /** Longest stretch one frame may take off a shot's time: a stall while a 3D model loads doesn't eat the shot. */
  const SHOT_STEP = 0.1;

  function doorState(d: Door): DoorState {
    if (!d.lead) return 'plain';
    return leadStatus(g, d.lead);
  }

  /** What the town needs to know of the story: which leads are open or solved and which events have fired. */
  const facts = $derived({
    solved: cf.leads.filter((l) => g.s.leads[l.id].solved).map((l) => l.id),
    open: cf.leads.filter((l) => !l.stageOf && leadStatus(g, l.id) !== 'locked').map((l) => l.id),
    firedEvents: [...g.s.firedEvents],
  });
  /**
   * The hour of the day in town. On a time-of-day case clock it is the game clock itself, so the town, the board and the
   * status bar always agree; a case without one keeps the town's own story hour.
   */
  const hour = $derived(clockHour(g) ?? storyHour(town.time, facts));

  /** What a rumor spot says right now (the same rule as the case board's Rumors list), or null when there is nothing to hear. */
  const rumorAt = (spot: RumorSpot) => rumorFor(cf, g.s.firedEvents, rules(g), spot.event);
  /** Objects whose glint dims: clue objects already looked at, and rumor spots with nothing left to hear. */
  const heldKeepsakes = $derived((town.objects ?? []).filter((o): o is KeepsakeObject => o.kind === 'keepsake' && !!g.s.keepsakes?.includes(o.id)));
  const dimmed = $derived([...(g.s.found ?? []), ...(town.objects ?? []).filter((o) => o.kind === 'rumor' && !rumorAt(o)).map((o) => o.id)]);

  /** Payoff changes whose lead is solved, and which of them the player has not seen appear yet. */
  const payoffsOn = $derived((town.payoffs ?? []).filter((p) => p.lead && g.s.leads[p.lead]?.solved));
  const payoffsNew = $derived(payoffsOn.filter((p) => !(g.s.payoffsSeen ?? []).includes(p.id)));
  /** The line of a payoff that has just appeared, shown for a few seconds. */
  let payoffLine = $state('');
  let payoffTimer: number | undefined;

  const leadTitle = (id: string) => session.T(leadName(cf, id));

  /** What pressing E does at a door, in words. */
  function doorPrompt(d: Door): { text: string; can: boolean } {
    if (d.goto === 'board') return { text: ui('town.door.board', { door: d.label }), can: true };
    if (d.goto === 'accuse') return { text: ui('town.door.accuse', { door: d.label }), can: true };
    if (d.goto === 'clock') return { text: ui('town.door.clock', { door: d.label }), can: true };
    const id = d.lead!;
    const state = doorState(d);
    if (state === 'locked') {
      const needs = uiList(chainOf(cf, id)[0].opensAfter.map(leadTitle));
      return { text: ui('town.door.locked', { door: d.label, needs }), can: false };
    }
    if (state === 'solved') return { text: ui('town.door.review', { door: d.label, lead: leadTitle(id) }), can: true };
    if (state === 'started') return { text: ui('town.door.keep', { door: d.label, lead: leadTitle(id) }), can: true };
    return { text: `${ui('town.door.work', { door: d.label, lead: leadTitle(id) })}${clockOn(g) ? ` (${hoursShort(g, leadCost(g, chainOf(cf, id)[0].id))})` : ''}`, can: true };
  }

  const prompt = $derived.by(() => {
    if (!nearby || talking || shot || looking || overhearing || satchelOpen) return null;
    if (nearby.kind === 'object') {
      const o = nearby.object;
      const kind = objectKind(o);
      if (kind === 'keepsake') return { text: ui('town.pocket', { name: o.name }), can: true };
      if (kind === 'toy') return toyLine ? { text: toyLine, can: false } : { text: ui('town.use', { name: o.name }), can: true };
      if (kind === 'rumor') return rumorAt(o as RumorSpot) ? { text: ui('town.listen', { name: o.name }), can: true } : { text: ui('town.heardAll', { name: o.name }), can: false };
      return { text: ui('town.look', { name: o.name }), can: true };
    }
    if (nearby.kind === 'npc') return { text: ui('town.talk', { name: session.person(nearby.npc.cast).name }), can: true };
    return doorPrompt(nearby.door);
  });

  /** Leads this person has statements in, so the player knows where their word matters. */
  function speaksIn(c: CastMember): string[] {
    return cf.leads.filter((l) => !l.stageOf && puzzleOf(g, l.id).statements.some((s) => s.speaker === c.id)).map((l) => `${leadCode(l.id, getLang() === 'ta')} ${leadTitle(l.id)}`);
  }

  function roleLine(c: CastMember): string {
    if (c.role === 'ally') return roleLabel(c);
    // the boss is shown as an ordinary suspect so the town doesn't give the ending away
    return `${roleLabel(c)} · ${TRUST_LABEL[trustOf(g, c.id)]}`;
  }

  function interact() {
    if (shot) return endShot();
    if (talking) return endTalk();
    if (looking) return closeLook();
    if (overhearing) return closeOverhear();
    if (satchelOpen) return;
    if (!nearby || !scene) return;
    if (nearby.kind === 'object') {
      const o = nearby.object;
      const kind = objectKind(o);
      if (kind === 'toy' && o.kind === 'toy') {
        // a toy only makes a sound and a motion; nothing is saved and nothing waits on it
        sound.play(o.cue);
        scene.useToy(o.id);
        toyLine = session.T(o.line);
        clearTimeout(toyTimer);
        toyTimer = setTimeout(() => (toyLine = ''), 2500);
      } else if (o.kind === 'keepsake') {
        // a keepsake goes into the satchel and leaves the street; nothing waits on it
        session.pocket(o);
        sound.play('plink');
      } else if (kind === 'rumor') {
        const rumor = rumorAt(o as RumorSpot);
        if (!rumor) return;
        overhearing = { spot: o as RumorSpot, rumor };
        scene.paused = true;
        scene.clearKeys();
      } else {
        looking = o as ClueObject;
        scene.paused = true;
        scene.clearKeys();
        session.findObject(looking);
      }
      return;
    }
    if (nearby.kind === 'npc') {
      talking = session.person(nearby.npc.cast);
      scene.paused = true;
      scene.clearKeys();
      scene.talkTo(talking.id);
      return;
    }
    const d = nearby.door;
    if (!doorPrompt(d).can) return;
    session.townPose = { ...scene.pose };
    if (d.goto === 'board') session.show('board');
    else if (d.goto === 'accuse') session.goAccuse();
    else if (d.goto === 'clock') session.openClockTower();
    else session.work(d.lead!);
  }

  function closeOverhear() {
    overhearing = null;
    if (scene) scene.paused = false;
  }

  function closeLook() {
    looking = null;
    if (scene) scene.paused = false;
  }

  /** Asks the person you're talking to what they think of someone. */
  function ask(o: Opinion) {
    asked = o;
    hearOpinion(g, talking!.id, o.about);
    session.save();
  }

  /** The face for a line: what the line says, else what the voice asks for, else what the player knows of them. */
  const faceFor = (l: Line, trust: ReturnType<typeof trustOf> | undefined) => l.face ?? (l.voice === 'lying' || l.voice === 'suspicious' ? undefined : expressionFor(trust));

  function endTalk() {
    asked = null;
    talking = null;
    if (!scene) return;
    scene.paused = false;
    scene.talkTo();
  }

  function startShot(next: Shot) {
    if (!scene) return;
    shot = next;
    scene.clearKeys();
    scene.playShot(next);
    // the shot's time counts frames the player saw, so a busy moment can't cut it short
    let left = next.seconds;
    let last = performance.now();
    const tick = (now: number) => {
      left -= Math.min(SHOT_STEP, Math.max(0, now - last) / 1000);
      last = now;
      if (left <= 0) endShot();
      else shotTimer = requestAnimationFrame(tick);
    };
    shotTimer = requestAnimationFrame(tick);
  }

  /** Ends the shot (its time is up, or the player skipped it) and hands the camera back. */
  function endShot() {
    if (shotTimer !== undefined) cancelAnimationFrame(shotTimer);
    shotTimer = undefined;
    if (!shot) return;
    session.seeShot(shot.id);
    shot = null;
    scene?.playShot();
  }

  function switchCamera() {
    if (scene) explore = scene.toggleExplore();
  }

  function openBoard() {
    if (scene) session.townPose = { ...scene.pose };
    session.show('board');
  }

  const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

  function onKeyDown(e: KeyboardEvent) {
    if (session.modals.length || session.helpOpen || !scene || looking || overhearing || satchelOpen) return;
    if (MOVE.has(e.code)) {
      if (!talking && !shot && !looking && !overhearing && !satchelOpen) scene.setKey(e.code, true);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    } else if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
      if (e.repeat) return;
      // Enter and Space on a focused button already click it
      if (e.code !== 'KeyE' && (e.target as HTMLElement).closest('button')) return;
      interact();
      e.preventDefault();
    } else if (e.code === 'Escape' && shot) {
      endShot();
    } else if (shot) {
      return;
    } else if (e.code === 'KeyC') {
      switchCamera();
    } else if (e.code === 'KeyI') {
      satchelOpen = true;
    } else if (e.code === 'KeyB') {
      openBoard();
    } else if (e.code === 'Escape' && talking) {
      endTalk();
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    scene?.setKey(e.code, false);
  }

  // Drag with the left or right mouse button to swing the camera around the detective; the wheel moves it in and out.
  let dragFrom: { x: number; y: number; id: number } | null = $state(null);

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2) return;
    if (!scene?.canLook) return;
    dragFrom = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragFrom || e.pointerId !== dragFrom.id || !scene) return;
    explore = scene.orbitBy(e.clientX - dragFrom.x, e.clientY - dragFrom.y);
    dragFrom = { ...dragFrom, x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e: PointerEvent) {
    if (!dragFrom || e.pointerId !== dragFrom.id) return;
    dragFrom = null;
    canvas.releasePointerCapture?.(e.pointerId);
  }

  $effect(() => {
    // not passive, so the page does not scroll while the wheel zooms
    const onWheel = (e: WheelEvent) => {
      if (!scene?.canLook) return;
      e.preventDefault();
      scene.zoomBy(e.deltaY);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  });

  $effect(() => {
    try {
      scene = new TownScene(canvas, {
        town,
        figures: FIGURES,
        colors: Object.fromEntries(cf.cast.map((c) => [c.id, c.color])),
        friendly: session.tone === 'friendly',
        // read once: the scene eases to later hours itself, and must not be rebuilt as the story moves
        hour: untrack(() => hour),
        pose: session.townPose ?? undefined,
        onNearby: (n) => (nearby = n),
      });
    } catch {
      failed = true;
      return;
    }
    explore = scene.exploreKind;
    live = true;
    const made = scene;
    const onResize = () => made.resize();
    const onBlur = () => made.clearKeys();
    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onBlur);
    return () => {
      session.townPose = { ...made.pose };
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      if (shotTimer !== undefined) cancelAnimationFrame(shotTimer);
      if (payoffTimer !== undefined) cancelAnimationFrame(payoffTimer);
      shot = null;
      live = false;
      made.dispose();
      scene = null;
    };
  });

  // The person you are talking to shows the face of their latest line, in 3D as well as in the bubble.
  const talkFace = $derived.by(() => {
    if (!talking) return null;
    const trust = talking.role === 'ally' ? undefined : trustOf(g, talking.id);
    const line = asked ?? greetingFor(g, talking);
    if (!line) return expressionFor(trust);
    return faceFor(line, trust) ?? VOICE_STYLE[voiceFor(line.voice, trust)].expression ?? 'neutral';
  });

  $effect(() => {
    scene?.setMood(talkFace);
  });

  // Door colours and who is in town follow the game state.
  $effect(() => {
    const view = { payoffs: payoffsOn.map((p) => p.id), pop: payoffsNew.map((p) => p.id), found: dimmed, pocketed: g.s.keepsakes ?? [], doorStates: Object.fromEntries(town.doors.map((d) => [d.id, doorState(d)])), firedEvents: [...g.s.firedEvents], hour, scheduleHour: clockHour(g), sailHour: sailHour(g) };
    scene?.setView(view);
  });

  // What the last solve changed shows a moment after the player arrives, once, with its line.
  $effect(() => {
    if (!live || !payoffsNew.length || shot || talking || looking || overhearing || satchelOpen || session.modals.length) return;
    const fresh = payoffsNew;
    const wait = setTimeout(() => {
      session.seePayoffs(fresh.map((p) => p.id));
      sound.play('stamp');
      payoffLine = fresh.map((p) => session.T(p.caption)).join(' ');
      // the line stays for frames the player saw, so a stall while a 3D model loads can't hide it unread
      if (payoffTimer !== undefined) cancelAnimationFrame(payoffTimer);
      let left = 5;
      let last = performance.now();
      const tick = (now: number) => {
        left -= Math.min(SHOT_STEP, Math.max(0, now - last) / 1000);
        last = now;
        if (left <= 0) payoffLine = '';
        else payoffTimer = requestAnimationFrame(tick);
      };
      payoffTimer = requestAnimationFrame(tick);
    }, scene?.inIntro ? 2600 : 900);
    return () => clearTimeout(wait);
  });

  // A dialog (news, an offer, a closed lead) stops the walk until it is answered.
  $effect(() => {
    if (!scene) return;
    const blocked = session.modals.length > 0 || session.helpOpen;
    if (blocked) scene.clearKeys();
    scene.paused = blocked || !!talking || !!shot || !!looking || !!overhearing || satchelOpen;
  });

  // Story shots: when a moment in the case has come, the camera shows it once, then returns to the player.
  $effect(() => {
    if (!live || shot || talking || looking || overhearing || satchelOpen || session.modals.length) return;
    const next = dueShots(town, facts, g.s.shotsSeen ?? [])[0];
    if (!next) return;
    // let the opening wide shot or a closing dialog finish first
    const wait = setTimeout(() => startShot(next), scene?.inIntro ? 2000 : 350);
    return () => clearTimeout(wait);
  });
</script>

<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} />

<div class="town">
  <StatusBar {session} />
  <div class="town-stage">
    <canvas
      bind:this={canvas}
      class="town-canvas"
      class:dragging={!!dragFrom}
      aria-label="{town.name}: a 3D view you walk around with the keyboard; drag with the mouse to look around, roll the wheel to zoom"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerUp}
      oncontextmenu={(e) => e.preventDefault()}
    ></canvas>

    {#if failed}
      <div class="town-fallback">
        <p>{ui('town.failed')}</p>
        <button class="btn primary" onclick={openBoard}>{ui('town.openBoard')}</button>
      </div>
    {:else if looking}
      <ObjectCloseup {session} object={looking} onclose={closeLook} />
    {:else if satchelOpen}
      <Satchel {session} things={heldKeepsakes} onclose={() => (satchelOpen = false)} />
    {:else if overhearing}
      <RumorCard {session} spot={overhearing.spot} rumor={overhearing.rumor} onclose={closeOverhear} />
    {:else if shot}
      <div class="shot-bar top" aria-hidden="true"></div>
      <div class="shot-bar bottom" role="status">
        <p class="shot-caption">{session.T(shot.caption)}</p>
        <button class="btn sm" onclick={endShot}>{ui('town.skip')} <kbd>E</kbd></button>
      </div>
    {:else}
      <div class="town-top">
        <span class="town-place">{town.name}</span>
        <button class="btn sm" onclick={switchCamera} title={ui('town.camTip')}>{ui(explore === 'behind' ? 'town.camBehind' : 'town.camAngled')} <kbd>C</kbd></button>
        <button class="btn sm" onclick={() => (satchelOpen = true)} title={ui('town.satchelTip')}>{ui('town.satchel', { n: g.s.keepsakes?.length ?? 0 })} <kbd>I</kbd></button>
        <button class="btn sm" onclick={openBoard} title={ui('town.boardTip')}>{ui('town.board')} <kbd>B</kbd></button>
      </div>

      {#if talking}
        {@const trust = talking.role === 'ally' ? undefined : trustOf(g, talking.id)}
        {@const leads = talking.role === 'ally' ? [] : speaksIn(talking)}
        {@const greeting = greetingFor(g, talking)}
        {@const opinions = trust === 'refuses' ? [] : opinionsOf(g, talking)}
        <div class="town-talk" role="dialog" aria-labelledby="talk-name">
          <div class="talk-head">
            <h2 id="talk-name">{talking.name}</h2>
            <p class="talk-role">{roleLine(talking)}</p>
            <p class="talk-blurb muted">{session.T(talking.blurb)}</p>
          </div>
          {#if greeting}
            {@const voice = voiceFor(greeting.voice, trust)}
            <Dialogue person={talking} {voice} expression={faceFor(greeting, trust)} friendly={session.tone === 'friendly'} size={104}>
              <p><Spoken line={session.T(greeting.text)} /></p>
            </Dialogue>
            {#if greeting.tell}<p class="tell">{session.T(greeting.tell)}</p>{/if}
          {/if}
          {#if opinions.length}
            <div class="ask-about" role="group" aria-label={ui('town.askLabel')}>
              <span class="muted">{ui('town.ask')}</span>
              {#each opinions as o (o.about)}
                <button class="btn sm" class:on={asked?.about === o.about} onclick={() => ask(o)}>{session.person(o.about).name}</button>
              {/each}
            </div>
          {/if}
          {#if asked}
            {@const voice = voiceFor(asked.voice, trust)}
            <Dialogue person={talking} {voice} expression={faceFor(asked, trust)} friendly={session.tone === 'friendly'} size={80}>
              <p><Spoken line={session.T(asked.text)} /></p>
            </Dialogue>
            {#if asked.tell}<p class="tell">{session.T(asked.tell)}</p>{/if}
          {/if}
          <Dialogue voice="thought" side="right" size={44}>
            <p>
              {#if talking.role === 'ally'}
                {ui('town.allyThought')}
              {:else if leads.length}
                {ui('town.speaksIn', { list: leads.join(', ') })}
              {:else}
                {ui('town.noStatements')}
              {/if}
            </p>
          </Dialogue>
          <button class="btn primary sm talk-bye" onclick={endTalk}>{ui('town.bye')} <kbd>E</kbd></button>
        </div>
      {:else if prompt}
        <div class="town-prompt" class:locked={!prompt.can} role="status">
          {#if prompt.can}<kbd>E</kbd>{/if}
          <span>{prompt.text}</span>
        </div>
      {/if}

      {#if payoffLine && !prompt && !talking}
        <div class="town-prompt payoff" role="status">{payoffLine}</div>
      {/if}

      <p class="town-help">
        {ui(explore === 'behind' ? 'town.helpBehind' : 'town.helpFree')} {@html ui('town.helpRest')}
      </p>
    {/if}
  </div>
</div>

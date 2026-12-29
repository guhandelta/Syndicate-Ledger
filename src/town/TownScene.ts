import * as THREE from 'three';
import type { Expression } from '../ui/voices';
import { CAST3D, faceOf } from './cast3d';
import { buildingParts, seaLine, type Part } from './buildingStyles';
import { Figure3D } from './figure3d';
import { GlbFigure, meshOf } from './glbFigure';
import { samplerOf } from './glbPixels';
import { frontTop, pieceUrl, SHOPS, shopParts, shopProps, shopSolids, shopWorkers } from './shops';
import { bakeStill, farProp, farPropEligible, harbor, makeProp, placeProp, propSolids, shareParts, SHARED_KINDS, type Made } from './harbor';
import { footprint, seaGeometry, seaHeight, seaMaterial, seaSlope, setBoats, type SeaUniforms } from './sea';
import { Worker } from './workers';
import { quayNoise, reflectInGloss } from './quay';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Detective } from './detective';
import { aperturePanel, PILOT_BUILDING, pilotDockContact, warehouseAperture, warehouseFront } from './pilotArt';
import { DAY, DAY_HOUR, NIGHT, NIGHT_HOUR, easeHour, lookAt, type Look } from './looks';
import { handTurns } from '../game/clock';
import { buildingOpen, cameraPose, forward, nearest, npcPosition, npcPresent, npcSpot, shotFocus, shotPose, step, type Nearby, type Pose } from './townLogic';
import { angledPose, dragOrbit, hidesPlayer, keepOutOfWalls, newOrbit, orbitFromAngled, orbitPose, PIVOT_Y, settleOrbit, townSolids, zoomOrbit, zoomStep, type Orbit, type Solid, type Walk } from './orbit';
import type { Building, CameraKind, Door, Npc, Payoff, Prop, Shot, Town, TownObject, Vec2 } from './townTypes';
import { glbLoader } from './glbLoader';
import { fitModel, modelUrl } from './modelBuilding';
import { ui } from '../ui/i18n';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** How a door's marker is drawn. */
export type DoorState = 'open' | 'started' | 'solved' | 'locked' | 'plain';

export interface TownView {
  doorStates: Record<string, DoorState>;
  /** Payoff changes to show: the ones whose lead is solved. */
  payoffs?: string[];
  /** Of those, the ones the player has not seen yet: they pop in. */
  pop?: string[];
  /** Objects the player has already looked at, and rumor spots with nothing more to hear: their glint dims. */
  found?: string[];
  /** Keepsakes already in the satchel: they are gone from the town. */
  pocketed?: string[];
  firedEvents: string[];
  /** The hour the story has reached; the town's light eases toward it. */
  hour?: number;
  /** The hour of the day on a time-of-day case clock, which decides which shops are open and where people are. Left out, everything is open and everyone is at their usual place. */
  scheduleHour?: number;
  /** The hour of the day the ship sails, marked red on the clock tower's face. */
  sailHour?: number;
}

export interface TownSceneOptions {
  town: Town;
  /** Image URL for each cast member's standing figure. */
  figures: Record<string, string>;
  /** Cast colour, used for the ring under each person. */
  colors: Record<string, string>;
  /** Junior mode: daylight and no rain. */
  friendly: boolean;
  /** The hour of the day the story has reached (see storyHour); the town opens at it. */
  hour?: number;
  pose?: Pose;
  onNearby: (n: Nearby | null) => void;
}

/** Night-time colour of the pier's wooden edge and its daytime colour. */
const EDGE_NIGHT = 0x4a3a2a;
const EDGE_DAY = 0x9a7a52;

/** A colour as a CSS string. */
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

const WALK = 4.6;
const RUN = 7.5;
const TURN = 2.6;
const FIGURE_HEIGHT = 1.85;

const DOOR_COLORS: Record<DoorState, number> = { open: 0xf0c050, started: 0xf0c050, solved: 0x5fae6e, locked: 0x8a4a44, plain: 0x8fb7e8 };

interface Person {
  npc: Npc;
  group: THREE.Group;
  /** Turns and tilts the flat figure toward the camera, about its feet. */
  pivot: THREE.Group;
  /** A flat picture, for someone with no 3D figure yet. */
  figure?: THREE.Mesh;
  /** The 3D figure, when there is one. */
  body?: Figure3D | GlbFigure;
  /** Which way a 3D figure faces (radians; 0 faces south, toward the usual camera). */
  heading: number;
  stride: number;
  walk: number;
  /** Each person's own clock offset, so nobody sways in step. */
  seed: number;
  at: Vec2;
  present: boolean;
  /** Where they stand and walk now: their usual place, or their scheduled one (null when away). */
  spot: Npc | null;
}

/** How close the player must be before people look at them. */
const NOTICE = 6;
/** Where the sun (or the moon) shines from, seen from the spot it lights. */
const SUN: [number, number, number] = [-18, 30, 12];
/** The one soft shadow covers this many metres each way round the detective, in a map this many pixels wide. */
const SHADOW_REACH = 24;
const SHADOW_MAP = 2048;
/** Only what shines brighter than this (in the scene's light, before tone mapping) glows: lamps, the lighthouse, the clock. */
const GLOW_FROM = 1;
/** Past this many metres from the camera a building is drawn as two plain boxes (its body and roof) instead of all its pieces. */
const FAR_BUILDING = 34;
/** Props drop to one box past this distance (see addProp). */
const FAR_PROP = 30;

/** The 3D harbor. It draws what the town file describes and reports who or what the player is next to. */
export class TownScene {
  readonly pose: Pose;
  cameraKind: CameraKind;
  /** Set while a conversation or dialog is open: the player stands still. */
  paused = false;

  private readonly town: Town;
  private readonly opts: TownSceneOptions;
  /** The look of the day right now, and the hour it was made for. */
  private look: Look;
  private hourShown: number;
  private hourTarget: number;
  private readonly lamps: { bulb: THREE.MeshLambertMaterial; light?: THREE.PointLight; pool?: THREE.MeshBasicMaterial }[] = [];
  /** Street props of one kind waiting to be drawn together (see shareParts), while the town is being built. */
  private readonly sharedProps = new Map<string, THREE.Object3D[]>();
  private readonly windows: THREE.MeshLambertMaterial[] = [];
  private readonly cabins: THREE.MeshLambertMaterial[] = [];
  /** Flat pictures of people, tinted by the light. */
  private readonly tints: THREE.MeshBasicMaterial[] = [];
  private hemi!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  /** Draws the scene, then the glow of the brightest lights, then tone maps it for the screen. */
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private streetMat!: THREE.MeshPhysicalMaterial;
  private roomMap!: THREE.Texture;
  private edgeMat!: THREE.MeshLambertMaterial;
  private waterMat!: THREE.MeshPhongMaterial;
  private sea!: SeaUniforms;
  /** Boats on the water, for the foam round their hulls once the town is laid out. */
  private readonly boats: Made[] = [];
  private waterMesh!: THREE.Mesh;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  private readonly camTarget = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private readonly player = new THREE.Group();
  private readonly detective = new Detective();
  private readonly people: Person[] = [];
  private readonly markers = new Map<string, THREE.Mesh>();
  private readonly payoffMarks = new Map<string, { group: THREE.Group; shown: boolean; pop: number }>();
  /** Keepsakes already pocketed: not shown and not reachable. */
  private gone = new Set<string>();
  private readonly objectMarks = new Map<string, { group: THREE.Group; ring: THREE.Mesh; /** Seconds of swing left after a toy was used. */ rung: number }>();
  /** Props that move by themselves: boats on the swell, the crane, gulls, washing on the line. */
  private readonly animated: ((t: number) => void)[] = [];
  /** Things floating out on the sea, each rocking from its own base height. */
  private readonly floaters: { obj: THREE.Object3D; y: number }[] = [];
  /** Foam running in on the quay edge. */
  /** The lighthouse beam, and the lantern it turns with. */
  private beam: { pivot: THREE.Object3D; mat: THREE.MeshBasicMaterial } | null = null;
  private readonly buildings: {
    b: Building;
    mats: THREE.Material[];
    opacity: number;
    /** Its lit windows and glowing pictures, its workers and its CLOSED sign: what changes when it shuts. */
    lit: THREE.MeshLambertMaterial[];
    workers: Worker[];
    closed?: THREE.Object3D;
  }[] = [];
  /** Materials of shops that are closed now: they never glow. */
  private readonly dark = new Set<THREE.Material>();
  private scheduleHour: number | undefined;
  /** The clock tower: its face is drawn again whenever the hour shown moves a little. */
  private tower: { face: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial; drawn: number; sail: number | undefined } | null = null;
  /** The people at work outside the shops, and the points the detective walks round there. */
  private readonly workers: Worker[] = [];
  private readonly shopSolids: Vec2[] = [];
  /** Shop pictures that light up at dusk (windows, the stall's lamp), and things that move by themselves. */
  private readonly shopGlows: THREE.MeshLambertMaterial[] = [];
  private readonly movers: { obj: THREE.Object3D; anim: 'spin' | 'flap'; phase: number }[] = [];
  private readonly textures = new THREE.TextureLoader();
  private rain: THREE.Points | null = null;
  private focus: Vec2 | undefined;
  /** Who the player is talking to, and how they feel about it. */
  private talking: Person | undefined;
  private mood: Expression | null = null;
  private readonly faces = new Map<string, THREE.Texture>();
  /** The prop skins, each loaded once and shared by every prop that wears it, with the materials still waiting. */
  private readonly skins = new Map<string, { tex?: THREE.Texture; waiting: (THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial)[] }>();
  private explore: CameraKind;
  /** The follow camera's swing, tilt and zoom, set with the mouse. */
  private orbit: Orbit;
  /** How far in or out the wheel has moved the over-the-town camera. */
  private angledZoom = 1;
  /** Buildings and the clock tower, which the follow camera stays out of. */
  private readonly solids: Solid[];
  private time = 0;
  private stride = 0;
  private last = 0;
  private raf = 0;
  private lastNearby = '';
  private introLeft = 0;
  private shot: Shot | null = null;
  private shotTime = 0;
  private disposed = false;
  // Useful for same-camera comparisons without a second build or any saved preference.
  private readonly pilotArt = new URLSearchParams(window.location.search).get('townArt') !== 'classic';
  private readonly pilotBuilding?: Building;

  constructor(canvas: HTMLCanvasElement, opts: TownSceneOptions) {
    this.opts = opts;
    this.town = opts.town;
    this.pilotBuilding = this.pilotArt ? this.town.buildings.find((b) => b.id === PILOT_BUILDING && b.trade === 'warehouse') : undefined;
    // Junior's town stays in friendly daylight; the grown-up town follows the story's hour (the dark of night when it has none)
    this.hourShown = this.hourTarget = opts.friendly ? DAY_HOUR : (opts.hour ?? NIGHT_HOUR);
    this.look = lookAt(this.hourShown);
    this.explore = this.town.moments.explore;
    this.orbit = newOrbit(this.town.cameras.behind);
    this.solids = townSolids(this.town);
    this.pose = opts.pose ? { ...opts.pose } : { x: this.town.start.at[0], z: this.town.start.at[1], heading: this.town.start.heading };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    // filmic tone mapping, its exposure set by the hour (looks.ts); one soft shadow from the sun or moon
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // antialiasing on the composed picture costs most of the time in software rendering (no graphics card, as on
    // CI): there the town draws without it, and with a graphics card it keeps smooth edges
    const gl = this.renderer.getContext();
    const card = gl.getExtension('WEBGL_debug_renderer_info');
    const software = /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: software ? 0 : 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0.5, GLOW_FROM);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.scene.background = new THREE.Color(this.look.sky);
    this.scene.fog = new THREE.Fog(this.look.sky, this.look.fogNear, this.look.fogFar);

    this.buildLights();
    harbor.waterline = this.town.waterline;
    this.buildGround();
    for (const b of this.town.buildings) {
      const windowsBefore = this.windows.length;
      const glowsBefore = this.shopGlows.length;
      const workersBefore = this.workers.length;
      // pieces painted alike are merged, so a building takes a few draws instead of one per piece
      const group = bakeStill(this.makeBuilding(b)) as THREE.Group;
      // near, the building is drawn as built; far off, as two boxes in its colours (THREE.LOD switches by distance)
      const lod = new THREE.LOD();
      lod.position.set(b.at[0], 0, b.at[1]);
      group.position.set(0, 0, 0);
      lod.addLevel(group, 0);
      lod.addLevel(this.farBuilding(b), FAR_BUILDING);
      const mats: THREE.Material[] = [];
      lod.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m) {
          m.transparent = true;
          mats.push(m);
        }
      });
      this.scene.add(lod);
      this.addWorkers(b);
      this.buildings.push({
        b,
        mats,
        opacity: 1,
        lit: [...(this.windows.slice(windowsBefore) as THREE.MeshLambertMaterial[]), ...this.shopGlows.slice(glowsBefore)],
        workers: this.workers.slice(workersBefore),
        closed: group.getObjectByName('closed-sign') ?? undefined,
      });
      if (b.model) this.loadModel(b, group, this.buildings[this.buildings.length - 1]);
    }
    this.buildTower();
    for (const p of this.town.props) this.addProp(p);
    // the varnished hulls reflect the room map too
    reflectInGloss(this.scene, this.roomMap, 0.12);
    // lamps, bollards, barrels and crates repeat along the quay: each part is drawn once for all its copies
    for (const copies of this.sharedProps.values()) {
      for (const m of shareParts(copies)) {
        m.castShadow = !(m.material as THREE.Material).transparent;
        this.scene.add(m);
      }
    }
    this.sharedProps.clear();
    setBoats(this.sea, this.boats.map((m) => footprint(m.root, m.hull!.length, m.hull!.beam)));
    for (const d of this.town.doors) this.addMarker(d);
    for (const o of this.town.objects ?? []) this.addObject(o);
    for (const p of this.town.payoffs ?? []) this.addPayoff(p);
    for (const n of this.town.npcs) this.addPerson(n);
    this.buildPlayer();
    if (!opts.friendly && this.town.weather !== 'clear') this.buildRain();
    this.applyLook();

    // First visit opens on the wide shot, then settles on the player.
    if (opts.pose) {
      this.cameraKind = this.explore;
    } else {
      this.cameraKind = this.town.moments.enter;
      this.introLeft = 1.8;
    }
    const start = cameraPose(this.cameraKind, this.town.cameras, this.pose);
    this.camera.position.set(...start.position);
    this.camTarget.set(...start.target);
    this.camera.lookAt(this.camTarget);

    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---------- public controls ----------

  setKey(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clearKeys() {
    this.keys.clear();
  }

  /** Switches between the angled and behind-the-player views while exploring. */
  toggleExplore(): CameraKind {
    this.explore = this.explore === 'behind' ? 'angled' : 'behind';
    if (this.explore === 'behind') this.orbit = newOrbit(this.town.cameras.behind);
    if (!this.focus) this.cameraKind = this.explore;
    this.introLeft = 0;
    return this.explore;
  }

  get exploreKind(): CameraKind {
    return this.explore;
  }

  /** True when the mouse may move the camera: not in a conversation, a story shot or a paused walk. */
  get canLook(): boolean {
    return !this.focus && !this.shot && !this.paused;
  }

  /**
   * A mouse drag of (dx, dy) pixels swings the follow camera around the detective. From the over-the-town view it
   * first switches to the follow camera, looking the same way. Returns the exploring camera now in use.
   */
  orbitBy(dx: number, dy: number): CameraKind {
    if (!this.canLook) return this.explore;
    this.introLeft = 0;
    if (this.explore !== 'behind') {
      this.orbit = orbitFromAngled(this.town.cameras, this.pose.heading, this.angledZoom);
      this.explore = this.cameraKind = 'behind';
    }
    this.orbit = dragOrbit(this.orbit, dx, dy);
    return this.explore;
  }

  /** A wheel roll moves the exploring camera in (negative) or out (positive), within limits. */
  zoomBy(deltaY: number) {
    if (!this.canLook) return;
    this.introLeft = 0;
    if (this.explore === 'behind') this.orbit = zoomOrbit(this.orbit, deltaY);
    else this.angledZoom = zoomStep(this.angledZoom, deltaY);
  }

  /** Moves the camera in on a person for a conversation; call with no one to go back to exploring. */
  talkTo(castId?: string) {
    const person = castId ? this.people.find((p) => p.npc.cast === castId) : undefined;
    this.focus = person?.at;
    if (this.talking !== person) this.talking?.body && this.showMood(this.talking.body, null);
    this.talking = person;
    if (!person) this.mood = null;
    else this.applyMood();
    this.introLeft = 0;
    this.cameraKind = person ? this.town.moments.talk : this.explore;
    // after a conversation the follow camera comes back behind the detective, who has turned to the other person
    if (!person) this.orbit = { ...this.orbit, yaw: 0 };
    if (person) {
      // turn to face them
      this.pose.heading = Math.atan2(person.at[0] - this.pose.x, -(person.at[1] - this.pose.z));
    }
  }

  /** How the person being talked to feels: their face and body language follow it. */
  setMood(mood: Expression | null) {
    this.mood = mood;
    this.applyMood();
  }

  private applyMood() {
    const body = this.talking?.body;
    if (body) this.showMood(body, this.mood);
  }

  /** Puts a feeling on a person's face: a finished 3D model moves its own face, a figure from pictures gets the expression picture. */
  private showMood(body: Figure3D | GlbFigure, mood: Expression | null) {
    if (body instanceof GlbFigure) return body.setExpression(mood);
    const url = mood ? faceOf(this.talking!.npc.cast, mood, this.opts.friendly) : undefined;
    if (!url) return body.setFace(null);
    let tex = this.faces.get(url);
    if (!tex) {
      tex = new THREE.TextureLoader().load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.faces.set(url, tex);
    }
    body.setFace(tex);
  }

  /** Plays a story shot until it is ended with no argument. The caller pauses the walk and times it. */
  playShot(shot?: Shot) {
    this.shot = shot ?? null;
    this.shotTime = 0;
    this.introLeft = 0;
    if (!this.focus) this.cameraKind = this.explore;
  }

  /** True while the opening wide shot is still on screen. */
  get inIntro(): boolean {
    return this.introLeft > 0;
  }

  /** Sets a toy swinging or turning: the sound is the game's, the motion is the scene's. */
  useToy(id: string) {
    const o = this.objectMarks.get(id);
    if (o) o.rung = 1.6;
  }

  setView(view: TownView) {
    for (const [id, mesh] of this.markers) {
      const state = view.doorStates[id] ?? 'plain';
      (mesh.material as THREE.MeshBasicMaterial).color.setHex(DOOR_COLORS[state]);
      mesh.userData.pulse = state === 'open' || state === 'started' || state === 'plain';
    }
    this.gone = new Set(view.pocketed);
    for (const [id, o] of this.objectMarks) {
      (o.ring.material as THREE.MeshBasicMaterial).color.setHex(view.found?.includes(id) ? 0x7a7f86 : 0xf0c050);
      o.group.visible = !this.gone.has(id);
    }
    for (const [id, m] of this.payoffMarks) {
      const on = !!view.payoffs?.includes(id);
      // one that has not been seen yet grows into place; one already seen is simply there
      if (on && !m.shown && view.pop?.includes(id)) {
        m.pop = 0.9;
        m.group.scale.setScalar(0.001);
      }
      m.shown = on;
      m.group.visible = on;
      if (on && !m.pop) m.group.scale.setScalar(1);
    }
    // the time of day decides who is in town and which shops are open (Junior's town has no clock: all open, all at their usual place)
    this.scheduleHour = this.opts.friendly ? undefined : view.scheduleHour;
    for (const p of this.people) {
      p.spot = npcSpot(p.npc, this.scheduleHour);
      p.present = !!p.spot && npcPresent(p.npc, view.firedEvents);
      p.group.visible = p.present;
    }
    this.dark.clear();
    for (const it of this.buildings) {
      const open = buildingOpen(it.b, this.scheduleHour);
      for (const m of it.lit) if (!open) this.dark.add(m);
      for (const w of it.workers) w.root.visible = open;
      if (it.closed) it.closed.visible = !open;
    }
    if (this.tower) this.tower.sail = this.opts.friendly ? undefined : view.sailHour;
    this.applyLook();
    // the light eases toward the story's hour (Junior's stays in daylight)
    if (!this.opts.friendly && view.hour !== undefined) this.hourTarget = view.hour;
  }

  /** How much the figures glow in the light of now: more in the dark, so they stand out against the night. */
  private glow(): number {
    return 0.22 + (0.05 - 0.22) * this.look.daylight;
  }

  /** Paints the town in the light of the hour shown now. */
  private applyLook() {
    const k = (this.look = lookAt(this.hourShown));
    (this.scene.background as THREE.Color).setHex(k.sky);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(k.sky);
    fog.near = k.fogNear;
    fog.far = k.fogFar;
    this.hemi.color.setHex(k.hemiSky);
    this.hemi.groundColor.setHex(k.hemiGround);
    this.hemi.intensity = k.hemi;
    this.sunLight.color.setHex(k.sun);
    this.sunLight.intensity = k.sunPower;
    this.sunLight.shadow.intensity = k.shade;
    this.renderer.toneMappingExposure = k.exposure;
    this.bloom.strength = k.bloom;
    this.bloom.enabled = k.bloom > 0.01;
    // the street is painted in daylight colours; the darker the hour, the more the ground is tinted down
    this.streetMat.color.setRGB(...[16, 8, 0].map((shift) => ((k.ground >> shift) & 255) / ((DAY.ground >> shift) & 255)) as [number, number, number]);
    const edge = new THREE.Color(EDGE_NIGHT).lerp(new THREE.Color(EDGE_DAY), k.daylight);
    this.edgeMat.color.copy(edge);
    this.waterMat.color.setHex(k.water);
    this.sea.uDaylight.value = k.daylight;
    for (const w of this.windows) {
      w.emissive.setHex(k.window);
      w.emissiveIntensity = this.dark.has(w) ? 0 : 1 + (0.25 - 1) * k.daylight;
    }
    for (const c of this.cabins) {
      c.emissive.setHex(k.window);
      c.emissiveIntensity = 0.25 * (1 - k.daylight);
    }
    for (const l of this.lamps) {
      // bright enough at dusk and night to glow (GLOW_FROM)
      l.bulb.emissiveIntensity = 3 + (0.2 - 3) * k.daylight;
      if (l.light) l.light.intensity = k.lamp * 14;
      if (l.pool) l.pool.opacity = 0.1 * Math.min(1, k.lamp / NIGHT.lamp);
    }
    // the clock face is lit from inside after dark: past the glow line, so it shines
    if (this.tower) this.tower.mat.color.setScalar(1 + 1.4 * k.bloom);
    if (this.beam) this.beam.mat.opacity = 0.12 * (1 - k.daylight);
    for (const t of this.tints) t.color.setHex(k.figureTint);
    for (const m of this.shopGlows) m.emissiveIntensity = this.dark.has(m) ? 0 : 0.7 * (1 - k.daylight);
    const glow = this.glow();
    for (const w of this.workers) for (const m of w.materials) m.emissiveIntensity = glow * 0.9;
    for (const p of this.people) {
      if (p.body instanceof GlbFigure) p.body.setGlow(glow);
      else if (p.body) p.body.uniforms.uGlow.value = glow;
    }
  }

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const p of this.people) p.body?.dispose();
    for (const w of this.workers) w.dispose();
    this.detective.dispose();
    for (const t of this.faces.values()) t.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.composer.dispose();
    this.roomMap.dispose();
    this.renderer.dispose();
  }

  // ---------- frame loop ----------

  private frame = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    this.time += dt;
    if (this.hourShown !== this.hourTarget) {
      this.hourShown = easeHour(this.hourShown, this.hourTarget, dt);
      this.applyLook();
    }
    this.drawTower();
    this.update(dt);
    this.followShadow();
    this.composer.render(dt);
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Keeps the shadow's box on the detective, stepping a whole shadow pixel at a time so edges don't crawl as they walk. */
  private followShadow() {
    const px = (2 * SHADOW_REACH) / SHADOW_MAP;
    const x = Math.round(this.pose.x / px) * px;
    const z = Math.round(this.pose.z / px) * px;
    this.sunLight.target.position.set(x, 0, z);
    this.sunLight.position.set(x + SUN[0], SUN[1], z + SUN[2]);
  }

  private held(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  private update(dt: number) {
    // people first, so the player collides with where they are now
    for (const p of this.people) {
      const { at, moving } = npcPosition(p.spot ?? p.npc, this.time);
      if (p.body) {
        this.moveBody(p, at, moving, dt);
        continue;
      }
      p.at = at;
      p.group.position.set(at[0], 0, at[1]);
      p.figure!.position.y = FIGURE_HEIGHT / 2 + (moving ? Math.abs(Math.sin(this.time * 7)) * 0.07 : 0);
      // a flat figure always turns to face the camera, and leans back when seen from above
      const cx = this.camera.position.x - at[0];
      const cz = this.camera.position.z - at[1];
      p.pivot.rotation.y = Math.atan2(cx, cz);
      p.pivot.rotation.x = -Math.min(1, Math.max(0, Math.atan2(this.camera.position.y - 1, Math.hypot(cx, cz)))) * 0.85;
    }

    let moving = false;
    let running = false;
    if (!this.paused) {
      const up = this.held('KeyW', 'ArrowUp');
      const down = this.held('KeyS', 'ArrowDown');
      const left = this.held('KeyA', 'ArrowLeft');
      const right = this.held('KeyD', 'ArrowRight');
      running = this.held('ShiftLeft', 'ShiftRight');
      const speed = running ? RUN : WALK;
      let dx = 0;
      let dz = 0;
      if (this.explore === 'behind') {
        // walking forward turns the detective toward where the mouse pointed the camera; walking back swings it behind
        const walk: Walk = up ? 'forward' : down ? 'back' : 'still';
        const settled = settleOrbit(this.orbit, this.town.cameras.behind, dt, walk);
        this.orbit = settled.orbit;
        this.pose.heading += settled.turn;
        // tank controls: turn with left and right, walk with up and down
        this.pose.heading += ((right ? 1 : 0) - (left ? 1 : 0)) * TURN * dt;
        const go = (up ? 1 : 0) - (down ? 0.6 : 0);
        const [fx, fz] = forward(this.pose.heading);
        dx = fx * go * speed * dt;
        dz = fz * go * speed * dt;
      } else {
        const ix = (right ? 1 : 0) - (left ? 1 : 0);
        const iz = (down ? 1 : 0) - (up ? 1 : 0);
        const len = Math.hypot(ix, iz);
        if (len) {
          dx = (ix / len) * speed * dt;
          dz = (iz / len) * speed * dt;
          const want = Math.atan2(ix, -iz);
          let diff = want - this.pose.heading;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          this.pose.heading += diff * Math.min(1, dt * 12);
        }
      }
      if (dx || dz) {
        if (this.introLeft > 0) this.introLeft = 0;
        const here: Vec2 = [this.pose.x, this.pose.z];
        const next = step(this.town, here, dx, dz, [...this.people.filter((p) => p.present).map((p) => p.at), ...this.shopSolids]);
        moving = Math.hypot(next[0] - here[0], next[1] - here[1]) > 1e-4;
        this.stride += Math.hypot(next[0] - here[0], next[1] - here[1]);
        this.pose.x = next[0];
        this.pose.z = next[1];
      }
    }

    this.player.position.set(this.pose.x, 0, this.pose.z);
    this.player.rotation.y = -this.pose.heading;
    this.detective.update(dt, moving, this.stride, running);

    // camera
    if (this.introLeft > 0) {
      this.introLeft -= dt;
      if (this.introLeft <= 0 && !this.focus) this.cameraKind = this.explore;
    }
    const follow = this.cameraKind === 'behind' && !this.shot;
    const pivot: [number, number, number] = [this.pose.x, PIVOT_Y, this.pose.z];
    let want = follow
      ? orbitPose(this.town.cameras.behind, this.pose, this.orbit)
      : this.cameraKind === 'angled'
        ? angledPose(this.town.cameras.angled, this.pose, this.angledZoom)
        : cameraPose(this.cameraKind, this.town.cameras, this.pose, this.focus);
    if (follow) want = { ...want, position: keepOutOfWalls(pivot, want.position, this.solids) };
    if (this.shot) {
      this.shotTime += dt;
      const who = this.shot.focus.npc;
      want = shotPose(this.shot, shotFocus(this.shot, this.town, who ? this.people.find((p) => p.npc.cast === who)?.at : undefined), this.shotTime);
    }
    const k = 1 - Math.exp(-dt * (this.cameraKind === 'behind' && !this.shot ? 6 : 3.5));
    this.camera.position.lerp(new THREE.Vector3(...want.position), k);
    this.camTarget.lerp(new THREE.Vector3(...want.target), k);
    if (follow) {
      // the eased camera may cut a corner on its way: keep it out of walls too
      this.camera.position.set(...keepOutOfWalls(pivot, [this.camera.position.x, this.camera.position.y, this.camera.position.z], this.solids));
    }
    this.camera.lookAt(this.camTarget);

    // buildings between the camera and the player fade, so they never hide the detective
    const cam: [number, number, number] = [this.camera.position.x, this.camera.position.y, this.camera.position.z];
    for (const [i, it] of this.buildings.entries()) {
      const blocks = follow ? hidesPlayer(cam, [this.pose.x, this.pose.z], this.solids[i]) :
        !this.shot &&
        this.cameraKind !== 'wide' &&
        this.camera.position.z > this.pose.z &&
        it.b.at[1] - it.b.size[1] / 2 > this.pose.z - 0.5 &&
        Math.abs(it.b.at[0] - this.pose.x) < it.b.size[0] / 2 + 7;
      const want = blocks ? 0.16 : 1;
      if (Math.abs(want - it.opacity) > 0.005) {
        it.opacity += (want - it.opacity) * Math.min(1, dt * 6);
        for (const m of it.mats) {
          const glass = m.userData.pilotGlass === true;
          m.opacity = it.opacity * (glass ? 0.16 : 1);
          m.depthWrite = !glass && it.opacity > 0.9;
        }
      }
    }

    // markers, boats, rain
    for (const mesh of this.markers.values()) {
      const s = mesh.userData.pulse ? 1 + Math.sin(this.time * 3) * 0.12 : 1;
      mesh.scale.setScalar(s);
    }
    for (const m of this.payoffMarks.values()) {
      if (m.pop > 0) {
        m.pop = Math.max(0, m.pop - dt);
        const k = 1 - m.pop / 0.9;
        // eases out with a small overshoot
        m.group.scale.setScalar(Math.max(0.001, 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2)));
      }
    }
    for (const o of this.objectMarks.values()) {
      o.ring.scale.setScalar(1 + Math.sin(this.time * 2.4) * 0.1);
      const swing = o.group.userData.swing as THREE.Object3D | undefined;
      if (swing) {
        // a used toy swings or turns, easing to rest
        o.rung = Math.max(0, o.rung - dt);
        const k = o.rung / 1.6;
        if (o.group.userData.spin) swing.rotation.y = k * k * 12;
        else swing.rotation.z = Math.sin((1.6 - o.rung) * 14) * 0.5 * k;
      }
    }
    const wl = this.town.waterline;
    for (const f of this.floaters) {
      // buoys bob on the wave under them and lean with its slope
      const p = f.obj.position;
      p.y = f.y + seaHeight(p.x, p.z, this.time, wl);
      const [dx, dz] = seaSlope(p.x, p.z, this.time, wl);
      f.obj.rotation.set(Math.atan(dz), 0, -Math.atan(dx));
    }
    this.sea.uTime.value = this.time;
    if (this.beam) this.beam.pivot.rotation.y = this.time * 0.8;
    for (const w of this.workers) w.update(this.time);
    for (const m of this.movers) {
      if (m.anim === 'spin') m.obj.rotation.z = -this.time * 5;
      else m.obj.rotation.y = m.phase + Math.sin(this.time * 3.1) * 0.25 + Math.sin(this.time * 7.3) * 0.08;
    }
    for (const move of this.animated) move(this.time);
    if (this.rain) {
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 22 * dt;
        if (y < 0) y += 18;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      this.rain.position.set(this.pose.x, 0, this.pose.z);
    }

    // who or what is within reach
    const near = this.paused
      ? null
      : nearest(this.town, [this.pose.x, this.pose.z], this.people.filter((p) => p.present).map((p) => ({ npc: p.npc, at: p.at })), this.gone);
    const key = near ? (near.kind === 'door' ? `d:${near.door.id}` : near.kind === 'object' ? `o:${near.object.id}` : `n:${near.npc.cast}`) : '';
    if (key !== this.lastNearby) {
      this.lastNearby = key;
      this.opts.onNearby(near);
    }
  }

  /** Walks, turns and animates a 3D person. */
  private moveBody(p: Person, at: Vec2, moving: boolean, dt: number) {
    const dx = at[0] - p.at[0];
    const dz = at[1] - p.at[1];
    const step = Math.hypot(dx, dz);
    p.at = at;
    p.group.position.set(at[0], 0, at[1]);
    const talking = this.talking === p;
    // in a conversation they speak toward the camera, which stands at the detective's shoulder
    const lookAt: Vec2 = talking ? [this.camera.position.x, this.camera.position.z] : [this.pose.x, this.pose.z];
    const toPlayer = Math.atan2(lookAt[0] - at[0], lookAt[1] - at[1]);
    const near = Math.hypot(this.pose.x - at[0], this.pose.z - at[1]) < NOTICE;
    // face where they walk; turn to face you when you talk to them
    let want = p.heading;
    if (moving && step > 1e-5 && !talking) want = Math.atan2(dx, dz);
    else if (talking) want = toPlayer;
    const turn = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading));
    p.heading += turn * Math.min(1, dt * (talking ? 5 : 7));
    p.pivot.rotation.set(0, p.heading, 0);
    if (!talking) p.stride += step;
    p.walk += ((moving && !talking ? 1 : 0) - p.walk) * Math.min(1, dt * 6);
    let look: number | null = null;
    if (talking || near) {
      const rel = Math.atan2(Math.sin(toPlayer - p.heading), Math.cos(toPlayer - p.heading));
      look = Math.abs(rel) < 1.9 ? Math.max(-1.1, Math.min(1.1, rel)) : null;
    }
    const activity = { t: this.time + p.seed, walk: p.walk, stride: p.stride, mood: talking ? this.mood : null, look };
    if (p.body instanceof GlbFigure) p.body.update(dt, activity, talking);
    else p.body!.update(dt, activity);
  }

  // ---------- building the scene ----------

  private lambert(color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation = 0x000000, power = 1) {
    return new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: power, flatShading: true });
  }

  private buildLights() {
    this.hemi = new THREE.HemisphereLight(this.look.hemiSky, this.look.hemiGround, this.look.hemi);
    this.sunLight = new THREE.DirectionalLight(this.look.sun, this.look.sunPower);
    this.sunLight.position.set(...SUN);
    const shadow = this.sunLight.shadow;
    this.sunLight.castShadow = true;
    shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    Object.assign(shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 90 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.0004;
    shadow.normalBias = 0.03;
    shadow.radius = 3;
    this.scene.add(this.hemi, this.sunLight, this.sunLight.target);
  }

  private cobbleTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = hex(DAY.cobble);
    g.fillRect(0, 0, 256, 256);
    // deterministic scatter of stones, so every player sees the same street
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const shade = 0.82 + rnd() * 0.36;
        g.fillStyle = hex(DAY.ground);
        g.globalAlpha = Math.min(1, shade * 0.9);
        const ox = (y % 2) * 16;
        g.beginPath();
        g.roundRect(x * 32 + 3 + ox - 16, y * 32 + 3, 26, 26, 7);
        g.fill();
      }
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildGround() {
    const [minX, minZ, maxX, maxZ] = this.town.bounds;
    const w = maxX - minX + 40;
    const wl = this.town.waterline;
    const depth = maxZ - wl + 20;
    const tex = this.cobbleTexture();
    tex.repeat.set(w / 4, depth / 4);
    // the wet quay: a low roughness and a clear coat, so the street catches the lamps and the sky
    this.streetMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.4, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.15 });
    quayNoise(this.streetMat);
    // a soft room map for the wet surfaces: made once, and set on the glossy materials only (see reflectInGloss)
    this.roomMap = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    this.streetMat.envMap = this.roomMap;
    this.streetMat.envMapIntensity = 0.12;
    const street = new THREE.Mesh(new THREE.BoxGeometry(w, 1, depth), this.streetMat);
    street.receiveShadow = true;
    street.position.set((minX + maxX) / 2, -0.5, wl + depth / 2);
    this.scene.add(street);
    // wooden edge of the pier
    this.edgeMat = this.lambert(EDGE_DAY);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 1.02, 1.6), this.edgeMat);
    edge.receiveShadow = true;
    edge.position.set((minX + maxX) / 2, -0.5, wl + 0.8);
    this.scene.add(edge);
    // the sea: a faceted surface the waves move in the shader (see sea.ts)
    const sea = seaMaterial(this.look.water, wl);
    this.waterMat = sea.mat;
    this.sea = sea.uniforms;
    const cx = (minX + maxX) / 2;
    const water = (this.waterMesh = new THREE.Mesh(seaGeometry(cx - w / 2 - 100, cx + w / 2 + 100, wl, 160), this.waterMat));
    water.frustumCulled = false;
    this.scene.add(water);
    this.buildSea();
    void minZ;
  }

  private signTexture(text: string): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f4ecd8';
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = '#2a2418';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 504, 88);
    g.fillStyle = '#2a2418';
    g.font = "bold 46px 'Courier New', ui-monospace, 'Noto Sans Tamil', monospace";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text.toUpperCase(), 256, 50, 480);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeBuilding(b: Building): THREE.Group {
    const group = new THREE.Group();
    const [w, d] = b.size;
    if (b.model) {
      // a finished 3D model, loaded after the town is up (loadModel); its name board and CLOSED sign stand here already
      this.addNameBoard(group, b);
      this.addClosedSign(group, b);
      group.position.set(b.at[0], 0, b.at[1]);
      return group;
    }
    const shop = b.trade ? SHOPS[b.trade] : undefined;
    if (shop) {
      // a shop is built from its sheet: all four walls as drawn, the roof, awning and sign in 3D, its name over the door
      const pilot = b === this.pilotBuilding;
      // The recess replaces the original solid core, while the image around its door remains.
      const shell = shopParts(b, shop).slice(pilot ? 1 : 0);
      const aperture = pilot ? warehouseAperture(b, shop, frontTop(b, shop)) : null;
      const frontage = aperture ? pieceUrl(shop.trade, 'front') : undefined;
      for (const part of [...shell, ...shopProps(b)]) {
        if (aperture && frontage && part.shape === 'panel' && part.tex === frontage) {
          group.add(this.panelMesh(part, aperturePanel(part.size[0], part.size[1], aperture.left, aperture.right, aperture.top)));
        } else group.add(this.partMesh(part));
      }
      if (pilot) {
        const front = warehouseFront(b, shop, frontTop(b, shop));
        group.add(front.group);
        this.windows.push(front.light);
      }
      const face = b.doorSide === 'south' ? 1 : -1;
      const boardW = Math.min(w - 1.6, 3.0);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(boardW, 0.46), new THREE.MeshBasicMaterial({ map: this.signTexture(b.name) }));
      // over a gable-ended front the board hangs under the eaves, so the gable's own picture shows above it; over a flat
      // roof it clears the highest step of the parapet, so a crest drawn there (Crane Shipping's hook) stays in sight
      const top = shop.roof.kind === 'flat' ? shop.walls.front.h * (w / shop.width) : frontTop(b, shop);
      board.position.set(0, top + (shop.roof.kind === 'ridge' ? -0.32 : 0.3), (d / 2 + 0.42) * face);
      if (face < 0) board.rotation.y = Math.PI;
      group.add(board);
      this.addClosedSign(group, b);
      group.position.set(b.at[0], 0, b.at[1]);
      return group;
    }
    for (const part of buildingParts(b)) group.add(this.partMesh(part));

    const face = b.doorSide === 'south' ? 1 : -1;
    const wallZ = (d / 2) * face;
    const front = new THREE.Group();
    front.position.z = wallZ + 0.03 * face;
    if (face < 0) front.rotation.y = Math.PI;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.12), this.lambert(0x1c1410));
    door.position.y = 1.2;
    front.add(door);
    for (const x of [-w / 2 + 1.5, w / 2 - 1.5]) {
      const lit = this.lambert(0x2a2418, this.look.window, 1);
      this.windows.push(lit);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.08), lit);
      win.position.set(x, 2, 0);
      front.add(win);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 1, 4.6), 0.82), new THREE.MeshBasicMaterial({ map: this.signTexture(b.name) }));
    sign.position.set(0, Math.min(b.height - 0.55, 3.2), 0.08);
    front.add(sign);
    group.add(front);
    this.addClosedSign(group, b);
    group.position.set(b.at[0], 0, b.at[1]);
    return group;
  }

  /**
   * Loads a building's finished 3D model into its near view, fitted to its footprint. Its materials then fade when it
   * hides the detective and glow a little at dusk, like the pictures of the shops built from sheets.
   */
  private loadModel(b: Building, near: THREE.Object3D, it: (typeof this.buildings)[number]) {
    const url = modelUrl(b.model!);
    if (!url) return;
    glbLoader().load(url, (gltf) => {
      if (this.disposed) return;
      const mats = fitModel(gltf.scene, b);
      const open = buildingOpen(b, this.scheduleHour);
      for (const m of mats) {
        m.transparent = true;
        m.opacity = it.opacity;
        m.depthWrite = it.opacity > 0.9;
        if (!open) this.dark.add(m);
        m.emissiveIntensity = this.dark.has(m) ? 0 : 0.7 * (1 - this.look.daylight);
      }
      it.mats.push(...mats);
      it.lit.push(...mats);
      this.shopGlows.push(...mats);
      near.add(gltf.scene.userData.holder as THREE.Object3D);
    });
  }

  /** A building from a distance: its body and roof as two plain boxes in the colours it is built in. */
  private farBuilding(b: Building): THREE.Group {
    const [w, d] = b.size;
    const far = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, b.height, d), this.lambert(Number.parseInt(b.color.slice(1), 16)));
    body.position.y = b.height / 2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.3, d + 0.2), this.lambert(Number.parseInt(b.roof.slice(1), 16)));
    roof.position.y = b.height + 0.15;
    far.add(body, roof);
    return far;
  }

  /** The clock tower on its building: a stone shaft with a lit face on every side, its hands the game clock. */
  private buildTower() {
    const on = this.town.tower && this.town.buildings.find((b) => b.id === this.town.tower!.on);
    if (!on) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const face = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const group = new THREE.Group();
    const stone = this.lambert(0x8a8478);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.3, 8.2, 2.3), stone);
    shaft.position.y = on.height + 3.4;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.2, 4), this.lambert(0x47444a));
    cap.rotation.y = Math.PI / 4;
    cap.position.y = on.height + 8.5 + 1.1;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.1, 5), this.lambert(0x2a2a2e));
    spire.position.y = on.height + 8.5 + 2.7;
    group.add(shaft, cap, spire);
    const y = on.height + 6.6;
    for (const [rot, x, z] of [[0, 0, 1.17], [Math.PI, 0, -1.17], [Math.PI / 2, 1.17, 0], [-Math.PI / 2, -1.17, 0]] as const) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), mat);
      plane.position.set(x, y, z);
      plane.rotation.y = rot;
      group.add(plane);
    }
    group.position.set(on.at[0], 0, on.at[1] - on.size[1] / 2 + 1.4);
    this.scene.add(group);
    this.tower = { face, tex, mat, drawn: Number.NaN, sail: undefined };
    this.drawTower();
  }

  /** Draws the tower's face for the hour shown, brighter at night so it reads as lit, with the sailing hour marked in red. */
  private drawTower() {
    const t = this.tower;
    if (!t) return;
    const hour = this.hourShown;
    const key = Math.round(hour * 24) + (t.sail ?? -1) * 1000;
    if (key === t.drawn) return;
    t.drawn = key;
    const g = t.face;
    const night = 1 - this.look.daylight;
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = night > 0.5 ? '#f4e2a8' : '#efe6d2';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#2a2a2e';
    g.lineWidth = 10;
    g.strokeRect(5, 5, 246, 246);
    const at = (turn: number, r: number): [number, number] => [128 + Math.sin(turn * Math.PI * 2) * r, 128 - Math.cos(turn * Math.PI * 2) * r];
    g.lineCap = 'round';
    g.strokeStyle = '#2a2a2e';
    g.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const [x1, y1] = at(i / 12, 104);
      const [x2, y2] = at(i / 12, 118);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    if (t.sail !== undefined) {
      g.strokeStyle = '#c0332b';
      g.lineWidth = 14;
      const [x1, y1] = at((t.sail % 12) / 12, 96);
      const [x2, y2] = at((t.sail % 12) / 12, 122);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    const hands = handTurns(hour);
    g.strokeStyle = '#1c1c20';
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(...at(hands.hour, 62));
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(...at(hands.minute, 100));
    g.stroke();
    t.tex.needsUpdate = true;
  }

  /** The name board over a modelled building's door, in the language of the game, like the boards on the shops. */
  private addNameBoard(group: THREE.Group, b: Building) {
    const [w, d] = b.size;
    const face = b.doorSide === 'south' ? 1 : -1;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 1.6, 3.0), 0.46), new THREE.MeshBasicMaterial({ map: this.signTexture(b.name) }));
    board.position.set(0, Math.min(b.height - 0.7, 3.0), (d / 2 + 0.3) * face);
    if (face < 0) board.rotation.y = Math.PI;
    group.add(board);
  }

  /** A small CLOSED sign on the front of a building that keeps hours; it shows only while the building is shut. */
  private addClosedSign(group: THREE.Group, b: Building) {
    if (!b.hours) return;
    const face = b.doorSide === 'south' ? 1 : -1;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.52), new THREE.MeshBasicMaterial({ map: this.signTexture(ui('town.closed')) }));
    sign.name = 'closed-sign';
    sign.position.set(0, 1.9, (b.size[1] / 2 + 0.55) * face);
    if (face < 0) sign.rotation.y = Math.PI;
    sign.visible = false;
    group.add(sign);
  }

  /** One piece of a building or of the sea line as a mesh. */
  private partMesh(part: Part): THREE.Object3D {
    const [sx, sy, sz] = part.size;
    if (part.shape === 'panel') return this.panelMesh(part);
    const mat = part.glow ? this.lambert(0x2a2418, this.look.window, 1) : this.lambert(part.color);
    if (part.glow) this.windows.push(mat as THREE.MeshLambertMaterial);
    let mesh: THREE.Mesh;
    let rise = 0;
    if (part.shape === 'ball') {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat);
      const tall = sy || sx * 2;
      mesh.scale.set(sx, tall / 2, sx);
      rise = tall / 2;
    } else if (part.shape === 'ring') {
      mesh = new THREE.Mesh(new THREE.TorusGeometry(sx, sy, 5, 18), mat);
      rise = sx + sy;
    } else if (part.shape === 'box') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      rise = sy / 2;
    } else if (part.shape === 'hip') {
      mesh = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), mat);
      mesh.rotation.y = Math.PI / 4;
      mesh.scale.set(sx / 2 / Math.SQRT1_2, sy, sz / 2 / Math.SQRT1_2);
      rise = sy / 2;
    } else if (part.shape === 'gable') {
      const tri = new THREE.Shape([new THREE.Vector2(-sz / 2, 0), new THREE.Vector2(sz / 2, 0), new THREE.Vector2(0, sy)]);
      const geo = new THREE.ExtrudeGeometry(tri, { depth: sx, bevelEnabled: false });
      geo.translate(0, 0, -sx / 2);
      geo.rotateY(Math.PI / 2);
      mesh = new THREE.Mesh(geo, mat);
    } else if (part.shape === 'dome') {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(sx, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    } else {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(sx, sx, sy, 10), mat);
      rise = sy / 2;
    }
    mesh.position.set(part.at[0], part.at[1] + rise, part.at[2]);
    this.turnPart(mesh, part);
    return (mesh.userData.wrapper as THREE.Object3D | undefined) ?? mesh;
  }

  /** Leans and turns a piece about its own middle, and sets it moving if it moves by itself. */
  private turnPart(mesh: THREE.Object3D, part: Part) {
    if (part.tilt || part.turn) {
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y += part.turn ?? 0;
      mesh.rotation.x += part.tilt ?? 0;
    }
    if (part.anim) {
      // spin and flap act on a wrapper, so the piece keeps its own lean and turn
      const pivot = new THREE.Group();
      pivot.position.copy(mesh.position);
      pivot.rotation.copy(mesh.rotation);
      mesh.position.set(part.anim === 'flap' ? part.size[0] / 2 : 0, 0, 0);
      mesh.rotation.set(0, 0, 0);
      if (part.anim === 'flap') pivot.position.x -= (part.size[0] / 2) * Math.cos(pivot.rotation.y);
      pivot.add(mesh);
      pivot.userData.moves = true;
      this.movers.push({ obj: pivot, anim: part.anim, phase: pivot.rotation.y });
      mesh.userData.wrapper = pivot;
    }
  }

  /** A picture cut from a shop's sheet: a wall, a roof slope, an awning or a sign. It glows a little at dusk, with its lit windows. */
  private panelMesh(part: Part, geometry?: THREE.BufferGeometry): THREE.Object3D {
    const [w, h] = part.size;
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: part.edge === 'soft',
      alphaTest: part.edge === 'cut' ? 0.5 : part.edge === 'soft' ? 0.01 : 0,
      side: part.twoSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (part.glow) {
      mat.emissive.setHex(part.glowTint ?? 0xffd9a0);
      mat.emissiveIntensity = 0.7 * (1 - this.look.daylight);
      this.shopGlows.push(mat);
    }
    if (part.tex) {
      // the picture arrives later: pieces that share it may be merged (bakeStill), so the material says which it waits for
      mat.userData.tex = part.tex;
      this.textures.load(part.tex, (tex) => {
        if (this.disposed) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        // walls are mostly seen at a slant along the street and the quay: more filtering keeps them sharp there
        tex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
        mat.map = tex;
        if (part.glow) mat.emissiveMap = tex;
        mat.needsUpdate = true;
      });
    }
    const mesh = new THREE.Mesh(geometry ?? new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(part.at[0], part.at[1] + h / 2, part.at[2]);
    this.turnPart(mesh, part);
    return mesh;
  }

  /** The people at work outside a shop. */
  private addWorkers(b: Building) {
    for (const spot of shopWorkers(b)) {
      const w = new Worker(spot.action, spot.outfit, this.workers.length * 1.7);
      w.root.position.set(spot.at[0], 0, spot.at[1]);
      w.root.rotation.y = spot.heading;
      for (const m of w.materials) m.emissive.copy(m.color);
      this.workers.push(w);
      this.scene.add(w.root);
    }
    this.shopSolids.push(...shopSolids(b));
  }

  /** A breakwater with a lighthouse, ships standing off the harbour and buoys in the channel. */
  private buildSea() {
    const wl = this.town.waterline;
    for (const t of seaLine(this.town.bounds, wl)) {
      const g = new THREE.Group();
      g.position.set(t.at[0], 0, t.at[1]);
      if (t.kind === 'breakwater') {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 2.4), this.lambert(0x6b6f72));
        wall.position.y = -0.1;
        g.add(wall);
      } else if (t.kind === 'lighthouse') {
        // the Greybay lighthouse on its rock off the end of the breakwater
        g.position.x += 14;
        const made = makeProp('lighthouse');
        this.addMade(made);
        g.add(made.root);
        // a long pale beam that turns at night
        const mat = new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 40, 12, 1, true), mat);
        cone.rotation.z = Math.PI / 2;
        cone.position.x = 20;
        const pivot = new THREE.Group();
        pivot.position.set(...made.beamAt!);
        pivot.add(cone);
        g.add(pivot);
        this.beam = { pivot, mat };
      } else if (t.kind === 'ship') {
        // cargo boats standing off the harbour, rocking on the swell
        const made = makeProp('cargo', t.phase);
        this.addMade(made);
        const k = t.scale * 0.75;
        made.root.scale.setScalar(k);
        // the boat floats at the water's height whatever its size
        made.root.position.y = 0.55 * (k - 1);
        made.root.rotation.y = Math.PI * (0.05 + t.phase * 0.02);
        g.add(made.root);
        this.boats.push(made);
      } else {
        const buoy = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 8), this.lambert(0xc23a2a));
        buoy.position.y = 0.35;
        const topMat = this.lambert(0x2a2418, 0xffb45a, 1.2);
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), topMat);
        top.position.y = 1.05;
        g.add(buoy, top);
        this.floaters.push({ obj: g, y: -0.4 });
      }
      this.scene.add(g);
    }
  }

  /** A prop from the town file, built from Guha's harbor art (see harbor.ts). */
  private addProp(p: Prop) {
    const made = placeProp(p);
    const contact = this.pilotBuilding && pilotDockContact(p, this.pilotBuilding);
    if (contact) made.root.add(contact);
    else if (SHARED_KINDS.includes(p.kind) && !made.update) this.sharedProps.set(p.kind, [...(this.sharedProps.get(p.kind) ?? []), made.root]);
    this.addMade(made);
    if (made.hull) this.boats.push(made);
    this.shopSolids.push(...propSolids(p));
    // far off, a still prop is one box; the LOD keeps the built prop's place and turn
    let home: THREE.Object3D = made.root;
    if (farPropEligible(p.kind, made, !!contact)) {
      const at = made.root.position.clone();
      const turn = made.root.rotation.clone();
      made.root.position.set(0, 0, 0);
      made.root.rotation.set(0, 0, 0);
      home = new THREE.LOD();
      home.position.copy(at);
      home.rotation.copy(turn);
      (home as THREE.LOD).addLevel(made.root, 0);
      (home as THREE.LOD).addLevel(farProp(made), FAR_PROP);
    }
    if (made.lantern) {
      const lamp: (typeof this.lamps)[number] = { bulb: made.lantern.mat };
      this.lamps.push(lamp);
      // Junior's town is always daylight: its lamps never need a light. The grown-up town keeps them all, so the lamp count never changes as the day does.
      if (!this.opts.friendly) {
        const light = new THREE.PointLight(0xffa850, this.look.lamp * 14, 17, 1.6);
        lamp.light = light;
        light.position.y = made.lantern.y - 0.2;
        made.root.add(light);
        // warm pool on the wet street
        lamp.pool = new THREE.MeshBasicMaterial({ color: 0xffa850, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false });
        const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), lamp.pool);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.03;
        made.root.add(pool);
      }
    }
    this.scene.add(home);
  }

  /** Lights a built prop with the hour, loads the pictures it wears and sets it moving. */
  private addMade(made: Made) {
    // props cast the one soft shadow on the ground; see-through glows and pools don't
    made.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(mesh.material as THREE.Material).transparent) mesh.castShadow = true;
    });
    this.windows.push(...made.windows);
    this.cabins.push(...made.cabins);
    if (made.update) this.animated.push(made.update);
    for (const pic of made.pictures) {
      this.textures.load(pic.url, (tex) => {
        if (this.disposed) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        pic.mat.map = tex;
        pic.mat.needsUpdate = true;
      });
    }
    for (const pic of made.skins) this.wearSkin(pic.mat, pic.url);
  }

  /** Lays a prop skin on a material: the picture repeats along the part, sharp at a glance along the street. */
  private wearSkin(mat: THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial, url: string) {
    let skin = this.skins.get(url);
    if (!skin) {
      const entry: { tex?: THREE.Texture; waiting: (THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial)[] } = { waiting: [] };
      skin = entry;
      this.skins.set(url, entry);
      this.textures.load(url, (tex) => {
        if (this.disposed) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        entry.tex = tex;
        for (const m of entry.waiting.splice(0)) this.putSkin(m, tex);
      });
    }
    if (skin.tex) this.putSkin(mat, skin.tex);
    else skin.waiting.push(mat);
  }

  private putSkin(mat: THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial, tex: THREE.Texture) {
    mat.map = tex;
    mat.needsUpdate = true;
  }

  private addMarker(d: Door) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.85, 28),
      new THREE.MeshBasicMaterial({ color: DOOR_COLORS.plain, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(d.at[0], 0.04, d.at[1]);
    this.scene.add(ring);
    this.markers.set(d.id, ring);
  }

  /** A payoff change: a police seal, a lit lantern or police tape beside a lead door. Hidden until its lead is solved. */
  private addPayoff(p: Payoff) {
    if (!p.at) return;
    const group = new THREE.Group();
    const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      group.add(m);
    };
    if (p.look === 'seal') {
      add(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), lambert(0x3b2f26), 0, 0.65);
      add(new THREE.BoxGeometry(0.6, 0.4, 0.05), lambert(0xe6dcc0), 0, 1.2);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16), lambert(0xb02a2a));
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0, 1.2, 0.04);
      group.add(disc);
    } else if (p.look === 'lantern') {
      add(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), lambert(0x2a2a2e), 0, 0.75);
      add(new THREE.BoxGeometry(0.28, 0.34, 0.28), new THREE.MeshBasicMaterial({ color: 0xffd36a }), 0, 1.65);
      add(new THREE.BoxGeometry(0.34, 0.06, 0.34), lambert(0x2a2a2e), 0, 1.86);
    } else {
      for (const x of [-0.8, 0.8]) add(new THREE.CylinderGeometry(0.04, 0.04, 1, 8), lambert(0x3b2f26), x, 0.5);
      add(new THREE.BoxGeometry(1.7, 0.12, 0.02), lambert(0xf0c81e), 0, 0.85);
      add(new THREE.BoxGeometry(1.7, 0.12, 0.02), lambert(0xf0c81e), 0, 0.6);
    }
    group.position.set(p.at[0], 0, p.at[1]);
    group.visible = false;
    this.scene.add(group);
    this.payoffMarks.set(p.id, { group, shown: false, pop: 0 });
  }

  /** A clue object: a small stand-in model on the ground with a gold glint ring, until it gets a real 3D model. */
  private addObject(o: TownObject) {
    const group = new THREE.Group();
    const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
    const look = o.kind === 'rumor' ? 'rumor' : o.look;
    const part = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(geo, lambert(color));
      m.position.set(x, y, z);
      group.add(m);
      return m;
    };
    if (look === 'cashbox') {
      part(new THREE.BoxGeometry(0.5, 0.28, 0.34), 0x6b5a3a, 0, 0.14);
      part(new THREE.BoxGeometry(0.52, 0.06, 0.36), 0x9a9a92, 0, 0.25);
    } else if (look === 'tag') {
      part(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), 0x4a4a48, 0, 0.15);
      part(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16), 0xb8b0a0, 0, 0.3);
    } else if (look === 'ledger') {
      part(new THREE.BoxGeometry(0.42, 0.07, 0.3), 0x4a2f2a, 0, 0.05);
      part(new THREE.BoxGeometry(0.38, 0.05, 0.27), 0xe6dcc0, 0, 0.08);
    } else if (look === 'bell') {
      // a ship's bell on a post: the bell hangs from a crossbar and swings when rung
      part(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), 0x3b2f26, 0, 0.75);
      part(new THREE.BoxGeometry(0.7, 0.06, 0.06), 0x3b2f26, 0, 1.45);
      const swing = new THREE.Group();
      swing.position.set(0, 1.42, 0);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 0.3, 14), lambert(0xc59a3a));
      bell.position.y = -0.2;
      swing.add(bell);
      group.add(swing);
      group.userData.swing = swing;
    } else if (look === 'winch') {
      part(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 12), 0x55504a, 0, 0.25);
      const arm = new THREE.Group();
      arm.position.y = 0.55;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.06), lambert(0x8a7a5a));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), lambert(0xb04a3a));
      knob.position.x = 0.4;
      arm.add(bar, knob);
      group.add(arm);
      group.userData.swing = arm;
      group.userData.spin = true;
    } else if (look === 'jar') {
      part(new THREE.CylinderGeometry(0.16, 0.14, 0.34, 14), 0xa8c4cc, 0, 0.17);
      part(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14), 0x7a5a2a, 0, 0.36);
    } else if (look === 'feather') {
      part(new THREE.BoxGeometry(0.5, 0.012, 0.09), 0xe9e6dc, 0, 0.02).rotation.y = 0.5;
      part(new THREE.BoxGeometry(0.5, 0.016, 0.012), 0x8a8478, 0, 0.03).rotation.y = 0.5;
    } else if (look === 'button') {
      part(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 16), 0xc2873a, 0, 0.02);
      part(new THREE.CylinderGeometry(0.05, 0.05, 0.034, 12), 0xf0d9a0, 0, 0.025);
    } else if (look === 'whistle') {
      part(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), 0xc59a3a, 0, 0.05).rotation.z = Math.PI / 2;
      part(new THREE.SphereGeometry(0.07, 10, 8), 0xc59a3a, 0.11, 0.06);
    } else if (look === 'postcard') {
      part(new THREE.BoxGeometry(0.3, 0.015, 0.2), 0xf1ecd8, 0, 0.012).rotation.y = -0.3;
      part(new THREE.BoxGeometry(0.26, 0.017, 0.12), 0x7aa7bd, 0, 0.014).rotation.y = -0.3;
    } else {
      // a rumor spot: two people standing close, talking low
      part(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 10), 0x4d5a6b, -0.22, 0.45);
      part(new THREE.SphereGeometry(0.14, 10, 10), 0xc9a27e, -0.22, 1.0);
      part(new THREE.CylinderGeometry(0.16, 0.2, 0.85, 10), 0x6b4d4d, 0.22, 0.425);
      part(new THREE.SphereGeometry(0.14, 10, 10), 0xb98f6a, 0.22, 0.95);
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.55, 24),
      new THREE.MeshBasicMaterial({ color: 0xf0c050, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);
    group.position.set(o.at[0], 0, o.at[1]);
    this.scene.add(group);
    this.objectMarks.set(o.id, { group, ring, rung: 0 });
  }

  private addPerson(npc: Npc) {
    const group = new THREE.Group();
    const seed = this.people.length * 7.3;
    const made = CAST3D[npc.cast];
    if (made) {
      const body = new Figure3D(made.rig, null, { seed, glow: this.glow() });
      body.root.visible = false;
      new THREE.TextureLoader().load(made.atlas, (tex) => {
        if (this.disposed) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        body.setAtlas(tex);
        body.root.visible = true;
      });
      const pivot = new THREE.Group();
      pivot.add(body.root);
      group.add(this.groundMarks(npc), pivot);
      group.position.set(npc.at[0], 0, npc.at[1]);
      this.scene.add(group);
      const person: Person = { npc, group, pivot, body, heading: 0, stride: 0, walk: 0, seed, at: npc.at, present: true, spot: npc };
      this.people.push(person);
      // a finished 3D model takes over from the figure made from pictures once it has loaded
      if (made.glb) {
        glbLoader().load(made.glb, (gltf) => {
          const mesh = meshOf(gltf.scene);
          if (this.disposed || !mesh) return;
          const fresh = new GlbFigure(mesh, { height: made.rig.height, skirt: made.rig.skirt, face: made.rig.face, ...made.fit, meenaPilot: Boolean(this.pilotBuilding && npc.cast === 'meena'), hair: samplerOf((mesh.material as THREE.MeshStandardMaterial).map), seed, glow: this.glow(), clips: gltf.animations });
          pivot.remove(body.root);
          body.dispose();
          pivot.add(fresh.root);
          person.body = fresh;
          if (this.talking === person) this.applyMood();
        });
      }
      return;
    }
    const mat = new THREE.MeshBasicMaterial({ color: this.look.figureTint, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    const figure = new THREE.Mesh(new THREE.PlaneGeometry(1, FIGURE_HEIGHT), mat);
    figure.position.y = FIGURE_HEIGHT / 2;
    const url = this.opts.figures[npc.cast];
    if (url) {
      this.tints.push(mat);
      new THREE.TextureLoader().load(url, (tex) => {
        if (this.disposed) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        mat.map = tex;
        mat.needsUpdate = true;
        figure.scale.x = (tex.image.width / tex.image.height) * FIGURE_HEIGHT;
      });
    } else {
      mat.color.set(this.opts.colors[npc.cast] ?? '#888888');
      figure.scale.x = 0.6;
    }
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.add(figure);
    group.add(this.groundMarks(npc), pivot);
    group.position.set(npc.at[0], 0, npc.at[1]);
    this.scene.add(group);
    this.people.push({ npc, group, pivot, figure, heading: 0, stride: 0, walk: 0, seed, at: npc.at, present: true, spot: npc });
  }

  /** The shadow under a person and the ring in their own colour, the same one their grid column uses. */
  private groundMarks(npc: Npc): THREE.Group {
    const marks = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.6, 24),
      new THREE.MeshBasicMaterial({ color: this.opts.colors[npc.cast] ?? '#ffffff', side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    marks.add(shadow, ring);
    return marks;
  }

  /** The detective: a low-poly Tamil man in a trench coat, with a notebook (see detective.ts). */
  private buildPlayer() {
    this.player.add(this.detective.root);
    this.scene.add(this.player);
  }

  private buildRain() {
    const n = 1400;
    const pos = new Float32Array(n * 3);
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rnd() - 0.5) * 50;
      pos[i * 3 + 1] = rnd() * 18;
      pos[i * 3 + 2] = (rnd() - 0.5) * 50;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9fb6d8, size: 0.07, transparent: true, opacity: 0.6, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }
}

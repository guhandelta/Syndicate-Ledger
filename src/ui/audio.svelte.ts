import { busLevel, DEFAULT_SOUND, parseSettings, voicesFor, type Bus, type Cue, type SoundSettings } from './cues';
import { MUSIC, noteHz, nextPluck, type Mood } from './mood';

const KEY = 'syndicate-ledger-sound';

/**
 * Browser sound player. It makes every cue with the Web Audio API (no files), starts only after the
 * player's first click or key press (browsers block sound before one), and does nothing when audio is
 * missing or blocked, so the game always works muted. A cue is played by name (src/ui/cues.ts).
 */
class Sound {
  settings = $state<SoundSettings>({ ...DEFAULT_SOUND });
  private ctx: AudioContext | null = null;
  private buses: Partial<Record<Bus, GainNode>> = {};
  private noise: AudioBuffer | null = null;
  private mood: Mood | null = null;
  private bed: { sea?: GainNode; rain?: GainNode; drone?: GainNode; roots: OscillatorNode[] } = { roots: [] };
  private timer: ReturnType<typeof setInterval> | undefined;
  private nextNote = 0;
  private nextTick = 0;
  private nextGull = 0;
  private degree = 2;

  constructor() {
    try {
      this.settings = parseSettings(localStorage.getItem(KEY));
    } catch {
      // storage can be blocked; the defaults stand
    }
    if (typeof window !== 'undefined') {
      const unlock = () => this.unlock();
      for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { once: true, capture: true });
      // a tab nobody is looking at makes no sound and uses no processor time
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        void (document.hidden ? this.ctx.suspend() : this.ctx.resume());
      });
    }
  }

  /** Creates the audio context once, on the player's first action. */
  unlock() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      for (const bus of ['music', 'effects', 'ambience'] as const) {
        const g = ctx.createGain();
        g.connect(ctx.destination);
        this.buses[bus] = g;
      }
      const len = Math.floor(ctx.sampleRate * 0.5);
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
      this.startBed();
      this.timer = setInterval(() => this.tick(), 200);
    } catch {
      this.ctx = null;
      this.stop();
    }
  }

  private stop() {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** What the music and the sound bed should do now. Cross-fades over a few seconds. */
  setMood(m: Mood) {
    this.mood = m;
    this.applyMood();
  }

  /** A looping noise source through a filter, into a gain the mood controls. */
  private loopNoise(type: BiquadFilterType, freq: number, bus: GainNode): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const layer = ctx.createGain();
    layer.gain.value = 0;
    src.connect(filter);
    filter.connect(layer);
    layer.connect(bus);
    src.start();
    return layer;
  }

  private startBed() {
    const ctx = this.ctx!;
    const ambience = this.buses.ambience!;
    const music = this.buses.music!;
    this.bed.sea = this.loopNoise('lowpass', 500, ambience);
    this.bed.rain = this.loopNoise('highpass', 2200, ambience);
    // the sea breathes: a slow swell on its loudness
    const swell = ctx.createOscillator();
    const depth = ctx.createGain();
    swell.frequency.value = 0.11;
    depth.gain.value = 0.25;
    swell.connect(depth);
    depth.connect(this.bed.sea.gain);
    swell.start();
    // the drone: the root and the fifth, a little apart so they shimmer
    const drone = ctx.createGain();
    drone.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 900;
    drone.connect(low);
    low.connect(music);
    for (const [ratio, detune] of [[1, -4], [1.5, 5], [0.5, 0]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.detune.value = detune;
      o.frequency.value = 220 * ratio;
      (o as OscillatorNode & { ratio?: number }).ratio = ratio;
      o.connect(drone);
      o.start();
      this.bed.roots.push(o);
    }
    this.bed.drone = drone;
    this.applyMood();
  }

  private applyMood() {
    const ctx = this.ctx;
    const m = this.mood;
    if (!ctx || !m || !this.bed.sea) return;
    const t = ctx.currentTime;
    const p = MUSIC[m.music];
    const glide = (param: AudioParam, v: number, k = 1.2) => param.setTargetAtTime(v, t, k);
    glide(this.bed.sea.gain, m.bed.sea * 0.5);
    glide(this.bed.rain!.gain, m.bed.rain * 0.22);
    glide(this.bed.drone!.gain, p.drone * 0.5);
    for (const o of this.bed.roots) glide(o.frequency, p.root * ((o as OscillatorNode & { ratio?: number }).ratio ?? 1), 1.5);
  }

  /** Runs every 200 ms: schedules the next plucked note, the ticking and a gull when each is due. */
  private tick() {
    const ctx = this.ctx;
    const m = this.mood;
    if (!ctx || !m || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now > this.nextNote && busLevel(this.settings, 'music') > 0) {
      const p = MUSIC[m.music];
      const n = nextPluck(Math.random, p, this.degree, m.bright);
      this.degree = n.degree;
      this.pluck(noteHz(p.root, n.degree, n.octave + 1), p.notes);
      this.nextNote = now + n.wait;
    }
    if (m.pressure && now > this.nextTick && busLevel(this.settings, 'music') > 0) {
      this.click();
      this.nextTick = now + 1;
    }
    if (m.bed.gulls > 0 && now > this.nextGull && busLevel(this.settings, 'ambience') > 0) {
      if (this.nextGull) this.gull(m.bed.gulls);
      this.nextGull = now + 6 + Math.random() * 9;
    }
  }

  /** A soft plucked string: a short bright attack that rings down. */
  private pluck(hz: number, level: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.22 * level, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.setValueAtTime(hz * 6, t);
    tone.frequency.exponentialRampToValueAtTime(hz * 1.5, t + 1.2);
    o.connect(tone);
    tone.connect(amp);
    amp.connect(this.buses.music!);
    o.start(t);
    o.stop(t + 2.3);
  }

  /** The pressure tick: a very short dry click. */
  private click() {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.12, t + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f);
    f.connect(amp);
    amp.connect(this.buses.music!);
    src.start(t);
    src.stop(t + 0.06);
  }

  /** A distant gull: two falling calls with a wobble. */
  private gull(level: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const o = ctx.createOscillator();
    o.type = 'sine';
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    for (const [k, at] of [[0, 0], [1, 0.32]] as const) {
      const s = t + at;
      o.frequency.setValueAtTime(1900 - k * 150, s);
      o.frequency.exponentialRampToValueAtTime(1100, s + 0.26);
      amp.gain.setValueAtTime(0.0001, s);
      amp.gain.exponentialRampToValueAtTime(0.05 * level, s + 0.04);
      amp.gain.exponentialRampToValueAtTime(0.0001, s + 0.28);
    }
    const vib = ctx.createOscillator();
    const vd = ctx.createGain();
    vib.frequency.value = 38;
    vd.gain.value = 60;
    vib.connect(vd);
    vd.connect(o.frequency);
    o.connect(amp);
    amp.connect(this.buses.ambience!);
    o.start(t);
    vib.start(t);
    o.stop(t + 0.7);
    vib.stop(t + 0.7);
  }

  private apply() {
    for (const [bus, node] of Object.entries(this.buses)) node!.gain.value = busLevel(this.settings, bus as Bus);
  }

  private save() {
    this.apply();
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      // not saved; it still works this visit
    }
  }

  setVolume(bus: Bus, v: number) {
    this.settings[bus] = Math.min(1, Math.max(0, v));
    this.save();
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.save();
  }

  /** Switches the background music on or off. The sound bed and effects are left as they are. */
  toggleMusic() {
    this.settings.musicOn = !this.settings.musicOn;
    this.save();
  }

  /** Plays a cue by name. `step` picks a higher note for the chime. */
  play(cue: Cue, step = 1) {
    const ctx = this.ctx;
    const out = this.buses.effects;
    if (!ctx || !out || this.settings.muted || this.settings.effects <= 0) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime;
    // a little variation so repeated sounds do not grate
    const detune = 1 + (Math.random() - 0.5) * 0.06;
    for (const v of voicesFor(cue, step)) {
      const at = t0 + v.at;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(v.gain, at + 0.005);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + v.dur);
      amp.connect(out);
      if (v.kind === 'tone') {
        const osc = ctx.createOscillator();
        osc.type = v.wave ?? 'sine';
        osc.frequency.setValueAtTime(v.from! * detune, at);
        osc.frequency.exponentialRampToValueAtTime(v.to! * detune, at + v.dur);
        osc.connect(amp);
        osc.start(at);
        osc.stop(at + v.dur + 0.02);
      } else {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = (v.band ?? 2000) * detune;
        src.connect(filter);
        filter.connect(amp);
        src.start(at);
        src.stop(at + v.dur + 0.02);
      }
    }
  }
}

export const sound = new Sound();

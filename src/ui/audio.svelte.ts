import { busLevel, DEFAULT_SOUND, parseSettings, voicesFor, type Bus, type Cue, type SoundSettings } from './cues';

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

  constructor() {
    try {
      this.settings = parseSettings(localStorage.getItem(KEY));
    } catch {
      // storage can be blocked; the defaults stand
    }
    if (typeof window !== 'undefined') {
      const unlock = () => this.unlock();
      for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { once: true, capture: true });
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
    } catch {
      this.ctx = null;
    }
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

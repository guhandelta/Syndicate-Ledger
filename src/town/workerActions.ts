/**
 * What the shop workers do, as poses over time. Pure numbers, no drawing: the town turns a pose into joint angles.
 * Every action is a loop: the pose at t and at t + its period are the same.
 */

export const ACTIONS = ['pour', 'sip', 'repair', 'gut', 'arrange', 'pin', 'mend', 'sew', 'pump', 'measure', 'press', 'coil'] as const;
export type Action = (typeof ACTIONS)[number];

/** Seconds each action takes before it starts again. */
export const PERIOD: Record<Action, number> = { pour: 3, sip: 6, repair: 2, gut: 1.1, arrange: 4.5, pin: 3.2, mend: 1.4, sew: 2.2, pump: 1.2, measure: 5, press: 2.4, coil: 1.8 };

/** How a worker holds themselves (radians, and 0 to 1 amounts). Arms: fwd raises the arm forward, side swings it out, elbow bends the forearm up. */
export interface Pose {
  armL: { fwd: number; side: number; elbow: number };
  armR: { fwd: number; side: number; elbow: number };
  /** Forward bend at the waist, and a turn of the shoulders (positive turns to the worker's left). */
  lean: number;
  twist: number;
  /** Head turn (positive to their left) and nod (positive looks down). */
  yaw: number;
  pitch: number;
  /** How they are set: standing, sitting on a stool or squatting by their work. */
  stance: 'stand' | 'sit' | 'squat';
  /** The action's own moment, 0 to 1: how far the tea is poured, whether a flower is in hand, and so on. */
  beat: number;
}

/** A smooth rise and fall from 0 to 1 and back over [from, to] of a period; 0 outside it. */
export function bump(u: number, from: number, to: number): number {
  if (u <= from || u >= to) return 0;
  return Math.sin(((u - from) / (to - from)) * Math.PI);
}

const TAU = Math.PI * 2;

/** The pose of a worker doing `action`, `t` seconds in. `seed` keeps neighbours out of step. */
export function workerPose(action: Action, t: number, seed = 0): Pose {
  const p = PERIOD[action];
  const tt = t + seed;
  // 0..1 through this loop
  const u = (((tt / p) % 1) + 1) % 1;
  const wave = Math.sin(u * TAU);
  // a slow look about and a breath, both on whole loops of the action so the pose still repeats with it
  const breath = 0.015 * Math.sin(u * TAU * 2);
  const look = 0.18 * Math.sin(u * TAU + seed);
  const base: Pose = {
    armL: { fwd: 0.1, side: 0.08, elbow: 0.15 },
    armR: { fwd: 0.1, side: 0.08, elbow: 0.15 },
    lean: breath,
    twist: 0,
    yaw: look,
    pitch: 0.1,
    stance: 'stand',
    beat: 0,
  };
  switch (action) {
    case 'pour': {
      // pulling the tea: the kettle hand rises high and the stream stretches down into the tumbler, then back
      const up = 0.5 - 0.5 * Math.cos(u * TAU);
      return { ...base, armR: { fwd: 0.9 + 1.5 * up, side: 0.15, elbow: 0.5 - 0.35 * up }, armL: { fwd: 0.75, side: -0.05, elbow: 1.0 }, pitch: 0.25 - 0.15 * up, yaw: 0, beat: up };
    }
    case 'sip': {
      const k = bump(u, 0.2, 0.45);
      return { ...base, stance: 'sit', armR: { fwd: 0.45 + 0.65 * k, side: 0.1, elbow: 0.9 + 1.2 * k }, armL: { fwd: 0.55, side: 0.05, elbow: 0.6 }, pitch: 0.05 - 0.25 * k, beat: k };
    }
    case 'repair':
      // squatting by the spinning wheel, turning a spoke key round and round
      return {
        ...base,
        stance: 'squat',
        armR: { fwd: 1.25 + 0.25 * wave, side: 0.15 + 0.12 * Math.cos(u * TAU), elbow: 0.7 },
        armL: { fwd: 1.3, side: -0.05, elbow: 0.35 },
        lean: 0.25 + breath,
        pitch: 0.3,
        yaw: 0.1 * wave,
        beat: u,
      };
    case 'gut': {
      // a quick cut down, a slower lift back
      const cut = u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7;
      return { ...base, lean: 0.3 + breath, armL: { fwd: 0.95, side: -0.1, elbow: 0.9 }, armR: { fwd: 1.35 - 0.6 * cut, side: 0.1, elbow: 1.5 - 0.8 * cut }, pitch: 0.45, yaw: 0, beat: cut };
    }
    case 'arrange': {
      // bend to the bucket at the side, lift a stem, set it on the table in front
      const reach = bump(u, 0, 0.4);
      const place = bump(u, 0.45, 0.85);
      return {
        ...base,
        lean: 0.6 * reach + 0.15 * place + breath,
        twist: 0.55 * reach,
        armR: { fwd: 0.35 + 0.5 * reach + 0.9 * place, side: 0.25 * reach, elbow: 0.3 + 0.3 * place },
        armL: { fwd: 0.35, side: 0.05, elbow: 0.6 },
        yaw: 0.35 * reach,
        pitch: 0.35 + 0.2 * reach,
        beat: u > 0.22 && u < 0.72 ? 1 : 0,
      };
    }
    case 'pin': {
      // reaching up to the board and pressing a pin home, papers held to the chest
      const press = bump(u, 0.35, 0.6);
      return { ...base, armR: { fwd: 2.35 + 0.2 * press, side: 0.1, elbow: 0.35 - 0.25 * press }, armL: { fwd: 0.55, side: 0.02, elbow: 1.55 }, pitch: -0.35, yaw: 0.1 * wave, beat: press };
    }
    case 'mend':
      // both hands at the net, the shuttle passing from one to the other
      return {
        ...base,
        stance: 'sit',
        armL: { fwd: 1.15 + 0.2 * wave, side: -0.05, elbow: 0.6 + 0.25 * Math.cos(u * TAU) },
        armR: { fwd: 1.15 - 0.2 * wave, side: -0.05, elbow: 0.6 - 0.25 * Math.cos(u * TAU) },
        pitch: 0.2,
        yaw: 0.05 * wave,
        beat: u,
      };
    case 'sew': {
      // the needle goes in, the thread is drawn out long and high, and back to the cloth
      const pull = bump(u, 0.15, 0.75);
      return { ...base, stance: 'sit', lean: 0.15 + breath, armL: { fwd: 0.85, side: 0, elbow: 0.95 }, armR: { fwd: 0.85 + 0.55 * pull, side: 0.1 + 0.55 * pull, elbow: 0.95 - 0.65 * pull }, pitch: 0.4, yaw: -0.2 * pull, beat: pull };
    }
    case 'pump': {
      // squatting over the floor pump, both hands on the handle: a hard push down, a quick pull up
      const down = u < 0.55 ? u / 0.55 : 1 - (u - 0.55) / 0.45;
      const arm = { fwd: 0.95 - 0.35 * down, side: 0.02, elbow: 1.0 - 0.7 * down };
      return { ...base, stance: 'squat', armL: arm, armR: arm, lean: 0.35 + 0.15 * down + breath, pitch: 0.45, yaw: 0, beat: down };
    }
    case 'measure': {
      // the tape held wide across the dummy's shoulders, then run down its back, then a note of it
      const across = bump(u, 0.05, 0.45);
      const down = bump(u, 0.45, 0.85);
      const arm = { fwd: 1.25 + 0.2 * across - 0.45 * down, side: 0.15 + 0.45 * across, elbow: 0.45 };
      return { ...base, armL: arm, armR: arm, lean: 0.1 + 0.2 * down + breath, pitch: 0.15 + 0.3 * down, yaw: 0.05 * wave, beat: across };
    }
    case 'press': {
      // the iron slides out along the board and back, the free hand smoothing the cloth
      const slide = 0.5 - 0.5 * Math.cos(u * TAU);
      return { ...base, lean: 0.3 + 0.1 * slide + breath, armR: { fwd: 0.75 + 0.55 * slide, side: 0.1, elbow: 0.95 - 0.6 * slide }, armL: { fwd: 0.9, side: -0.15, elbow: 0.7 }, pitch: 0.45, yaw: -0.1 * slide, beat: slide };
    }
    case 'coil': {
      // hand over hand, laying loop after loop of rope down onto the coil at their feet
      const c = Math.cos(u * TAU);
      return {
        ...base,
        lean: 0.4 + breath,
        armR: { fwd: 0.9 + 0.35 * wave, side: 0.2 + 0.2 * c, elbow: 0.6 + 0.2 * c },
        armL: { fwd: 0.8, side: 0.05, elbow: 1.1 },
        pitch: 0.55,
        yaw: 0.15 * c,
        beat: u,
      };
    }
  }
}

/** The look of each worker: unique townsfolk in muted, everyday clothes (none in the story cast's own colours). */
export const OUTFITS = {
  teaMaker: {
    skin: 0x8a5a3c, top: 0xe2dccb, bottom: 0x3c5a7a, hair: 0x1c1814, apron: 0x6a5a48,
    physique: 'stocky', faceShape: 'round', nose: 'broad', expression: 'cheerful', hairStyle: 'wavy', moustache: true,
  },
  customer: {
    skin: 0x9a6a48, top: 0x7a8a6a, bottom: 0x3a3a40, hair: 0x22201c, cap: 0x5a5048,
    physique: 'average', faceShape: 'square', nose: 'button', expression: 'relaxed', hairStyle: 'short', stubble: true,
  },
  mechanic: {
    skin: 0x7a4e34, top: 0x5a6b7a, bottom: 0x6e6248, hair: 0x1c1814, towel: 0xd8d0b8,
    physique: 'athletic', faceShape: 'angular', nose: 'straight', expression: 'focused', hairStyle: 'curly', moustache: true,
  },
  fishSeller: {
    skin: 0x8a5a3c, top: 0x2f7a72, bottom: 0x2f7a72, hair: 0x141210, skirt: true, apron: 0x8a8a80,
    physique: 'sturdy', faceShape: 'heart', nose: 'broad', expression: 'stern', hairStyle: 'bun', bindi: 0xa82420,
  },
  florist: {
    skin: 0x9a6848, top: 0xc8963a, bottom: 0xc8963a, hair: 0x141210, skirt: true, bloom: 0xf4f0e0,
    physique: 'petite', faceShape: 'oval', nose: 'button', expression: 'cheerful', hairStyle: 'braid', bindi: 0xb82824,
  },
  clerk: {
    skin: 0x8a5e42, top: 0xe8e4d8, bottom: 0x2c3038, hair: 0x32302e, glasses: true,
    physique: 'lean', faceShape: 'long', nose: 'aquiline', expression: 'focused', hairStyle: 'short', longSleeves: true,
  },
  netMender: {
    skin: 0x7a5038, top: 0x6a7a8a, bottom: 0x6a7a8a, hair: 0x9a9692, skirt: true, scarf: 0xd0c8b0,
    physique: 'elder', faceShape: 'long', nose: 'aquiline', expression: 'relaxed', hairStyle: 'bun', ageLines: true,
  },
  tailor: {
    skin: 0x9a6a48, top: 0xc9b99a, bottom: 0x4a4440, hair: 0x6a6660, glasses: true, tape: 0xe0c040,
    physique: 'elder', faceShape: 'oval', nose: 'long', expression: 'focused', hairStyle: 'receding', moustache: true, ageLines: true,
  },
  bikeHand: {
    skin: 0x8a5a3c, top: 0x3a4a5a, bottom: 0x2c3038, hair: 0x141210, cap: 0x8a3a2c,
    physique: 'athletic', faceShape: 'angular', nose: 'straight', expression: 'cheerful', hairStyle: 'buzz',
  },
  suitMaker: {
    skin: 0x7a5038, top: 0xe8e4d8, bottom: 0x2a3450, hair: 0x22201c, tape: 0xe0c040, glasses: true, longSleeves: true,
    physique: 'lean', faceShape: 'square', nose: 'straight', expression: 'poised', hairStyle: 'wavy', stubble: true,
  },
  presser: {
    skin: 0x9a6848, top: 0x8a5a7a, bottom: 0x8a5a7a, hair: 0x141210, skirt: true, apron: 0xd8d0c0,
    physique: 'curvy', faceShape: 'round', nose: 'button', expression: 'relaxed', hairStyle: 'bun', bloom: 0xf4e8c0, bindi: 0x8a1e24,
  },
  chandler: {
    skin: 0x7a4e34, top: 0x2a3a5a, bottom: 0x5a5048, hair: 0x7a7672, cap: 0x2a3a5a, beard: true,
    physique: 'broad', faceShape: 'square', nose: 'broad', expression: 'stern', hairStyle: 'short', moustache: true, ageLines: true,
  },
} as const;
export type OutfitId = keyof typeof OUTFITS;
/** How a worker wears their hair. */
export type HairStyle = 'short' | 'curly' | 'receding' | 'bun' | 'braid' | 'wavy' | 'buzz';
export type PhysiqueKind = 'petite' | 'lean' | 'average' | 'athletic' | 'stocky' | 'broad' | 'curvy' | 'sturdy' | 'elder';
export type FaceShape = 'oval' | 'round' | 'square' | 'long' | 'angular' | 'heart';
export type NoseKind = 'straight' | 'broad' | 'button' | 'aquiline' | 'long';
export type WorkerExpression = 'cheerful' | 'focused' | 'relaxed' | 'stern' | 'poised';
export interface Outfit {
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  skirt?: boolean;
  apron?: number;
  cap?: number;
  scarf?: number;
  towel?: number;
  bloom?: number;
  tape?: number;
  glasses?: boolean;
  hairStyle: HairStyle;
  moustache?: boolean;
  beard?: boolean;
  stubble?: boolean;
  longSleeves?: boolean;
  physique: PhysiqueKind;
  faceShape: FaceShape;
  nose: NoseKind;
  expression: WorkerExpression;
  bindi?: number;
  ageLines?: boolean;
}

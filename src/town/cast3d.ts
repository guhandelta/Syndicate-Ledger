import type { Expression } from '../ui/voices';
import type { Rig } from './figure3d';
import type { FaceBox, Features, Feelings, Reach } from './glbFigure';

/**
 * The 3D people made by scripts/make-figures.py, keyed by cast id. A cast member with no entry here
 * still stands in the town as a flat picture.
 */
const rigs = import.meta.glob<Rig>('./cast3d/*.json', { eager: true, import: 'default' });
const atlases = import.meta.glob<string>('./cast3d/*.webp', { eager: true, query: '?url', import: 'default' });
const glbs = import.meta.glob<string>('./cast3d/*.glb', { eager: true, query: '?url', import: 'default' });
const faces = import.meta.glob<string>('./cast3d/faces/*/*.webp', { eager: true, query: '?url', import: 'default' });

const idOf = (path: string) => path.replace(/^.*\/(.+)\.(json|webp)$/, '$1');

export interface Cast3D {
  rig: Rig;
  atlas: string;
  /** A finished 3D model, when the person has one: it is used instead of the figure built from the body pictures. */
  glb?: string;
  /** How that model differs from the body pictures, where it does: laid over the rig's values when the model is built. */
  fit: GlbFit;
}

/** Where a finished 3D model's face and features are (in metres on the person, as a rig's face box), and how its hair is painted. */
export interface GlbFit {
  face?: FaceBox;
  features?: Features;
  /** How far the hair swings, compared with usual (1). */
  hairSwing?: number;
  /** How far each movement of the face goes, compared with usual (1). */
  reach?: Reach;
  /** Feelings made to match this person's own expression pictures. */
  feelings?: Feelings;
  /** Keep the face on one head bone. This is enabled by default; false opts out. */
  rigidHead?: boolean;
  /** Where the hair ends, as a share of the height, for hair longer than usual (knee-length hair swings all the way down). */
  hairEnd?: number;
}

const FITS: Record<string, GlbFit> = {
  // her model (kavya-suryaa.glb, 2026-12-02) wears Guha's own face picture without glasses (scripts/touch-up-glb.py):
  // the features are where that picture puts them
  kavya: {
    face: { x0: -0.1029, x1: 0.0978, y0: 1.3712, y1: 1.5981 },
    features: {
      browL: [0.653, 0.775],
      browR: [0.328, 0.788],
      innerL: [0.601, 0.779],
      innerR: [0.423, 0.784],
      eyeL: [0.652, 0.692],
      eyeR: [0.352, 0.704],
      mouthL: [0.61, 0.45],
      mouthR: [0.375, 0.45],
      lip: [0.495, 0.425],
      cheekL: [0.653, 0.51],
    },
    // her long hair lies close on the cardigan, as Thenmozhi's does
    hairSwing: 0.5,
    // her face is long: the chin and mouth were shared with the neck, and lagged behind her eyes as she turned
    rigidHead: true,
    // her model's face has many more points than the others', so each movement reaches further across it: held back
    // to about half, or the photo on it stretches
    reach: { browDown: 0.4, browUp: 0.4, browInnerUp: 0.4, browInnerDown: 0.4, lidClose: 0.5, lidWide: 0.5, smileL: 0.55, smileR: 0.55, frown: 0.5, lipDown: 0.5 },
    // matched to Guha's expression pictures of her (2026-12-02): a hard knitted frown when angry, a sheepish smile under
    // worried brows when caught lying, a one-sided smirk under lowered brows when suspicious, a grimace when scared
    feelings: {
      suspicious: { browDown: 0.45, browInnerDown: 0.5, lidClose: 0.45, smileL: 0.35 },
      'caught-lying': { browInnerUp: 0.75, smileL: 0.4, smileR: 0.3, lidClose: 0.2 },
      nervous: { browInnerUp: 0.8, lidWide: 0.3, lipDown: 0.4, frown: 0.3 },
      angry: { browDown: 0.8, browInnerDown: 0.9, lidClose: 0.3, frown: 0.45 },
      scared: { browUp: 0.6, browInnerUp: 0.8, lidWide: 0.9, lipDown: 0.7, frown: 0.3 },
      smug: { smileL: 0.6, smileR: 0.35, lidClose: 0.3 },
    },
  },
  // her long-haired model (2026-12-05) has the face in the middle: eyes at 1.58 m, mouth at 1.51 m
  nevethitha: {
    face: { x0: -0.1, x1: 0.1, y0: 1.457, y1: 1.677 },
    // her wavy hair hangs to the middle of her thighs, 0.5 m up from the ground
    hairEnd: 0.29,
    features: {
      browL: [0.7, 0.632],
      browR: [0.3, 0.632],
      innerL: [0.57, 0.62],
      innerR: [0.43, 0.62],
      eyeL: [0.667, 0.55],
      eyeR: [0.328, 0.55],
      mouthL: [0.634, 0.232],
      mouthR: [0.37, 0.232],
      lip: [0.5, 0.205],
      cheekL: [0.73, 0.37],
    },
    // matched to Guha's expression pictures of her (2026-12-02): small, real-life movements, a sheepish half smile
    // when caught lying, a knowing smirk when suspicious, lips parted when nervous or scared
    feelings: {
      suspicious: { browDown: 0.45, browInnerDown: 0.35, lidClose: 0.45, smileL: 0.3 },
      'caught-lying': { browInnerUp: 0.75, smileL: 0.45, smileR: 0.2, lidClose: 0.2 },
      nervous: { browInnerUp: 0.7, lipDown: 0.35, frown: 0.15 },
      angry: { browDown: 0.7, browInnerDown: 0.7, lidClose: 0.25, frown: 0.35 },
      scared: { browUp: 0.55, browInnerUp: 0.65, lidWide: 0.8, lipDown: 0.55 },
      smug: { smileL: 0.5, smileR: 0.4, lidClose: 0.25 },
    },
  },
  // her model looks straight ahead with the face a little to her left of the middle, and a wide smile that sits higher
  // than on the body pictures
  thenmozhi: {
    face: { x0: -0.0321, x1: 0.1187, y0: 1.332, y1: 1.5433 },
    features: {
      browL: [0.756, 0.619],
      browR: [0.247, 0.632],
      innerL: [0.642, 0.603],
      innerR: [0.397, 0.609],
      eyeL: [0.718, 0.516],
      eyeR: [0.275, 0.529],
      mouthL: [0.699, 0.234],
      mouthR: [0.266, 0.241],
      lip: [0.492, 0.173],
      cheekL: [0.774, 0.355],
    },
    // her long hair is a thin shell lying right on the cardigan: a full swing opens gaps the cardigan shows through
    hairSwing: 0.35,
    // her glasses sit over her eyes and just under her brows: the lids stay still and the brows move a third as far,
    // so the frames keep their shape; the mouth shows the feeling
    reach: { lidClose: 0, lidWide: 0, browDown: 0.3, browUp: 0.3, browInnerUp: 0.3, browInnerDown: 0.3 },
  },
  // Selvi (Guha's "Dhnaya" model, 2026-12-24) and Shree ("RJ Shree"): measured on the models' own front view, from the
  // chin to the hairline. Both smile wide, and their faces have many points, so each movement is held back as Kavya's is
  selvi: {
    face: { x0: -0.084, x1: 0.057, y0: 1.416, y1: 1.575 },
    features: {
      browL: [0.766, 0.632],
      browR: [0.255, 0.632],
      innerL: [0.596, 0.623],
      innerR: [0.404, 0.623],
      eyeL: [0.745, 0.509],
      eyeR: [0.277, 0.509],
      mouthL: [0.702, 0.132],
      mouthR: [0.319, 0.132],
      lip: [0.511, 0.104],
      cheekL: [0.809, 0.34],
    },
    hairSwing: 0.5,
    reach: { browDown: 0.5, browUp: 0.5, browInnerUp: 0.5, browInnerDown: 0.5, lidClose: 0.5, lidWide: 0.5, smileL: 0.5, smileR: 0.5, frown: 0.5, lipDown: 0.5 },
  },
  shree: {
    face: { x0: -0.078, x1: 0.06, y0: 1.418, y1: 1.58 },
    features: {
      browL: [0.739, 0.667],
      browR: [0.261, 0.667],
      innerL: [0.609, 0.657],
      innerR: [0.37, 0.657],
      eyeL: [0.717, 0.556],
      eyeR: [0.261, 0.556],
      mouthL: [0.674, 0.204],
      mouthR: [0.261, 0.204],
      lip: [0.467, 0.167],
      cheekL: [0.783, 0.407],
    },
    hairSwing: 0.5,
    reach: { browDown: 0.5, browUp: 0.5, browInnerUp: 0.5, browInnerDown: 0.5, lidClose: 0.5, lidWide: 0.5, smileL: 0.5, smileR: 0.5, frown: 0.5, lipDown: 0.5 },
  },
  // Parthiban (Case 2's marine surveyor) came with his own skeleton, walk and run (clipRig.ts). Measured on his
  // standing model at 1.74 m, from the chin to the hairline; his mouth sits under a thick moustache
  parthiban: {
    face: { x0: -0.08, x1: 0.08, y0: 1.475, y1: 1.69 },
    features: {
      browL: [0.73, 0.686],
      browR: [0.21, 0.686],
      innerL: [0.59, 0.674],
      innerR: [0.34, 0.674],
      eyeL: [0.69, 0.6],
      eyeR: [0.24, 0.6],
      mouthL: [0.69, 0.22],
      mouthR: [0.27, 0.22],
      lip: [0.47, 0.18],
      cheekL: [0.78, 0.395],
    },
    // the mouth's movements also drag the moustache over it: held back, so it bends a little and never kinks
    reach: { smileL: 0.35, smileR: 0.35, frown: 0.5, lipDown: 0.5 },
  },
};

export const CAST3D: Record<string, Cast3D> = Object.fromEntries(
  Object.entries(rigs)
    .map(([path, rig]) => [idOf(path), rig] as const)
    .filter(([id]) => atlases[`./cast3d/${id}.webp`])
    .map(([id, rig]) => [id, { rig, atlas: atlases[`./cast3d/${id}.webp`], glb: glbs[`./cast3d/${id}.glb`], fit: FITS[id] ?? {} }]),
);

/** The nearest face to use while a newer face's art doesn't exist yet (the same order as the dialogue portraits). */
const NEXT: Partial<Record<Expression, Expression>> = {
  suspicious: 'neutral',
  'caught-lying': 'suspicious',
  nervous: 'suspicious',
  angry: 'suspicious',
  scared: 'suspicious',
  smug: 'neutral',
};

/** The expression face to put on a 3D head, or undefined when there is none. Junior uses its own faces where it has them. */
export function faceOf(castId: string, expression: Expression, friendly: boolean): string | undefined {
  for (const tone of friendly ? ['friendly', 'crime'] : ['crime']) {
    const url = faces[`./cast3d/faces/${tone}/${castId}-${expression}.webp`];
    if (url) return url;
  }
  const next = NEXT[expression];
  return next ? faceOf(castId, next, friendly) : undefined;
}

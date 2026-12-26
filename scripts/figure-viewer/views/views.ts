// Renders a cast member's finished 3D model as the flat art the rest of the pipeline reads: the four body views
// (assets/characters/<name>-front|back|side-left|side-right.png) and head-and-shoulders expression portraits
// (assets/portraits/set-5/<name>-<expression>.png), on the grey backdrop Guha's own art uses. For a person who arrives
// as a model with no drawn art. Run by shoot-views.cjs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAST3D } from '../../../src/town/cast3d';
import { GlbFigure, meshOf } from '../../../src/town/glbFigure';
import { samplerOf } from '../../../src/town/glbPixels';
import type { Expression } from '../../../src/ui/voices';

const id = new URLSearchParams(location.search).get('id') ?? 'kavya';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color().setRGB(165 / 255, 165 / 255, 170 / 255, THREE.SRGBColorSpace);
scene.add(new THREE.HemisphereLight(0xdfe6f5, 0x55575e, 2.4));
const sun = new THREE.DirectionalLight(0xfff4e6, 1.5);
sun.position.set(-2, 6, 8);
scene.add(sun);
const made = CAST3D[id];
let fig: GlbFigure;
new GLTFLoader().load(made.glb!, (gltf) => {
  const mesh = meshOf(gltf.scene)!;
  fig = new GlbFigure(mesh, { height: made.rig.height, skirt: made.rig.skirt, face: made.rig.face, ...made.fit, hair: samplerOf((mesh.material as THREE.MeshStandardMaterial).map), seed: 0, glow: 0.1, clips: gltf.animations });
  scene.add(fig.root);
  (window as any).ready = true;
});

/** view: 'front' | 'back' | 'side-left' | 'side-right' (the side the person faces) | 'portrait'; mood for a portrait. */
(window as any).shot = (o: { view: string; mood?: Expression | null }) => {
  const portrait = o.view === 'portrait';
  const [w, h] = portrait ? [1312, 1199] : [1024, 1536];
  renderer.setSize(w, h, false);
  fig.setExpression(o.mood ?? null);
  for (let i = 0; i < 40; i++) fig.update(0.05, { t: i * 0.05, walk: 0, stride: 0, mood: o.mood ?? null, look: 0 });
  const H = made.rig.height;
  // the body views keep the whole person with a margin, as the drawn art does; a portrait frames head and shoulders
  const tall = portrait ? 0.6 : H / 0.9;
  const cy = portrait ? H + 0.04 - tall / 2 : H / 2;
  const wide = (tall * w) / h;
  const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, tall / 2, -tall / 2, 0.1, 20);
  const turn = { front: 0, portrait: 0, back: Math.PI, 'side-left': Math.PI / 2, 'side-right': -Math.PI / 2 }[o.view] ?? 0;
  cam.position.set(Math.sin(turn) * 5, cy, Math.cos(turn) * 5);
  cam.lookAt(0, cy, 0);
  fig.root.updateMatrixWorld(true);
  renderer.render(scene, cam);
  return canvas.toDataURL('image/png');
};

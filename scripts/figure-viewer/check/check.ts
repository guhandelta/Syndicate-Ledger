// A page that renders one cast member close up, with the head turned and nodded on demand (window.shot), for shoot.cjs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAST3D } from '../../../src/town/cast3d';
import { GlbFigure, meshOf } from '../../../src/town/glbFigure';
import { samplerOf } from '../../../src/town/glbPixels';
import type { Expression } from '../../../src/ui/voices';

const id = new URLSearchParams(location.search).get('id') ?? 'kavya';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2333);
const camera = new THREE.PerspectiveCamera(22, 1, 0.05, 50);
scene.add(new THREE.HemisphereLight(0x9fb2dd, 0x2a2d36, 2.2));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
sun.position.set(-4, 8, 6);
scene.add(sun);
let fig: GlbFigure;
const made = CAST3D[id];
new GLTFLoader().load(made.glb!, (gltf) => {
  const mesh = meshOf(gltf.scene)!;
  fig = new GlbFigure(mesh, { height: made.rig.height, skirt: made.rig.skirt, face: made.rig.face, ...made.fit, hair: samplerOf((mesh.material as THREE.MeshStandardMaterial).map), seed: 0, glow: 0.1, clips: gltf.animations });
  scene.add(fig.root);
  (window as any).ready = true;
});
/** cam: camera angle around her (0 = in front, + toward her left); look: head yaw; nod: extra head pitch; dist: metres;
 * walk: metres walked (mid-step, to see the legs and hair move), left out to stand still */
(window as any).shot = (o: { cam: number; look: number; nod?: number; mood?: Expression | null; dist?: number; y?: number; t?: number; walk?: number }) => {
  fig.setExpression(o.mood ?? null);
  const walking = o.walk !== undefined;
  // walking: step up to the given distance at about 1.3 m a second, so the hair's springs have caught up
  for (let i = 0; i < 40; i++) {
    const stride = walking ? o.walk! - (39 - i) * 0.065 : 0;
    fig.update(0.05, { t: (o.t ?? 0) + i * 0.05, walk: walking ? 1 : 0, stride, mood: o.mood ?? null, look: o.look });
  }
  if (o.nod) {
    fig.bones.neck.rotation.x += o.nod * 0.4;
    fig.bones.head.rotation.x += o.nod * 0.6;
  }
  const y = o.y ?? 1.5;
  const d = o.dist ?? 0.75;
  camera.position.set(Math.sin(o.cam) * d, y, Math.cos(o.cam) * d);
  camera.lookAt(0, y, 0);
  fig.root.updateMatrixWorld(true);
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
};

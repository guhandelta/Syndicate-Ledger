import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeProp } from '../../src/town/harbor';
import { PROP_KINDS, type PropKind } from '../../src/town/townTypes';

// A page to look at the harbor props one at a time next to Guha's art: npx vite scripts/prop-viewer
// ?kind=crane&dist=6&yaw=30&pitch=20 sets the view (used for before/after shots).
const ART: Partial<Record<PropKind, string>> = {
  lamp: 'lamp-post', bollard: 'bollards', crate: 'crate-stack', barrels: 'barrel-cluster', stall: 'fish-stall', cart: 'handcart',
  bench: 'harbor-bench', nets: 'fishing-nets', laundry: 'laundry-line', teasign: 'tea-stall-sign', gulls: 'seagulls', gull: 'seagulls',
  skiff: 'small-skiff', trawler: 'fishing-trawler', cargo: 'cargo-boat', crane: 'harbor-crane', lighthouse: 'lighthouse',
};
const art = import.meta.glob<string>('../../assets/props/harbor/*.webp', { eager: true, query: '?url', import: 'default' });
const SIZE: Partial<Record<PropKind, number>> = { lamp: 6, bollard: 3, crate: 3.5, barrels: 3.5, stall: 6, cart: 5.5, bench: 4, nets: 5, laundry: 7,
  teasign: 3.5, gulls: 9, gull: 2, skiff: 6, trawler: 16, cargo: 18, crane: 16, lighthouse: 30, camera: 3 };

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd3f0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f7a, 2.4));
const sun = new THREE.DirectionalLight(0xfff2d0, 2.2);
sun.position.set(-18, 30, 12);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0xb9b2a0 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.01;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
const controls = new OrbitControls(camera, canvas);
const loader = new THREE.TextureLoader();
let current: THREE.Object3D | null = null;
let update: ((t: number) => void) | undefined;

function show(kind: PropKind) {
  if (current) scene.remove(current);
  const made = makeProp(kind, 3);
  for (const p of made.pictures) loader.load(p.url, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; p.mat.map = tex; p.mat.needsUpdate = true; });
  for (const p of made.skins)
    loader.load(p.url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      p.mat.map = tex;
      p.mat.needsUpdate = true;
    });
  if (q.get('skins') === '0') for (const p of made.skins) p.mat.color.multiplyScalar(0.6);
  current = made.root;
  update = made.update;
  scene.add(current);
  const box = new THREE.Box3().setFromObject(current);
  const mid = box.getCenter(new THREE.Vector3());
  const d = Number(q.get('dist') ?? SIZE[kind] ?? 6);
  const yaw = (Number(q.get('yaw') ?? 35) * Math.PI) / 180;
  const pitch = (Number(q.get('pitch') ?? 18) * Math.PI) / 180;
  camera.position.set(mid.x + d * Math.sin(yaw) * Math.cos(pitch), mid.y + d * Math.sin(pitch), mid.z + d * Math.cos(yaw) * Math.cos(pitch));
  controls.target.copy(mid);
  controls.update();
  const a = ART[kind];
  const img = document.getElementById('art') as HTMLImageElement;
  img.src = a ? art[`../../assets/props/harbor/${a}.webp`] : '';
  img.style.display = a && q.get('art') !== '0' ? '' : 'none';
  for (const b of document.querySelectorAll('button')) b.classList.toggle('on', b.textContent === kind);
}

const bar = document.getElementById('bar')!;
if (q.get('bar') === '0') bar.style.display = 'none';
for (const k of PROP_KINDS) {
  const b = document.createElement('button');
  b.textContent = k;
  b.onclick = () => show(k);
  bar.append(b);
}
show((q.get('kind') as PropKind) ?? 'crane');

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const w = innerWidth, h = innerHeight;
  if (canvas.width !== w * renderer.getPixelRatio()) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  update?.(q.get('t') ? Number(q.get('t')) : clock.getElapsedTime());
  renderer.render(scene, camera);
  (window as unknown as { ready: boolean }).ready = true;
});

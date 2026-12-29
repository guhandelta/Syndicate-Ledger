import type * as THREE from 'three';

/**
 * Wet-looking variation on the quay: a slow, world-anchored noise darkens and lightens the cobbles in patches, so the
 * street doesn't read as one flat tile. Pairs with the water's waves (sea.ts). Costs a few shader ops per pixel.
 */
const VERTEX_HEAD = 'varying vec3 vQuayPos;';
const VERTEX_BODY = '#include <project_vertex>\nvQuayPos = (modelMatrix * vec4(transformed, 1.0)).xyz;';
const FRAGMENT_HEAD = `varying vec3 vQuayPos;
float quayHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float quayNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(quayHash(i), quayHash(i + vec2(1.0, 0.0)), f.x), mix(quayHash(i + vec2(0.0, 1.0)), quayHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
const FRAGMENT_BODY = '#include <map_fragment>\ndiffuseColor.rgb *= 0.9 + 0.2 * quayNoise(vQuayPos.xz * 0.35);';

/** Adds the quay's wet variation to a material that draws the street. */
export function quayNoise(mat: THREE.Material): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`).replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`).replace('#include <map_fragment>', FRAGMENT_BODY);
  };
}

/**
 * Reflections for the wet surfaces: the room map (a soft studio-like environment, made once from the renderer) is set
 * on each glossy material only, so the people, lamps and other materials keep the light they have.
 */
export function reflectInGloss(root: THREE.Object3D, envMap: THREE.Texture, intensity: number): void {
  root.traverse((o) => {
    const mats = [(o as THREE.Mesh).material].flat() as (THREE.Material | undefined)[];
    for (const m of mats) {
      if (m && (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
        const p = m as THREE.MeshPhysicalMaterial;
        p.envMap = envMap;
        p.envMapIntensity = intensity;
      }
    }
  });
}

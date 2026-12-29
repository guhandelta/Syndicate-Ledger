import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { quayNoise, reflectInGloss } from '../src/town/quay';

describe('quay noise', () => {
  it('hooks the street material and adds the wet variation to both shaders', () => {
    const mat = new THREE.MeshPhysicalMaterial();
    quayNoise(mat);
    expect(mat.onBeforeCompile).toBeTypeOf('function');
    const shader = {
      vertexShader: '#include <common>\n#include <project_vertex>\n',
      fragmentShader: '#include <common>\n#include <map_fragment>\n',
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vQuayPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    expect(shader.fragmentShader).toContain('float quayNoise(vec2 p)');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb *= 0.9 + 0.2 * quayNoise(vQuayPos.xz * 0.35);');
  });

  it('sets the room reflection on glossy materials only', () => {
    const env = new THREE.Texture();
    const root = new THREE.Group();
    const gloss = new THREE.MeshPhysicalMaterial();
    const plain = new THREE.MeshLambertMaterial();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), gloss), new THREE.Mesh(new THREE.BoxGeometry(), plain));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), [gloss, plain]));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), undefined));
    reflectInGloss(root, env, 0.6);
    expect(gloss.envMap).toBe(env);
    expect(gloss.envMapIntensity).toBe(0.6);
    expect(plain.envMap).toBeNull();
  });
});

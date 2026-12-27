import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { quayNoise } from '../src/town/quay';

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
});

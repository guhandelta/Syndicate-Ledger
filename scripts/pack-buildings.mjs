#!/usr/bin/env node
/**
 * Packs a finished 3D building (a .glb from an image-to-3D tool) for the town and writes src/town/buildings/<id>.glb.
 *
 *     npm run pack-buildings -- "<path to the master .glb>" <id>
 *
 * The masters are far too big for the game or the repo (2 to 6 million triangles, three 4096 px pictures each), so
 * they stay in the project files and only the packed copy is kept here. What it does:
 * - welds and simplifies the mesh with meshoptimizer to about TRIANGLES triangles, which keeps the shape a street
 *   needs (walls, awning, signs, props) while dropping detail nobody sees at walking distance;
 * - keeps only the colour picture, as WebP at PICTURE px: the town lights buildings with plain Lambert shading, so the
 *   normal and shine pictures would be dropped there anyway;
 * - squeezes the mesh with meshopt (EXT_meshopt_compression), decoded in the browser by three.js's MeshoptDecoder.
 * The model keeps its own size and orientation: src/town/modelBuilding.ts fits it to the building's footprint.
 */
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TRIANGLES = 50_000;
const PICTURE = 1536;
const QUALITY = 86;

const [src, id] = process.argv.slice(2);
if (!src || !id || !/^[a-z0-9-]+$/.test(id)) throw new Error('usage: npm run pack-buildings -- "<master .glb>" <id, e.g. anchor-rooms>');

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const triangles = () => {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) n += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return Math.round(n);
};
const before = triangles();
// only the colour picture is used in the town
for (const mat of doc.getRoot().listMaterials()) {
  mat.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
  mat.setMetallicFactor(0).setRoughnessFactor(1);
}
await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TRIANGLES / before), error: 0.01 }),
  prune(),
  dedup(),
  reorder({ encoder: MeshoptEncoder }),
  quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 14 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: QUALITY, resize: [PICTURE, PICTURE] }),
);
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const out = path.join(root, 'src/town/buildings', `${id}.glb`);
await io.write(out, doc);
console.log(`${id}: ${before} -> ${triangles()} triangles, ${Math.round(statSync(src).size / 1048576)} MB -> ${Math.round(statSync(out).size / 1024)} KB`);

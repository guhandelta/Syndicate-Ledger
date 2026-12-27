#!/usr/bin/env node
/**
 * Packs the town's 3D people for the game: reads each prepared model in assets/models/<cast id>.glb (made by
 * scripts/make-glb.py and touched up by scripts/touch-up-glb.py) and writes a smaller copy to src/town/cast3d/<cast id>.glb.
 *
 *     npm run pack-models              # every model
 *     npm run pack-models -- meena     # only these cast ids
 *
 * What it does, without changing how a person looks in the town:
 * - drops pictures no material uses (the shine picture make-glb.py leaves behind) and anything else left unused;
 * - stores normals, picture positions and skin weights in fewer bits (KHR_mesh_quantization). Positions stay full
 *   floats, so the model keeps its own size and place and src/town/glbFigure.ts measures it as before;
 * - squeezes the mesh with meshopt (EXT_meshopt_compression), decoded in the browser by three.js's MeshoptDecoder;
 * - saves the colour and normal pictures as WebP (EXT_texture_webp) at high quality, the same size in pixels.
 *
 * The models in assets/models are the masters: always edit those, then pack again.
 */
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { prune, quantize, reorder, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FROM = path.join(root, 'assets/models');
const TO = path.join(root, 'src/town/cast3d');
// WebP quality for the colour and normal pictures: high enough that a face up close looks the same as the JPEG/PNG master
const QUALITY = 92;

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const wanted = process.argv.slice(2);
const files = readdirSync(FROM)
  .filter((f) => f.endsWith('.glb'))
  .filter((f) => !wanted.length || wanted.includes(path.basename(f, '.glb')));
if (!files.length) throw new Error(`no models to pack in ${FROM}${wanted.length ? ` for ${wanted.join(', ')}` : ''}`);

for (const file of files) {
  const doc = await io.read(path.join(FROM, file));
  await doc.transform(
    prune(),
    reorder({ encoder: MeshoptEncoder }),
    // positions are left as floats (pattern), so no node or bind matrix has to carry a scale; uvs keep 16 bits for 2048 px pictures
    quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_\d+|WEIGHTS_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 16, quantizeWeight: 8 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: QUALITY }),
  );
  // quantize() only declares this when positions are quantized; normals and uvs in fewer bits need it too
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = path.join(TO, file);
  await io.write(out, doc);
  const kb = (f) => Math.round(statSync(f).size / 1024);
  console.log(`${file}: ${kb(path.join(FROM, file))} KB -> ${kb(out)} KB`);
}

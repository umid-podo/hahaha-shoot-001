/**
 * Blender가 내보낸 GLB를 웹용으로 줄인다(정점 양자화 + EXT_meshopt_compression).
 * 실행: npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
 *       node pack.mjs <원본 폴더> <assets/models>
 */
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

/** 양자화는 메시가 달린 노드의 위치·크기를 바꾸므로, 돌아가는 부품의 축이 어긋나지 않게 메시를 자식 노드로 옮겨 둔다 */
function splitPivots(doc) {
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || node.getSkin()) continue;
    node.setMesh(null).addChild(doc.createNode(node.getName()).setMesh(mesh));
  }
}

for (const file of (await readdir(src)).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(join(src, file));
  splitPivots(doc);
  await doc.transform(
    dedup(), prune({ keepExtras: true, keepLeaves: true }),
    // 탈것·소품은 많이 늘어서므로 눈에 띄지 않는 만큼(크기의 0.12%) 삼각형을 줄인다
    ...(file === 'world.glb' ? [weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.0012 })] : []),
    reorder({ encoder: MeshoptEncoder }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8, quantizationVolume: 'mesh' }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(join(out, file), doc);
  console.log(file, Math.round((await stat(join(src, file))).size / 1024), '→', Math.round((await stat(join(out, file))).size / 1024), 'KB');
}

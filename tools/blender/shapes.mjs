/**
 * guns.js의 총·손 기본 도형을 Blender로 넘길 JSON으로 저장한다(다듬기 전 도형, 총 좌표 그대로).
 * 실행: node tools/blender/shapes.mjs <저장할 파일.json>   → 이어서 guns.py, pack.mjs
 */
import { writeFileSync } from 'node:fs';
import { makeHeldGun, hasHeldGun, handShapes } from '../../src/render/guns.js';
import { rawMeshes, shapeSources } from '../../src/render/refine.js';
import { WEAPONS } from '../../src/game/config.js';

for (const id of Object.keys(WEAPONS)) if (hasHeldGun(id)) makeHeldGun(id); // 손 종류까지 모두 등록되게
handShapes();
const out = {};
for (const [name, make] of shapeSources) {
  const model = make();
  model.updateMatrixWorld(true);
  out[name] = rawMeshes(model).map((m) => {
    const local = m.geometry, geo = local.clone().applyMatrix4(m.matrixWorld);
    return {
      count: local.attributes.position.count, matrix: m.matrixWorld.toArray(), metal: m.material.metalness ?? 0, glow: (m.material.emissive?.getHex() ?? 1) > 0,
      position: Array.from(geo.attributes.position.array, (v) => Math.round(v * 1e4) / 1e4),
      index: geo.index ? Array.from(geo.index.array) : Array.from({ length: geo.attributes.position.count }, (_, i) => i),
    };
  });
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length}`).join(' '));

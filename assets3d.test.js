import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { makeHeldGun, hasHeldGun, handShapes } from './src/render/guns.js';
import { rawMeshes, shapeSources } from './src/render/refine.js';
import { WEAPONS, CHARACTERS } from './src/game/config.js';

/** GLB 파일 앞의 JSON 부분 */
function glb(file) {
  const b = readFileSync(new URL(file, import.meta.url));
  assert.equal(b.toString('latin1', 0, 4), 'glTF', file);
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
}

test('다듬은 총·손 도형(guns.glb)이 guns.js의 기본 도형과 짝이 맞는다', () => {
  const counts = new Map(glb('./assets/models/guns.glb').nodes.filter((n) => n.extras?.key).map((n) => [n.extras.key, n.extras.count]));
  for (const id of Object.keys(WEAPONS)) if (hasHeldGun(id)) makeHeldGun(id);
  handShapes();
  const wrong = [];
  for (const [name, make] of shapeSources) {
    if (/^(grip|support)-/.test(name)) { if (!counts.has(name)) wrong.push(name); continue; }
    rawMeshes(make()).forEach((m, i) => { if (counts.get(`${name}:${i}`) !== m.geometry.attributes.position.count) wrong.push(`${name}:${i}`); });
  }
  assert.deepEqual(wrong, [], 'guns.js의 도형을 바꿨으면 tools/blender/README.md대로 guns.glb를 다시 만든다');
});

test('사람 캐릭터는 저마다 뼈대와 같은 동작들이 든 3D 모델이 있다', () => {
  const ids = CHARACTERS.map((c) => c.id).filter((id) => existsSync(new URL(`./assets/models/${id}.glb`, import.meta.url)));
  assert.ok(ids.length >= 8, `모델이 있는 캐릭터: ${ids.join()}`);
  const clips = (id) => glb(`./assets/models/${id}.glb`).animations.map((a) => a.name).sort();
  const base = clips('earth-arrow');
  for (const id of ids) {
    assert.ok(glb(`./assets/models/${id}.glb`).skins?.length, `${id}: 뼈대`);
    assert.deepEqual(clips(id), base, `${id}: 동작`);
  }
});

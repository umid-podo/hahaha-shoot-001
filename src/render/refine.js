import * as THREE from '../vendor/three.module.min.js';

/**
 * 총·손 도형 다듬기. guns.js가 만든 기본 도형을 Blender에서 모서리를 깎고, 닳은 모서리와 틈새 그늘을 칠해(tools/blender/guns.py)
 * assets/models/guns.glb에 '<이름>:<순번>'으로 담아 두었다. 총을 만들 때 도형만 바꿔 끼우므로 재질·움직이는 부품·개조 자리는 그대로다.
 * guns.js의 도형을 고치면 tools/blender/shapes.mjs → guns.py → pack.mjs로 다시 만든다(꼭짓점 수가 다르면 기본 도형을 그대로 쓴다).
 */
const library = new Map();
/** 이름 → 기본 도형을 만드는 함수(shapes.mjs가 Blender로 넘길 때 쓴다) */
export const shapeSources = new Map();

/** guns.glb를 읽어 둔다 */
export function addRefined(scene) {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const node = o.userData.key ? o : o.parent, { key, count } = node.userData;
    const geo = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3]]) {
      const a = o.geometry.attributes[name], out = new Float32Array(a.count * size), scale = name === 'color' ? 2 : 1; // 색은 절반으로 담았다(1보다 밝은 닳은 모서리)
      for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k) * scale;
      geo.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    geo.setIndex(o.geometry.index);
    geo.applyMatrix4(o.matrixWorld);
    geo.userData = { refined: true, count };
    library.set(key, geo);
  });
}
export const refinedGeometry = (key) => library.get(key);

/** 아직 다듬지 않은 메시들(순서가 곧 순번) */
export function rawMeshes(root) {
  const out = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.shape) out.push(o); });
  return out;
}
/** 모델 만드는 함수를 감싸, 만든 메시마다 다듬은 도형이 있으면 바꿔 끼운다. 다른 모델을 고쳐 만든 모델은 덧붙인 메시만 센다 */
export function refined(name, make) {
  shapeSources.set(name, make);
  return (...args) => {
    const model = make(...args);
    rawMeshes(model).forEach((m, i) => {
      m.userData.shape = `${name}:${i}`;
      const geo = library.get(m.userData.shape);
      if (geo && geo.userData.count === m.geometry.attributes.position.count) m.geometry = geo;
    });
    return model;
  };
}

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/jsm/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/jsm/meshopt_decoder.module.js';
import { clone as cloneSkinned } from '../vendor/jsm/SkeletonUtils.js';
import { loadSurfaces } from './surfaces.js';
import { addRefined } from './refine.js';

/**
 * Blender로 만든 3D 모델(assets/models/*.glb, 만드는 스크립트는 tools/blender)을 불러와 게임에서 쓰기 좋게 정리한다.
 *
 * 모델 하나는 재질이 열 개 넘게 나뉘어 있어 그대로 그리면 그리기 호출이 너무 많다. 그래서 불러올 때 색·금속성·거칠기·빛남을
 * 꼭짓점 속성으로 구워 넣어 묶음마다 메시 하나로 합치고, 모두 solidMaterial 하나로 그린다(투명한 유리·불꽃만 따로 남긴다).
 */
const BASE = 'assets/models/';
const CHARACTER_FILES = ['earth-arrow', 'earth-pizza', 'codename-x', 'codename-v', 'codename-r', 'sirius-k', 'isb-agent-1', 'isb-agent-2'];
/** 따로 만든 모델이 없는 캐릭터가 빌려 쓰는 모델 */
const CHARACTER_ALIAS = { wilson: 'isb-agent-2', johnson: 'isb-agent-1' };
const GLOW_RANGE = 4; // 꼭짓점 빛남 색의 최댓값(0~1로 나눠 담는다)

const characters = new Map();
const sources = new Map(); // 모델 이름 → 원본 노드
const templates = new Map(); // 모델 이름 + 색 → 합쳐 둔 그룹(복제해서 쓴다)

/** 꼭짓점 속성(aSurf: 금속성·거칠기, aGlow: 빛나는 색)을 읽는 MeshStandardMaterial. rim: 가장자리 빛(캐릭터가 어두운 배경에서도 보이게) */
export function solidMaterial({ rim = 0, ...options } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, ...options });
  m.userData.shared = true;
  m.userData.rim = { value: rim };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = m.userData.rim;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nattribute vec4 aGlow;\nvarying vec4 vSurf;\nvarying vec3 vGlow;')
      .replace('#include <color_vertex>', `#include <color_vertex>\nvSurf = aSurf;\nvGlow = aGlow.rgb * ${GLOW_RANGE.toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vSurf;\nvarying vec3 vGlow;\nuniform float uRim;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vSurf.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vSurf.x;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vGlow;
        totalEmissiveRadiance += uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * (0.25 + diffuseColor.rgb);
        totalEmissiveRadiance += uRim * 0.45 * diffuseColor.rgb; // 어두운 무대에서도 얼굴이 보이게`);
  };
  m.customProgramCacheKey = () => 'solid';
  // clone()은 onBeforeCompile이 붙잡은 원래 재질을 가리키므로 새로 만들어 값을 옮긴다
  m.clone = () => {
    const c = solidMaterial({ rim: m.userData.rim.value });
    c.color.copy(m.color); c.emissive.copy(m.emissive); c.envMapIntensity = m.envMapIntensity; c.side = m.side;
    return c;
  };
  return m;
}
export const SOLID = solidMaterial();
const solidDouble = solidMaterial({ side: THREE.DoubleSide });

const c1 = new THREE.Color(), v1 = new THREE.Vector3(), n1 = new THREE.Matrix3();
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** solid 재질로 합칠 수 있는 재질인가(그림·투명·안 비치는 재질은 따로 그린다) */
const bakes = (m) => m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.map && !m.transparent && !m.userData.keep;

/**
 * 조각 여러 개([{ geometry, material, matrix }])를 색·재질 성질까지 구운 도형 하나로 합친다.
 * skinned면 뼈 번호·무게를 그대로 옮기고 matrix는 쓰지 않는다. colors: { 재질 이름: '#색' }이면 그 재질의 색을 바꾼다.
 */
function bake(pieces, { skinned = false, colors = null } = {}) {
  let count = 0, tris = 0;
  for (const { geometry: g } of pieces) { count += g.attributes.position.count; tris += g.index ? g.index.count : g.attributes.position.count; }
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  const color = new Uint16Array(count * 4), surf = new Uint8Array(count * 4), glow = new Uint8Array(count * 4);
  const joints = skinned ? new Uint16Array(count * 4) : null, weights = skinned ? new Float32Array(count * 4) : null;
  const index = count > 65535 ? new Uint32Array(tris) : new Uint16Array(tris);
  let v = 0, t = 0;
  for (const { geometry: g, material: m, matrix } of pieces) {
    const p = g.attributes.position, n = g.attributes.normal, col = g.attributes.color, n0 = p.count;
    c1.copy(m.color);
    if (colors?.[m.name]) c1.set(colors[m.name]);
    const { r, g: gr, b } = c1;
    const e = m.emissive, ei = m.emissiveIntensity / GLOW_RANGE;
    const metal = byte(m.metalness), rough = byte(m.roughness), er = byte(e.r * ei), eg = byte(e.g * ei), eb = byte(e.b * ei);
    if (matrix) n1.getNormalMatrix(matrix);
    for (let i = 0; i < n0; i++, v++) {
      v1.fromBufferAttribute(p, i);
      if (matrix) v1.applyMatrix4(matrix);
      v1.toArray(position, v * 3);
      v1.fromBufferAttribute(n, i);
      if (matrix) v1.applyMatrix3(n1);
      v1.normalize().toArray(normal, v * 3);
      const o = v * 4;
      color[o] = 65535 * Math.min(1, r * (col ? col.getX(i) : 1));
      color[o + 1] = 65535 * Math.min(1, gr * (col ? col.getY(i) : 1));
      color[o + 2] = 65535 * Math.min(1, b * (col ? col.getZ(i) : 1));
      color[o + 3] = 65535;
      surf[o] = metal; surf[o + 1] = rough;
      glow[o] = er; glow[o + 1] = eg; glow[o + 2] = eb;
      if (skinned) {
        for (let k = 0; k < 4; k++) {
          joints[o + k] = g.attributes.skinIndex.getComponent(i, k);
          weights[o + k] = g.attributes.skinWeight.getComponent(i, k);
        }
      }
    }
    const base = v - n0, flip = matrix && matrix.determinant() < 0;
    const len = g.index ? g.index.count : n0;
    for (let i = 0; i < len; i += 3) {
      const at = (k) => base + (g.index ? g.index.getX(i + k) : i + k);
      index[t++] = at(0); index[t++] = at(flip ? 2 : 1); index[t++] = at(flip ? 1 : 2);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
  out.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4, true));
  out.setAttribute('aGlow', new THREE.BufferAttribute(glow, 4, true));
  if (skinned) {
    out.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
    out.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

const shadowed = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; return mesh; };

/** root 아래(움직이는 부품 part는 빼고) 메시 조각을 root 기준 좌표로 모은다 */
function collect(root, stopAtParts) {
  const pieces = [], parts = [];
  const walk = (node, matrix) => {
    for (const child of node.children) {
      child.updateMatrix();
      if (stopAtParts && child.userData.part) { parts.push({ node: child, matrix: matrix.clone() }); continue; }
      walk(child, new THREE.Matrix4().multiplyMatrices(matrix, child.matrix));
    }
    if (node.isMesh) pieces.push({ geometry: node.geometry, material: node.material, matrix: matrix.clone() });
  };
  walk(root, new THREE.Matrix4());
  return { pieces, parts };
}

/** 조각들을 합친 메시들(구울 수 있는 것 하나 + 투명 재질마다 하나)을 group에 붙인다 */
function addFused(group, pieces, colors) {
  const solid = pieces.filter((p) => bakes(p.material));
  if (solid.length) group.add(shadowed(new THREE.Mesh(bake(solid, { colors }), SOLID)));
  for (const p of pieces) {
    if (bakes(p.material)) continue;
    const m = new THREE.Mesh(p.geometry, p.material);
    p.matrix.decompose(m.position, m.quaternion, m.scale);
    p.material.userData.shared = true;
    group.add(shadowed(m, !p.material.transparent));
  }
}

function templateOf(name, colors) {
  const key = colors ? `${name}|${JSON.stringify(colors)}` : name;
  if (templates.has(key)) return templates.get(key);
  const source = sources.get(name);
  if (!source) throw new Error(`3D 모델이 없습니다: ${name}`);
  const build = (node) => {
    const g = new THREE.Group();
    const { pieces, parts } = collect(node, true);
    addFused(g, pieces, colors);
    for (const { node: part, matrix } of parts) {
      const p = build(part);
      new THREE.Matrix4().multiplyMatrices(matrix, part.matrix).decompose(p.position, p.quaternion, p.scale);
      p.userData.part = part.userData.part;
      g.add(p);
    }
    return g;
  };
  const template = build(source);
  templates.set(key, template);
  return template;
}

/**
 * 모델 하나를 복제한다(도형·재질은 함께 쓴다). 움직이는 부품은 userData.<part>에 배열로 모아 준다(바퀴 wheels, 회전날개 rotor 등).
 * colors: { 재질 이름: '#색' } — 컨테이너 body, 엄폐물 team처럼 색을 바꿔 쓰는 재질.
 */
export function prefab(name, colors = null) {
  const g = templateOf(name, colors).clone();
  g.traverse((o) => { const part = o !== g && o.userData.part; if (part) (g.userData[part] ??= []).push(o); });
  return g;
}

/** 여러 모델을 이어 붙인 도형 하나를 만든다. list: [{ name, matrix, colors }]. 엄폐물·컨테이너처럼 길이가 제각각인 것에 쓴다 */
const joined = new Map();
export function joinedGeometry(key, list) {
  if (!joined.has(key)) {
    const pieces = [];
    for (const { name, matrix, colors } of list()) {
      for (const child of templateOf(name, colors).children) if (child.material === SOLID) pieces.push({ geometry: child.geometry, matrix });
    }
    joined.set(key, concat(pieces));
  }
  return joined.get(key);
}
/** 이미 구워진 도형들을 위치만 옮겨 합친다 */
function concat(pieces) {
  let count = 0, tris = 0;
  for (const { geometry: g } of pieces) { count += g.attributes.position.count; tris += g.index.count; }
  const out = new THREE.BufferGeometry();
  const make = (name, Type, size, normalized) => {
    const data = new Type(count * size);
    let o = 0;
    for (const { geometry: g } of pieces) { data.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(data, size, normalized));
  };
  make('position', Float32Array, 3, false); make('normal', Float32Array, 3, false);
  make('color', Uint16Array, 4, true); make('aSurf', Uint8Array, 4, true); make('aGlow', Uint8Array, 4, true);
  const index = count > 65535 ? new Uint32Array(tris) : new Uint16Array(tris);
  let v = 0, t = 0;
  const P = out.attributes.position, N = out.attributes.normal;
  for (const { geometry: g, matrix } of pieces) {
    n1.getNormalMatrix(matrix);
    const n = g.attributes.position.count;
    for (let i = v; i < v + n; i++) {
      v1.fromBufferAttribute(P, i).applyMatrix4(matrix); P.setXYZ(i, v1.x, v1.y, v1.z);
      v1.fromBufferAttribute(N, i).applyMatrix3(n1).normalize(); N.setXYZ(i, v1.x, v1.y, v1.z);
    }
    for (const i of g.index.array) index[t++] = i + v;
    v += n;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

/** 무늬 재질(surfaces.js)을 함께 쓰는 도형들을 하나로 합친다(위치·법선·UV만 쓴다) */
function mergeTextured(pieces) {
  if (pieces.length === 1) return pieces[0].geometry.clone().applyMatrix4(pieces[0].matrix);
  const position = [], normal = [], uv = [], index = [];
  for (const { geometry, matrix } of pieces) {
    const g = geometry.clone().applyMatrix4(matrix), base = position.length / 3;
    for (const v of g.attributes.position.array) position.push(v);
    for (const v of g.attributes.normal.array) normal.push(v);
    for (const v of g.attributes.uv.array) uv.push(v);
    if (g.index) for (const i of g.index.array) index.push(base + i);
    else for (let i = 0; i < g.attributes.position.count; i++) index.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

/**
 * 도형을 여러 개 쌓아 만든 그룹(건물·무대 장식·손에 든 총)을 재질별로 합쳐 그리기 호출을 줄인다. group의 자식을 합친 메시로 바꾼다.
 * keep: 따로 움직여야 해서 합치지 않을 물체들. 그림자는 cast로 정한다.
 * cell: 넓은 무대는 이 크기의 구역마다 따로 합쳐, 화면이나 그림자 밖의 구역은 그리지 않게 한다.
 */
export function fuse(group, { keep = [], cast = true, cell = 0 } = {}) {
  const kept = new Set(keep);
  const solid = [], textured = new Map(), rest = [];
  const walk = (node, matrix) => {
    for (const child of [...node.children]) {
      if (kept.has(child) || !child.visible || child.isInstancedMesh || child.isSkinnedMesh) { rest.push([child, matrix.clone()]); continue; }
      child.updateMatrix();
      const m = new THREE.Matrix4().multiplyMatrices(matrix, child.matrix);
      if (child.isMesh) {
        const material = child.material;
        if (Array.isArray(material)) rest.push([child, matrix.clone()]);
        else if (material === SOLID) solid.push({ baked: child.geometry, matrix: m });
        else if (bakes(material)) solid.push({ geometry: child.geometry, material, matrix: m });
        else if (material.userData.surface) { if (!textured.has(material)) textured.set(material, []); textured.get(material).push({ geometry: child.geometry, matrix: m }); }
        else rest.push([child, matrix.clone()]);
      } else if (child.isLight || child.isSprite || child.isLine || child.isPoints) rest.push([child, matrix.clone()]);
      walk(child, m);
    }
  };
  walk(group, new THREE.Matrix4());
  for (const [o, matrix] of rest) {
    o.applyMatrix4(matrix);
    if (o.isMesh && !kept.has(o)) { o.receiveShadow = true; o.castShadow = cast && ![o.material].flat().some((m) => m.transparent || m.isMeshBasicMaterial); for (const c of [...o.children]) if (!rest.some(([r]) => r === c)) o.remove(c); }
  }
  group.clear();
  for (const [o] of rest) group.add(o);
  const zones = (pieces) => {
    if (!cell) return [pieces];
    const out = new Map();
    for (const p of pieces) {
      const key = `${Math.floor(p.matrix.elements[12] / cell)},${Math.floor(p.matrix.elements[14] / cell)}`;
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(p);
    }
    return [...out.values()];
  };
  for (const [material, all] of textured) for (const pieces of zones(all)) group.add(shadowed(new THREE.Mesh(mergeTextured(pieces), material), cast));
  for (const pieces of solid.length ? zones(solid) : []) {
    const raw = pieces.filter((s) => !s.baked), baked = pieces.filter((s) => s.baked).map((s) => ({ geometry: s.baked, matrix: s.matrix }));
    if (raw.length) baked.push({ geometry: bake(raw), matrix: new THREE.Matrix4() });
    const mesh = shadowed(new THREE.Mesh(baked.length === 1 ? baked[0].geometry : concat(baked), SOLID), cast);
    if (baked.length === 1) mesh.applyMatrix4(baked[0].matrix);
    group.add(mesh);
  }
  return group;
}

// ── 캐릭터 ──
export const hasCharacter = (id) => characters.has(CHARACTER_ALIAS[id] ?? id);
/** 뼈대가 달린 캐릭터 하나: { root, rig, clips, fig(몸 치수) } */
export function characterModel(id) {
  const c = characters.get(CHARACTER_ALIAS[id] ?? id);
  return { root: cloneSkinned(c.scene), clips: c.clips, fig: c.fig };
}
function prepareCharacter(gltf) {
  const meshes = [];
  let fig = null;
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); if (o.userData.fig) fig = o.userData.fig; });
  const first = meshes[0];
  const geometry = bake(meshes, { skinned: true });
  const mesh = new THREE.SkinnedMesh(geometry, SOLID);
  mesh.name = 'body';
  mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
  mesh.bind(first.skeleton, first.bindMatrix);
  shadowed(mesh);
  mesh.frustumCulled = false; // 동작에 따라 몸이 움직여 처음 크기로는 가려낼 수 없다
  const parent = first.parent;
  for (const m of meshes) m.removeFromParent();
  (parent.isSkinnedMesh || parent.type === 'Group' && parent !== gltf.scene ? parent : gltf.scene).add(mesh);
  return { scene: gltf.scene, clips: gltf.animations, fig };
}

let ready = null;
/** 모든 모델과 무늬를 불러온다(한 번만). 실패하면 파일 경로를 담은 Error를 던진다 */
export function loadModels() {
  ready ??= (async () => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const load = (file) => loader.loadAsync(BASE + file).catch(() => { throw new Error(BASE + file); });
    await Promise.all([
      loadSurfaces(),
      load('guns.glb').then((gltf) => addRefined(gltf.scene)),
      load('world.glb').then((gltf) => { for (const o of gltf.scene.children) sources.set(o.userData.model, o); }),
      ...CHARACTER_FILES.map((id) => load(`${id}.glb`).then((gltf) => characters.set(id, prepareCharacter(gltf)))),
    ]);
  })().catch((error) => { ready = null; throw error; });
  return ready;
}

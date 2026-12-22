import * as THREE from '../vendor/three.module.min.js';
import { PAINTS, paintTile } from './paint.js';

/**
 * 건물 벽·바닥 무늬(assets/textures, Blender로 구움: tools/blender/textures.py).
 * 무늬 한 장이 덮는 크기(게임 단위)와, 그 안에서 똑같이 되풀이되는 칸 수(반복 횟수를 칸 단위로 맞출 때 쓴다)를 함께 적어 둔다.
 */
const TILES = {
  tower: { size: [960, 960], cells: [4, 4], glow: 1.5 }, // 층마다 240, 창 네 칸
  block: { size: [320, 320], cells: [1, 1], glow: 1.6 },
  pylon: { size: [400, 400], cells: [2, 2] },
  trailer: { size: [240, 240], cells: [2, 1], fit: true }, // fit: 세로로 한 번만 놓는다
  bus: { size: [240, 240], cells: [2, 1], fit: true, glow: 1 },
  white: { size: [240, 240], cells: [2, 2] },
  roof: { size: [512, 512], cells: [4, 4] },
  plate: { size: [512, 512], cells: [2, 2] },
  wall: { size: [400, 300], cells: [2, 1], glow: 1.6 },
  concrete: { size: [480, 480], cells: [2, 2] },
  deck: { size: [256, 256], cells: [1, 1] },
};
const BASE = 'assets/textures/';
const tileOf = (name) => TILES[name] ?? PAINTS[name];
const maps = new Map();
const materials = new Map();

/** 무늬 그림을 모두 불러온다. 실패하면 파일 경로를 담은 Error를 던진다 */
export function loadSurfaces() {
  const loader = new THREE.TextureLoader();
  const load = async (name, suffix) => {
    const file = `${BASE}${name}-${suffix}.webp`;
    const t = await loader.loadAsync(file).catch(() => { throw new Error(file); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (suffix === 'c' || suffix === 'e') t.colorSpace = THREE.SRGBColorSpace;
    return [suffix, t];
  };
  return Promise.all(Object.entries(TILES).map(async ([name, tile]) => {
    maps.set(name, Object.fromEntries(await Promise.all(['c', 'n', 's', ...(tile.glow ? ['e'] : [])].map((s) => load(name, s)))));
  }));
}

/** 무늬 재질(무늬·색마다 하나만 만들어 함께 쓴다). 반복은 UV로 정하므로 크기가 다른 물체끼리도 같이 쓴다 */
export function surface(name, tint = '#FFFFFF', bump = 1) {
  const key = `${name}|${tint}|${bump}`;
  if (!materials.has(key) && PAINTS[name]) {
    // 코드로 그리는 무늬(paint.js)는 처음 쓸 때 그린다
    if (!maps.has(name)) maps.set(name, paintTile(name));
    const { c, e } = maps.get(name), { rough = 0.9, metal = 0, glow } = PAINTS[name];
    const m = new THREE.MeshStandardMaterial({ map: c, roughness: rough, metalness: metal, color: tint, ...(e ? { emissive: '#FFFFFF', emissiveMap: e, emissiveIntensity: glow } : {}) });
    m.userData.shared = true;
    m.userData.surface = name;
    materials.set(key, m);
  }
  if (!materials.has(key)) {
    const { c, n, s, e } = maps.get(name);
    const m = new THREE.MeshStandardMaterial({
      map: c, normalMap: n, roughnessMap: s, metalnessMap: s, roughness: 1, metalness: 1, color: tint, normalScale: new THREE.Vector2(bump, bump),
      ...(e ? { emissive: '#FFFFFF', emissiveMap: e, emissiveIntensity: TILES[name].glow } : {}),
    });
    m.userData.shared = true;
    m.userData.surface = name;
    materials.set(key, m);
  }
  return materials.get(key);
}

const repeats = (name, length, axis, height) => {
  const { size, cells, fit } = tileOf(name);
  if (fit && axis === 1) return 1;
  const n = cells[axis];
  return Math.max(1, Math.round((length / (fit ? height : size[axis])) * n)) / n;
};

const FACES = { all: [0, 1, 2, 3, 4, 5], sides: [0, 1, 4, 5], top: [2], ends: [0, 1], flanks: [4, 5] };
/**
 * 무늬 name이 면마다 제 크기로 되풀이되는 상자(w×h×d). faces: 그릴 면(all·sides·top·ends 짧은 양 끝·flanks 긴 양옆).
 * shift: 무늬를 옮길 칸 수(같은 건물이 늘어서도 창문 불빛이 달라 보이게)
 */
export function tiledBox(name, w, h, d, { faces = 'all', shift = 0 } = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv, { cells } = tileOf(name);
  const du = (shift % cells[0]) / cells[0], dv = (Math.floor(shift / cells[0]) % cells[1]) / cells[1];
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const u = repeats(name, size[f][0], 0, h), v = repeats(name, size[f][1], 1, h);
    for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * u + du, uv.getY(i) * v + dv);
  }
  if (faces !== 'all') geo.setIndex(FACES[faces].flatMap((f) => Array.from(geo.index.array.slice(f * 6, f * 6 + 6))));
  geo.clearGroups();
  return geo;
}

/** 바닥에 까는 넓은 판(무늬가 제 크기로 되풀이된다). at: 가운데 위치 */
export function tiledFloor(name, w, d, [x, y, z], { tint, bump } = {}) {
  const geo = new THREE.PlaneGeometry(w, d), uv = geo.attributes.uv, { size } = tileOf(name);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / size[0]), uv.getY(i) * (d / size[1]));
  const m = new THREE.Mesh(geo, surface(name, tint, bump));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

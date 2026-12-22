import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { fuse } from './assets3d.js';
import { surface, tiledBox, tiledFloor } from './surfaces.js';
import { makeVehicle } from './vehicles.js';

/**
 * 손으로 꾸민 경기장(game/arenas.js)의 고지대·엄폐물 모양. 고지대의 skin, 엄폐물의 kind로 고른다.
 * 충돌 크기(w×h×height)는 그대로 채우고, 꾸밈은 위에 서거나 지나다니는 데 거슬리지 않게 얹는다.
 */
export const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
export const cyl = (rt, rb, h, material, seg = 16, open = false) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), material);
export const ball = (r, material, w = 16, h = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), material);
export const cone = (r, h, material, seg = 12) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material);
export function at(mesh, x, y, z, { ry = 0, rx = 0, rz = 0 } = {}) { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); return mesh; }
/** 무늬를 입힌 상자 */
export const skin = (name, w, h, d, { tint, faces = 'all', shift } = {}) => new THREE.Mesh(tiledBox(name, w, h, d, { faces, shift }), surface(name, tint));
export const floor = tiledFloor;
const rnd = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

/** skin마다 벽·윗면 무늬와 색, 비탈·난간 색 */
const LOOKS = {
  stone: { side: 'stone', top: 'stone', topTint: '#D9D0BE', rail: '#8E8472', ramp: '#A49A86' },
  wood: { side: 'wood', top: 'wood', rail: '#6B4A2C', ramp: '#7A5736' },
  ice: { side: 'ice', top: 'snow', rail: '#D6EBF7', ramp: '#BBDCEE' },
  berg: { side: 'ice', tint: '#E3F3FC', top: 'snow', rail: '#D6EBF7', ramp: '#D6EBF7' },
  icepillar: { side: 'ice', tint: '#D8EEFA', top: 'snow' },
  mud: { side: 'mud', top: 'mud', topTint: '#D8CDB8', ramp: '#5B4A37' },
  ruin: { side: 'ruin', top: 'concrete', topTint: '#9C9286', rail: '#6E655A', ramp: '#7E7466' },
  bunker: { side: 'concrete', tint: '#A9A48F', top: 'concrete', topTint: '#A9A48F', rail: '#6E6A5C', ramp: '#8A8574' },
  concrete: { side: 'concrete', top: 'concrete' },
  hull: { side: 'concrete', tint: '#B5382E', top: 'deck', topTint: '#6F8C7C' },
  cabin: { side: 'siding', top: 'deck' },
  funnel: { side: 'siding', tint: '#F0B13A', top: 'deck' },
  cargo: { side: 'trailer', top: 'deck' },
  steel: { side: 'deck', tint: '#9AA6B4', top: 'deck', topTint: '#B8C2CE', rail: '#E8B23A', ramp: '#7F8A97' },
  module: { side: 'siding', tint: '#D8502F', top: 'snow' },
  dome: { side: 'siding', top: 'snow' },
  mast: { side: 'deck', top: 'deck' },
  shop: { side: 'shop', top: 'marble' },
  gallery: { side: 'marble', top: 'marble', topTint: '#EADFCB', rail: '#CFE6F2' },
  escalator: { side: 'deck', top: 'deck', ramp: '#3A3E46' },
  column: { side: 'marble', top: 'marble' },
  lift: { side: 'marble', top: 'marble' },
  fountain: { side: 'marble', top: 'marble' },
  hotel: { side: 'hotel', top: 'concrete' },
  skypark: { side: 'siding', top: 'planks', topTint: '#D8BE98', rail: '#BFE6F6' },
  glass: { side: 'hotel', tint: '#BFE3F2', top: 'paving', rail: '#BFE6F6', ramp: '#9FB4C2' },
  plinth: { side: 'paving', tint: '#E6E2DA', top: 'paving', rail: '#CDD3DA', ramp: '#C9C4BA' },
  helix: { side: 'deck', top: 'deck', topTint: '#D6DEE8', rail: '#E6EDF5' },
  greenhouse: { side: 'paving', top: 'grass' },
  trunk: { side: 'hedge', tint: '#B48BD0', top: 'hedge' },
  canopy: { side: 'deck', top: 'deck' },
  hedge: { side: 'hedge', top: 'hedge', topTint: '#C8E0B8' },
};
const look = (g) => LOOKS[g.skin] ?? LOOKS.stone;
const tintOf = (g) => g.color ?? look(g).tint;

/** 비탈: 옆에서 본 세모 받침과 비탈진 바닥, 낮은 난간 */
function ramp(g) {
  const L = look(g), out = new THREE.Group(), alongX = g.ramp.axis === 'x';
  const base = g.base ?? 0, H = g.height - base, len = alongX ? g.w : g.h, W = alongX ? g.h : g.w;
  const inner = new THREE.Group(), body = mat(L.ramp ?? '#8C877E', { rough: 0.95 });
  const shape = new THREE.Shape([new THREE.Vector2(-len / 2, 0), new THREE.Vector2(len / 2, 0), new THREE.Vector2(len / 2, H), new THREE.Vector2(-len / 2, 0)]);
  const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false }), body);
  wedge.position.z = -W / 2;
  inner.add(wedge);
  const slope = Math.atan2(H, len), long = Math.hypot(len, H);
  const top = tiledFloor(L.top, long, W, [0, 0, 0], { tint: L.topTint });
  top.geometry.rotateX(-Math.PI / 2);
  top.rotation.set(0, 0, slope);
  top.position.set(-Math.sin(slope) * 1.5, H / 2 + Math.cos(slope) * 1.5, 0);
  inner.add(top);
  // 디딤 줄: 계단처럼 보이게
  const line = mat(g.skin === 'escalator' ? '#F2C23A' : L.rail ?? '#6E6A62', { rough: 0.7 }), n = Math.round(long / (g.skin === 'escalator' ? 26 : 60));
  for (let i = 1; i < n; i++) inner.add(at(box(4, 3, W - 14, line), -len / 2 + (len * i) / n, (H * i) / n + 2, 0, { rz: slope }));
  if (L.rail || g.skin === 'escalator') for (const s of [-1, 1]) {
    inner.add(at(box(long, g.skin === 'escalator' ? 60 : 16, 7, g.skin === 'escalator' ? mat('#9FC4D6', { metal: 0.4, rough: 0.15 }) : line), 0, H / 2 + (g.skin === 'escalator' ? 32 : 10), s * (W / 2 - 4), { rz: slope }));
    if (g.skin === 'escalator') inner.add(at(box(long, 8, 13, mat('#17181C', { rough: 0.5 })), 0, H / 2 + 66, s * (W / 2 - 4), { rz: slope }));
  }
  inner.rotation.y = alongX ? (g.ramp.dir > 0 ? 0 : Math.PI) : g.ramp.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
  inner.position.y = base;
  out.add(inner);
  return out;
}

/** 가장자리를 따라 놓인 막대·성가퀴 등. put(x, z, along) */
function edges(w, d, gap, put) {
  const nx = Math.max(1, Math.round(w / gap)), nz = Math.max(1, Math.round(d / gap));
  for (let i = 0; i < nx; i++) for (const s of [-1, 1]) put(-w / 2 + (i + 0.5) * (w / nx), s, true);
  for (let i = 0; i < nz; i++) for (const s of [-1, 1]) put(-d / 2 + (i + 0.5) * (d / nz), s, false);
}

/** 다리: 두께 30 상판과 양옆 난간, 아래 받침 보 */
function bridge(g) {
  const L = look(g), out = new THREE.Group(), H = g.height, long = g.w >= g.h;
  if (g.skin === 'canopy') return canopy(g);
  out.add(at(skin(L.side, g.w, 28, g.h, { tint: tintOf(g), faces: 'all' }), 0, H - 16, 0), floor(L.top, g.w, g.h, [0, H, 0], { tint: L.topTint }));
  const Ln = long ? g.w : g.h, W = long ? g.h : g.w, inner = new THREE.Group();
  if (long) out.add(inner); else { inner.rotation.y = Math.PI / 2; out.add(inner); }
  if (g.skin === 'skypark') return skypark(g, out);
  if (g.skin === 'helix') {
    // 나선 다리: 두 가닥 강철관이 상판을 감는다
    const tube = mat('#DDE6EF', { metal: 0.8, rough: 0.25 }), glow = mat('#C79BFF', { emissive: '#8A4DFF' });
    for (const phase of [0, Math.PI]) {
      const pts = Array.from({ length: 121 }, (_, i) => { const k = i / 120, a = phase + k * Math.PI * 9; return new THREE.Vector3(-Ln / 2 + k * Ln, H + 80 + Math.sin(a) * 150, Math.cos(a) * (W / 2 + 40)); });
      inner.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 7, 6), phase ? glow : tube));
    }
    return out;
  }
  if (g.merlon) { merlons(out, g); if (Ln < 700) { // 성문 위: 아치와 내리닫이 창살
    const iron = mat('#2C2A28', { metal: 0.7, rough: 0.5 });
    for (let x = -Ln / 2 + 40; x < Ln / 2; x += 52) inner.add(at(box(9, 90, 9, iron), x, H - 75, 0), at(cone(8, 22, iron, 4), x, H - 130, 0, { rx: Math.PI }));
    for (const y of [H - 50, H - 95]) inner.add(at(box(Ln, 8, 8, iron), 0, y, 0));
  } return out; }
  const rail = mat(L.rail ?? '#7E8896', { metal: 0.5, rough: 0.4 });
  const glassy = ['gallery', 'glass'].includes(g.skin), pane = mat('#B8DCEC', { metal: 0.3, rough: 0.12, transparent: true, opacity: 0.32 });
  for (const s of [-1, 1]) {
    inner.add(at(box(Ln, 6, 6, rail), 0, H + 46, s * (W / 2 - 4)));
    if (glassy) inner.add(at(box(Ln, 42, 3, pane), 0, H + 22, s * (W / 2 - 4)));
    for (let x = -Ln / 2 + 6; x <= Ln / 2; x += glassy ? 240 : 110) inner.add(at(box(5, 46, 5, rail), x, H + 23, s * (W / 2 - 4)));
    inner.add(at(box(Ln, 22, 12, rail), 0, H - 40, s * W * 0.36));
  }
  if (g.skin === 'steel') for (let x = -Ln / 2 + 220; x < Ln / 2 - 100; x += 440) for (const s of [-1, 1]) inner.add(at(cyl(9, 12, H - 30, rail, 8), x, (H - 30) / 2, s * (W / 2 - 12)));
  if (g.skin === 'gallery') for (let x = -Ln / 2 + 200; x < Ln / 2; x += 520) inner.add(at(box(150, 6, 40, mat('#FFF6DC', { emissive: '#FFE9B8' })), x, H - 34, 0));
  return out;
}

/** 성가퀴: 가장자리 위 울퉁불퉁한 돌(발목 높이라 위에서 쏘기 좋다) */
function merlons(out, g) {
  const m = mat('#A89D88', { rough: 0.95 });
  edges(g.w, g.h, 92, (k, s, along) => out.add(at(box(along ? 50 : 26, 44, along ? 26 : 50, m), along ? k : s * (g.w / 2 - 13), g.height + 22, along ? s * (g.h / 2 - 13) : k)));
}

function canopy(g) {
  // 슈퍼트리 갓: 위로 벌어지는 가지와 빛나는 테
  const out = new THREE.Group(), H = g.height, R = g.w / 2, steel = mat('#8C5AA8', { metal: 0.5, rough: 0.4 }), glow = mat('#FF9BE8', { emissive: '#E14BC8' }), cyan = mat('#8DF3FF', { emissive: '#27C6E8' });
  out.add(floor('deck', g.w, g.h, [0, H, 0], { tint: '#C6A9D6' }), at(box(g.w, 14, g.h, steel), 0, H - 9, 0));
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x * 60, H - 380, z * 60), new THREE.Vector3(x * 90, H - 90, z * 90), new THREE.Vector3(x * R * 1.25, H + 40, z * R * 1.25));
    out.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 4, 5), i % 2 ? steel : glow));
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.25, 6, 6, 40), cyan);
  out.add(at(ring, 0, H + 40, 0, { rx: Math.PI / 2 }));
  return out;
}

function skypark(g, out) {
  const H = g.height, long = g.h > g.w, L = Math.max(g.w, g.h), W = Math.min(g.w, g.h), inner = new THREE.Group();
  if (long) inner.rotation.y = Math.PI / 2;
  out.add(inner);
  // 배처럼 휘어 올라간 옆면과 뱃머리
  const white = mat('#F2F4F6', { rough: 0.4 }), glass = mat('#BFE6F6', { transparent: true, opacity: 0.35, metal: 0.3, rough: 0.1 }), glow = mat('#FFE2A8', { emissive: '#FFC55C' });
  for (const s of [-1, 1]) inner.add(at(box(L, 60, 26, white), 0, H - 46, s * (W / 2 - 40), { rx: s * 0.7 }), at(box(L, 46, 3, glass), 0, H + 23, s * (W / 2 - 5)), at(box(L, 7, 8, glow), 0, H - 22, s * (W / 2 + 2)));
  for (const s of [-1, 1]) inner.add(at(new THREE.Mesh(new THREE.CylinderGeometry(W / 2 - 4, W / 2 - 90, 60, 24, 1, false, s > 0 ? 0 : Math.PI, Math.PI), white), s * (L / 2 - 6), H - 34, 0));
  // 무한 수영장(발목 깊이)과 선베드·야자수·파라솔
  const water = floor('water', L * 0.62, W * 0.26, [0, H + 3, -W * 0.3], { tint: '#9FE9FF' });
  inner.add(water, at(box(L * 0.62, 7, 8, white), 0, H + 3, -W * 0.3 + W * 0.13 + 4));
  for (let i = 0; i < 26; i++) {
    const x = -L * 0.45 + i * L * 0.036;
    if (i % 3 === 0) palm(inner, x, H, W * 0.36, 0.75, i); else inner.add(at(box(64, 8, 24, mat('#FDFDFD', { rough: 0.8 })), x, H + 14, W * 0.02), at(box(26, 8, 24, mat('#FDFDFD', { rough: 0.8 })), x - 40, H + 24, W * 0.02, { rz: -0.7 }));
    if (i % 4 === 1) inner.add(at(cyl(2, 2, 110, white, 6), x, H + 55, W * 0.1), at(cone(56, 26, mat(['#E8503A', '#F2C23A', '#3A9BD8'][i % 3], { rough: 0.8 }), 10), x, H + 118, W * 0.1));
  }
  return out;
}

/** 야자수 */
export function palm(group, x, y, z, k = 1, seed = 1) {
  const trunk = mat('#7A5C3C', { rough: 0.95 }), leaf = mat('#3F8A3E', { rough: 0.8 }), lean = (rnd(seed) - 0.5) * 0.2;
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(at(cyl(9 - i * 0.8, 10 - i * 0.8, 46, trunk, 8), Math.sin(lean) * i * 44, 23 + i * 44, 0, { rz: -lean }));
  const tx = Math.sin(lean) * 6 * 44, ty = 268;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    const f = new THREE.Group(), b1 = at(box(70, 3, 24, leaf), 34, 6, 0, { rz: 0.15 }), b2 = at(box(66, 3, 17, leaf), 94, 0, 0, { rz: -0.4 }), b3 = at(box(40, 3, 9, leaf), 138, -26, 0, { rz: -0.85 });
    f.add(b1, b2, b3); f.position.set(tx, ty, 0); f.rotation.y = a; g.add(f);
  }
  g.position.set(x, y, z); g.scale.setScalar(k);
  group.add(g);
}
/** 잎이 둥근 나무 */
export function tree(group, x, y, z, k = 1, seed = 1, color = '#4F8A3C') {
  const g = new THREE.Group(), leaf = mat(color, { rough: 0.95 }), dark = mat('#5A4026', { rough: 0.95 });
  g.add(at(cyl(11, 16, 150, dark, 8), 0, 75, 0));
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + seed, r = i ? 52 : 0; g.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(62 + rnd(seed + i) * 26, 1), leaf), Math.cos(a) * r, 190 + rnd(seed * 3 + i) * 70, Math.sin(a) * r)); }
  g.position.set(x, y, z); g.scale.setScalar(k); g.rotation.y = seed;
  group.add(g);
}
/** 침엽수(눈 덮인 색은 snow) */
export function pine(group, x, y, z, k = 1, snow = false) {
  const g = new THREE.Group(), leaf = mat(snow ? '#C9DEE8' : '#2E5A3A', { rough: 0.95 });
  g.add(at(cyl(9, 13, 70, mat('#4A3420', { rough: 1 }), 7), 0, 35, 0));
  [[90, 130, 110], [72, 120, 190], [48, 110, 265]].forEach(([r, h, yy]) => g.add(at(cone(r, h, leaf, 9), 0, yy, 0)));
  g.position.set(x, y, z); g.scale.setScalar(k);
  group.add(g);
}

/** 고지대 하나(skin) */
export function makeSkinHigh(g) {
  if (g.ramp) return fuse(ramp(g));
  if (g.bridge) return fuse(bridge(g));
  const L = look(g), out = new THREE.Group(), base = g.base ?? 0, H = g.height, h = H - base;
  const special = SPECIAL[g.skin]?.(g, out);
  if (!special) out.add(at(skin(L.side, g.w, h, g.h, { tint: tintOf(g), faces: 'sides' }), 0, base + h / 2, 0), floor(L.top, g.w, g.h, [0, H, 0], { tint: L.topTint }));
  EXTRA[g.skin]?.(g, out);
  if (g.merlon) merlons(out, g);
  if (g.cross) {
    const m = mat('#DDF1FB', { rough: 0.2, metal: 0.1 });
    out.add(at(box(26, 210, 26, m), 0, H + 100, 0), at(box(120, 26, 26, m), 0, H + 140, 0), at(cone(Math.min(g.w, g.h) * 0.36, 60, mat('#C6E2F2', { rough: 0.3 }), 4), 0, H + 18, 0, { ry: Math.PI / 4 }));
  }
  if (g.roof) { // 모서리 탑의 깃대와 깃발
    out.add(at(cyl(6, 8, 330, mat('#5A3E22'), 8), 0, H + 165, 0), at(box(130, 70, 4, mat('#A3242B', { rough: 0.9 })), 68, H + 290, 0), at(ball(12, mat('#E8B23A', { metal: 0.8, rough: 0.3 })), 0, H + 334, 0));
  }
  if (g.peak) for (let i = 0; i < 5; i++) out.add(at(cone(Math.min(g.w, g.h) * (0.22 - i * 0.02), 130 + rnd(i + g.x) * 150, mat('#EAF6FD', { rough: 0.25 }), 5), (rnd(i * 7 + g.x) - 0.5) * g.w * 0.75, H + 50, (rnd(i * 5 + g.y) - 0.5) * g.h * 0.75));
  if (g.siege) {
    const w = mat('#5F4025', { rough: 0.95 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(box(22, H + 90, 22, w), sx * (g.w / 2 - 4), (H + 90) / 2, sz * (g.h / 2 - 4)));
    for (let y = 120; y < H; y += 130) for (const s of [-1, 1]) out.add(at(box(g.w + 14, 16, 10, w), 0, y, s * (g.h / 2 + 4)), at(box(10, 16, g.h + 14, w), s * (g.w / 2 + 4), y, 0));
  }
  return fuse(out);
}

const SPECIAL = {
  crystal(g, out) {
    const m = mat('#BFE8FF', { rough: 0.08, metal: 0.15, emissive: '#1E5F88' }), m2 = mat('#E8F8FF', { rough: 0.1, emissive: '#2A6E96' });
    out.add(at(cyl(26, g.w * 0.72, g.height, m, 6), 0, g.height / 2, 0));
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + g.x, r = g.w * 0.5; out.add(at(cyl(4, 46, g.height * (0.3 + rnd(i + g.y) * 0.35), i % 2 ? m : m2, 6), Math.cos(a) * r, g.height * 0.17, Math.sin(a) * r, { rz: -Math.cos(a) * 0.4, rx: Math.sin(a) * 0.4 })); }
    return true;
  },
  icepillar(g, out) {
    out.add(at(cyl(g.w * 0.42, g.w * 0.46, g.height - 60, surface('ice', '#D8EEFA'), 14), 0, g.height / 2, 0), at(skin('ice', g.w * 1.15, 34, g.h * 1.15), 0, 17, 0), at(skin('ice', g.w * 1.15, 34, g.h * 1.15), 0, g.height - 17, 0));
    return true;
  },
  grave(g, out) { tombstone(out, g.w, g.height, g.h, true); return true; },
  wreck(g, out) {
    // 부서진 탱크: 기운 포탑과 끊어진 무한궤도, 그을음
    const hull = mat('#4A4A3C', { rough: 0.9, metal: 0.3 }), burnt = mat('#26231F', { rough: 1 }), rust = mat('#7A4426', { rough: 1 }), H = g.height;
    out.add(at(box(g.w, 46, g.h * 0.62, hull), 0, 54, 0), at(box(g.w * 0.8, 30, g.h * 0.8, burnt), 0, H - 20, 0));
    for (const s of [-1, 1]) { out.add(at(box(g.w * 0.96, 44, g.h * 0.18, burnt), 0, 24, s * g.h * 0.4)); for (let i = 0; i < 5; i++) out.add(at(cyl(20, 20, g.h * 0.2, rust, 12), -g.w * 0.38 + i * g.w * 0.19, 22, s * g.h * 0.41, { rx: Math.PI / 2 })); }
    out.add(at(cyl(46, 58, 40, hull, 10), -18, H + 6, 6, { rz: 0.16 }), at(cyl(7, 9, 170, burnt, 8), 88, H - 6, 14, { rz: Math.PI / 2 + 0.22 }), at(box(50, 6, 40, rust), -70, H + 3, -34, { rx: 0.5 }));
    return true;
  },
  car(g, out) { // 버려진 자동차(고속도로)
    const c = makeVehicle(g.car, g.color, { wreck: true });
    c.rotation.y = g.turn ? Math.PI / 2 : 0;
    out.add(c);
    return true;
  },
  dome(g, out) {
    const w = mat('#F4F7FA', { rough: 0.5 }), rib = mat('#C9D3DD', { rough: 0.6 }), R = g.w * 0.5;
    out.add(at(cyl(R, R, 120, w, 20), 0, 60, 0));
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 1.02, 2), w); cap.scale.y = (g.height - 100) / R; out.add(at(cap, 0, 110, 0));
    for (let i = 0; i < 10; i++) out.add(at(box(26, 120, 14, rib), Math.cos(i * 0.628) * R, 60, Math.sin(i * 0.628) * R, { ry: -i * 0.628 + Math.PI / 2 }));
    return true;
  },
  mast(g, out) {
    const red = mat('#D8402E', { rough: 0.6 }), white = mat('#F4F4F2', { rough: 0.6 }), H = g.height;
    for (let i = 0; i < 9; i++) { const y0 = (H * i) / 9, y1 = (H * (i + 1)) / 9, r = g.w * (0.42 - i * 0.03); for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(box(9, y1 - y0, 9, i % 2 ? white : red), sx * r, (y0 + y1) / 2, sz * r)); out.add(at(box(r * 2, 6, 6, white), 0, y1, r), at(box(r * 2, 6, 6, white), 0, y1, -r)); }
    const dish = cyl(80, 12, 34, white, 18); out.add(at(dish, 60, H - 80, 0, { rz: -1.1 }), at(ball(10, mat('#FF5040', { emissive: '#FF2A1A' })), 0, H + 16, 0));
    return true;
  },
  lift(g, out) {
    const glass = mat('#A9D4E8', { transparent: true, opacity: 0.35, metal: 0.4, rough: 0.08 }), steel = mat('#C9D0D8', { metal: 0.8, rough: 0.25 }), H = g.height;
    out.add(at(box(g.w - 8, H, g.h - 8, glass), 0, H / 2, 0), at(box(g.w * 0.8, 190, g.h * 0.8, mat('#E8C86A', { metal: 0.7, rough: 0.3, emissive: '#5A4210' })), 0, H * 0.38, 0), floor('marble', g.w, g.h, [0, H, 0]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(box(14, H, 14, steel), sx * (g.w / 2 - 7), H / 2, sz * (g.h / 2 - 7)));
    for (let y = 210; y < H; y += 210) for (const s of [-1, 1]) out.add(at(box(g.w, 10, 10, steel), 0, y, s * (g.h / 2 - 5)), at(box(10, 10, g.h, steel), s * (g.w / 2 - 5), y, 0));
    return true;
  },
};

const EXTRA = {
  berg(g, out) { // 깨진 얼음덩이가 옆면과 모서리에 기대어 있다
    const a = mat('#D9EEF9', { rough: 0.3 }), b = mat('#F3FAFE', { rough: 0.6 });
    edges(g.w, g.h, 190, (k, s, along) => {
      const n = rnd(k * 0.37 + s * 5 + g.x), H = g.height * (0.25 + n * 0.62), w = 110 + n * 130;
      out.add(at(box(w, H, 90 + n * 60, n > 0.5 ? a : b), along ? k : s * (g.w / 2 - 14), H / 2 - 10, along ? s * (g.h / 2 - 14) : k, { ry: (n - 0.5) * 0.9 + (along ? 0 : Math.PI / 2), rx: (rnd(k) - 0.5) * 0.12 }));
    });
  },
  hull(g, out) {
    // 배 옆면: 흰 띠와 검은 물막이, 갑판 난간
    const white = mat('#F4F6F8', { rough: 0.6 }), dark = mat('#20242B', { rough: 0.8 });
    out.add(at(box(g.w + 6, 26, g.h + 6, white), 0, g.height - 70, 0), at(box(g.w + 8, 90, g.h + 8, dark), 0, 45, 0));
    const rail = mat('#F4F6F8', { metal: 0.4, rough: 0.4 });
    for (const s of [-1, 1]) { out.add(at(box(4, 4, g.h, rail), s * (g.w / 2 - 4), g.height + 44, 0)); for (let z = -g.h / 2 + 10; z <= g.h / 2; z += 120) out.add(at(box(4, 44, 4, rail), s * (g.w / 2 - 4), g.height + 22, z)); }
    if (g.id === 'ib-stern') { // 헬기 갑판
      out.add(at(cyl(210, 210, 3, mat('#3E6B57', { rough: 0.9 }), 32), 0, g.height + 2, 0), at(new THREE.Mesh(new THREE.TorusGeometry(180, 6, 4, 40), mat('#F2C23A')), 0, g.height + 4, 0, { rx: Math.PI / 2 }));
      for (const [x, w, d] of [[-46, 22, 150], [46, 22, 150], [0, 92, 22]]) out.add(at(box(w, 3, d, white), x, g.height + 4, 0));
    }
  },
  cabin(g, out) {
    const glass = mat('#1C2B3A', { metal: 0.6, rough: 0.1, emissive: '#3A5A78' }), red = mat('#C93A2C', { rough: 0.6 });
    const y = g.wheel ? g.height - 70 : g.height - 110;
    for (const s of [-1, 1]) out.add(at(box(g.w * 0.92, g.wheel ? 74 : 40, 4, glass), 0, y, s * (g.h / 2 + 1)), at(box(4, g.wheel ? 74 : 40, g.h * 0.92, glass), s * (g.w / 2 + 1), y, 0));
    out.add(at(box(g.w + 8, 16, g.h + 8, red), 0, g.height - 9, 0));
    if (g.wheel) out.add(at(cyl(6, 9, 240, mat('#F4F6F8'), 8), 120, g.height + 120, 60), at(box(180, 16, 24, mat('#F4F6F8')), 120, g.height + 170, 60), at(ball(46, mat('#F4F6F8', { rough: 0.4 })), -170, g.height + 56, 60));
  },
  funnel(g, out) { out.add(at(box(g.w + 6, 60, g.h + 6, mat('#B5382E')), 0, g.height - 110, 0), at(box(g.w * 0.7, 30, g.h * 0.7, mat('#17181C')), 0, g.height + 14, 0)); },
  cargo(g, out) { out.add(at(box(g.w + 4, 6, g.h + 4, mat('#2A2E36')), 0, g.height - 4, 0)); },
  module(g, out) {
    const leg = mat('#8E99A6', { metal: 0.6, rough: 0.5 }), glass = mat('#FFE2A0', { emissive: '#FFC04A' }), trim = mat('#F4F6F8', { rough: 0.6 }), dark = mat('#232B36', { rough: 0.8 });
    // 눈에 파묻히지 않게 받침 다리 위에 떠 있는 듯한 아래쪽 그늘
    out.add(at(box(g.w + 4, 80, g.h + 4, dark), 0, 40, 0), at(box(g.w + 8, 18, g.h + 8, trim), 0, g.height - 12, 0));
    edges(g.w, g.h, 170, (k, s, along) => { out.add(at(along ? box(70, 70, 4, glass) : box(4, 70, 70, glass), along ? k : s * (g.w / 2 + 2), g.height - 130, along ? s * (g.h / 2 + 2) : k), at(cyl(9, 9, 90, leg, 8), along ? k : s * (g.w / 2 + 6), 45, along ? s * (g.h / 2 + 6) : k)); });
  },
  bunker(g, out) {
    const slit = mat('#0E0F10', { rough: 1 }), sand = mat('#9C8A66', { rough: 1 });
    for (const s of [-1, 1]) out.add(at(box(g.w * 0.6, 26, 6, slit), 0, 130, s * (g.h / 2 + 1)), at(box(6, 26, g.h * 0.6, slit), s * (g.w / 2 + 1), 130, 0));
    edges(g.w, g.h, 74, (k, s, along) => { if (rnd(k + s) > 0.45) out.add(at(box(along ? 66 : 34, 22, along ? 34 : 66, sand), along ? k : s * (g.w / 2 - 18), g.height + 11, along ? s * (g.h / 2 - 18) : k)); });
  },
  ruin(g, out) {
    // 울퉁불퉁 부서진 꼭대기와 떨어진 벽돌, 휘어 나온 철근
    const m = mat('#7E7466', { rough: 1 }), iron = mat('#5A3A28', { rough: 0.9 }), L = Math.max(g.w, g.h), along = g.w >= g.h;
    for (let i = 0; i < L / 70; i++) { const k = -L / 2 + 35 + i * 70, h = rnd(i + g.x) * 90, t = Math.min(g.w, g.h) * 0.9; if (h > 24) out.add(at(along ? box(66, h, t, m) : box(t, h, 66, m), along ? k : 0, g.height + h / 2, along ? 0 : k)); if (i % 3 === 0) out.add(at(cyl(2, 2, 100, iron, 5), along ? k : 0, g.height + 30, along ? 0 : k, { rz: rnd(i) - 0.5, rx: rnd(i + 3) - 0.5 })); }
    for (let i = 0; i < 9; i++) out.add(at(box(30 + rnd(i) * 40, 16 + rnd(i + 5) * 20, 30, m), (rnd(i + g.y) - 0.5) * (g.w + 120), 10, (rnd(i * 3 + g.x) - 0.5) * (g.h + 120), { ry: i }));
  },
  mud(g, out) { // 흙둑 위 모래주머니
    const sand = mat('#A08E68', { rough: 1 });
    for (let x = -g.w / 2 + 40; x < g.w / 2; x += 78) out.add(at(box(72, 20, 40, sand), x, g.height + 8, (rnd(x + g.y) - 0.5) * 20, { ry: (rnd(x) - 0.5) * 0.2 }));
  },
  wood(g, out) {
    if (g.siege) return;
    const w = mat('#5F4025', { rough: 0.95 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(box(18, g.height, 18, w), sx * (g.w / 2 - 4), g.height / 2, sz * (g.h / 2 - 4)));
  },
  fountain(g, out) {
    out.add(at(cyl(g.w * 0.42, g.w * 0.42, 6, surface('water', '#9FE9FF'), 28), 0, g.height + 2, 0), at(cyl(20, 34, 130, mat('#E8E1D5', { rough: 0.4 }), 14), 0, g.height + 65, 0), at(cyl(84, 26, 24, mat('#E8E1D5', { rough: 0.4 }), 20), 0, g.height + 130, 0));
    for (let i = 0; i < 12; i++) out.add(at(cyl(2.5, 2.5, 110, mat('#DDF6FF', { transparent: true, opacity: 0.55 }), 5), Math.cos(i * 0.5236) * 74, g.height + 78, Math.sin(i * 0.5236) * 74, { rz: Math.cos(i * 0.5236) * 0.3, rx: -Math.sin(i * 0.5236) * 0.3 }));
  },
  column(g, out) { out.add(at(box(g.w + 30, 40, g.h + 30, mat('#C9A45A', { metal: 0.6, rough: 0.35 })), 0, 20, 0)); for (const y of [400, 820]) out.add(at(box(g.w + 14, 26, g.h + 14, mat('#C9A45A', { metal: 0.6, rough: 0.35 })), 0, y, 0)); },
  hotel(g, out) {
    const white = mat('#F2F4F6', { rough: 0.4 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(box(20, g.height, 20, white), sx * (g.w / 2), g.height / 2, sz * (g.h / 2)));
    // 다리처럼 벌어진 아랫부분
    for (const s of [-1, 1]) out.add(at(box(70, 760, g.h * 0.96, white), s * (g.w / 2 + 60), 340, 0, { rz: s * 0.16 }));
    out.add(at(box(g.w + 160, 60, g.h + 30, mat('#FFE2A8', { emissive: '#D8963A' })), 0, 210, 0));
  },
  glass(g, out) { out.add(at(box(g.w + 10, 12, g.h + 10, mat('#F2F4F6')), 0, g.height - 8, 0)); },
  plinth(g, out) { if (g.id === 'mb-land') lotus(out, g); else if (g.id === 'mb-land-m') merlion(out, g); },
  greenhouse(g, out) {
    const rib = mat('#F2F6FA', { metal: 0.4, rough: 0.3 }), glass = mat('#CDEFFF', { transparent: true, opacity: 0.28, metal: 0.4, rough: 0.05 }), H = g.height;
    // 지붕 위로 둥근 유리 껍질(뼈대가 지붕 가장자리에서 솟는다). 지붕 위 정원에 설 수 있다
    for (let i = 0; i <= 12; i++) { const x = -g.w / 2 + (g.w * i) / 12, k = Math.sin((i / 12) * Math.PI) * 0.6 + 0.4; const arc = new THREE.Mesh(new THREE.TorusGeometry(g.h / 2, 6, 5, 24, Math.PI), rib); arc.scale.y = k * 1.15; out.add(at(arc, x, H, 0, { ry: Math.PI / 2 })); }
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(g.h / 2 - 4, g.h / 2 - 4, g.w, 24, 1, true, 0, Math.PI), glass); out.add(at(shell, 0, H, 0, { rz: Math.PI / 2 }));
    for (let i = 0; i < 14; i++) tree(out, (rnd(i) - 0.5) * g.w * 0.8, H, (rnd(i + 40) - 0.5) * g.h * 0.6, 0.4 + rnd(i + 9) * 0.3, i, ['#4F8A3C', '#C7638F', '#D9963A'][i % 3]);
  },
  trunk(g, out) { const glow = mat('#FF9BE8', { emissive: '#E14BC8' }); for (let y = 90; y < g.height - 60; y += 110) out.add(at(new THREE.Mesh(new THREE.TorusGeometry(g.w * 0.74, 4, 5, 20), glow), 0, y, 0, { rx: Math.PI / 2 })); },
  hedge(g, out) {
    const leaf = mat('#2C5224', { rough: 1 }), flower = mat('#E88BB0', { rough: 0.8 }), L = Math.max(g.w, g.h), along = g.w >= g.h, T = Math.min(g.w, g.h);
    for (let i = 0; i < L / 90; i++) { const k = -L / 2 + 45 + i * 90; out.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(34 + rnd(i + g.x) * 14, 0), leaf), along ? k : (i % 2 ? 1 : -1) * T * 0.3, g.height - 14, along ? (i % 2 ? 1 : -1) * T * 0.3 : k)); if (rnd(i * 3 + g.y) > 0.7) out.add(at(ball(9, flower, 6, 5), along ? k : (i % 2 ? 1 : -1) * T * 0.5, 120 + rnd(i) * 260, along ? (i % 2 ? 1 : -1) * T * 0.5 : k)); }
  },
};

/** 연꽃 모양 박물관(예술과학관): 받침 위로 벌어진 흰 꽃잎 */
function lotus(out, g) {
  const white = mat('#F6F7F9', { rough: 0.35 }), glow = mat('#FFE8C0', { emissive: '#FFC66A' });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, k = 0.8 + (i % 3) * 0.2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(120, 14, 10), white); petal.scale.set(0.5, 1.9 * k, 0.34);
    out.add(at(petal, Math.cos(a) * 230, g.height + 170 * k, Math.sin(a) * 190, { ry: -a, rz: -0.55 }));
    out.add(at(ball(16, glow), Math.cos(a) * (230 + 110 * k), g.height + 350 * k, Math.sin(a) * (190 + 110 * k)));
  }
}
/** 머라이언: 사자 머리에 물고기 몸, 물을 뿜는 석상 */
function merlion(out, g) {
  const w = mat('#EFEFE9', { rough: 0.6 }), H = g.height, mane = mat('#DAD8CC', { rough: 0.8 });
  for (let i = 0; i < 7; i++) out.add(at(cyl(74 - i * 5, 82 - i * 5, 50, i % 2 ? w : mane, 14), Math.sin(i * 0.5) * 18, H + 25 + i * 48, 0));
  out.add(at(ball(92, mane), 24, H + 392, 0), at(ball(66, w), 62, H + 396, 0), at(box(60, 34, 60, w), 118, H + 376, 0), at(ball(9, mat('#2A2A2A')), 112, H + 420, 28), at(ball(9, mat('#2A2A2A')), 112, H + 420, -28));
  for (const s of [-1, 1]) out.add(at(cone(24, 50, w, 6), 34, H + 476, s * 44));
  out.add(at(cone(90, 130, w, 4), -70, H + 60, 0, { rz: 1.1 }));
  const jet = mat('#D6F4FF', { transparent: true, opacity: 0.6, rough: 0.1 });
  for (let i = 0; i < 12; i++) { const k = i / 11; out.add(at(ball(12 + k * 14, jet, 8, 6), 150 + k * 260, H + 372 - k * k * 380, 0)); }
}

function tombstone(out, w, h, d, big = false) {
  const m = mat('#8FA5B5', { rough: 0.75 }), ice = mat('#DDF1FB', { rough: 0.25 }), carve = mat('#4E6272', { rough: 0.9 });
  out.add(at(box(w * 1.12, h * 0.12, d * 1.5, m), 0, h * 0.06, 0), at(box(w, h * 0.72, d, m), 0, h * 0.42, 0), at(cyl(w / 2, w / 2, d, m, 20), 0, h * 0.72, 0, { rx: Math.PI / 2 }));
  // 새긴 십자가와 글자 줄, 위에 얹힌 눈과 고드름
  for (const s of [-1, 1]) out.add(at(box(w * 0.07, h * 0.3, 2, carve), 0, h * 0.72, s * (d / 2 + 0.6)), at(box(w * 0.24, h * 0.055, 2, carve), 0, h * 0.77, s * (d / 2 + 0.6)), at(box(w * 0.6, 4, 2, carve), 0, h * 0.46, s * (d / 2 + 0.6)), at(box(w * 0.44, 4, 2, carve), 0, h * 0.38, s * (d / 2 + 0.6)));
  out.add(at(box(w * 0.7, h * 0.07, d * 1.3, ice), 0, h * 1.08 + (big ? 20 : 0) * 0, 0));
  for (let i = 0; i < 5; i++) out.add(at(cone(4, h * (0.1 + rnd(i) * 0.12), ice, 5), -w * 0.4 + i * w * 0.2, h * 0.7 - 6, d / 2 + 4, { rx: Math.PI }));
}

const COVER_KINDS = {
  tomb: (c, h) => (out) => tombstone(out, Math.max(c.w, c.h), h * 0.96, Math.min(c.w, c.h)),
  coffin: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h), m = mat('#7F95A6', { rough: 0.7 }), ice = mat('#CFE9F7', { rough: 0.2 });
    out.add(at(box(L * 0.96, h * 0.62, W * 0.9, m), 0, h * 0.31, 0), at(box(L, h * 0.16, W, ice), 0, h * 0.7, 0), at(box(L * 0.7, h * 0.14, W * 0.56, m), 0, h * 0.84, 0), at(box(L * 0.4, 5, 8, ice), 0, h * 0.93, 0), at(box(8, 5, W * 0.4, ice), L * 0.08, h * 0.93, 0));
  },
  sandbag: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h);
    for (let r = 0; r < 4; r++) for (let x = -L / 2 + 26 + (r % 2) * 20; x < L / 2 - 8; x += 52) for (const s of r < 3 ? [-1, 1] : [0]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(27, 8, 6), mat(['#A08E68', '#94835E', '#AC9A74'][Math.floor(rnd(x + r * 9 + s) * 3)], { rough: 1 })); b.scale.set(1.05, 0.46, 0.62 * (W / 60)); out.add(at(b, x, 12 + r * (h - 18) / 3.4, s * W * 0.24, { ry: (rnd(x + s) - 0.5) * 0.2 }));
    }
  },
  crate: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h), n = Math.max(1, Math.round(L / 90)), m = mat('#8A633A', { rough: 0.9 }), d = mat('#5F4025', { rough: 0.95 });
    for (let i = 0; i < n; i++) { const w = L / n, x = -L / 2 + (i + 0.5) * w; out.add(at(box(w - 6, h - 4, W - 6, m), x, h / 2, 0)); for (const s of [-1, 1]) out.add(at(box(9, h, W + 2, d), x + s * (w / 2 - 6), h / 2, 0)); for (const y of [6, h - 6]) out.add(at(box(w - 4, 10, W + 2, d), x, y, 0)); out.add(at(box(w * 1.02, 9, 3, d), x, h / 2, W / 2, { rz: 0.7 }), at(box(w * 1.02, 9, 3, d), x, h / 2, -W / 2, { rz: 0.7 })); }
  },
  snow: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h), a = mat('#EDF5FB', { rough: 0.9 }), b = mat('#CFE2F0', { rough: 0.7 });
    for (let r = 0; r < 3; r++) for (let x = -L / 2 + 25; x < L / 2; x += 50) out.add(at(box(46, h / 3 - 3, W - r * 4, (Math.round(x / 50) + r) % 2 ? a : b), x + (r % 2) * 8 - 4, h / 6 + (r * h) / 3, 0));
  },
  planter: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h), pot = mat('#DAD3C6', { rough: 0.6 }), leaf = mat('#3F7F3A', { rough: 0.95 }), gold = mat('#C9A45A', { metal: 0.6, rough: 0.35 });
    out.add(at(box(L, h * 0.55, W, pot), 0, h * 0.275, 0), at(box(L + 4, 6, W + 4, gold), 0, h * 0.55, 0));
    for (let x = -L / 2 + 22; x < L / 2 - 6; x += 30) out.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(23, 0), leaf), x, h * 0.72, (rnd(x) - 0.5) * W * 0.3, { ry: x }), at(ball(6, mat(['#E8506A', '#F2C23A', '#F6F6F6'][Math.floor(rnd(x + 4) * 3)])), x + 7, h * 0.93, 5));
  },
  bench: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h), w = mat('#9A6A3C', { rough: 0.7 }), m = mat('#3A3E46', { metal: 0.6, rough: 0.4 });
    for (let i = 0; i < 3; i++) out.add(at(box(L, 7, W * 0.25, w), 0, h * 0.5, -W * 0.3 + i * W * 0.3), at(box(L, 13, 6, w), 0, h * 0.62 + i * 14, -W * 0.45));
    for (const s of [-1, 0, 1]) out.add(at(box(8, h * 0.5, W * 0.9, m), s * L * 0.42, h * 0.25, 0), at(box(8, h, 8, m), s * L * 0.42, h * 0.5, -W * 0.45));
    out.add(at(box(L, h * 0.4, 6, m), 0, h * 0.24, 0));
  },
  kiosk: (c, h) => (out) => {
    const L = Math.max(c.w, c.h), W = Math.min(c.w, c.h), m = mat('#E8553A', { rough: 0.6 }), white = mat('#F6F3EC', { rough: 0.6 });
    out.add(at(box(L, h, W, white), 0, h / 2, 0), at(box(L + 4, 12, W + 10, m), 0, h - 6, 0));
    for (let x = -L / 2 + 16; x < L / 2; x += 32) out.add(at(box(16, h * 0.7, W + 3, m), x, h * 0.42, 0));
    for (let i = 0; i < 5; i++) out.add(at(cyl(8, 8, 20, mat(['#F2C23A', '#3A9BD8', '#54B06A'][i % 3])), -L * 0.36 + i * L * 0.18, h + 10, 0));
  },
};
export const hasCoverKind = (kind) => kind in COVER_KINDS;
/** 엄폐물 하나(kind): 긴 쪽이 w면 가로, h면 세로로 놓는다. userData.block은 깎일수록 어두워지는 몸통 */
export function makeSkinCover(c, height) {
  const parts = new THREE.Group(), out = new THREE.Group();
  COVER_KINDS[c.kind](c, height)(parts);
  fuse(parts);
  if (c.h > c.w) parts.rotation.y = Math.PI / 2;
  out.add(parts);
  out.userData.block = parts.children[0];
  return out;
}

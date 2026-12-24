import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/BufferGeometryUtils.js';
import { mat } from './models.js';
import { fuse, SOLID } from './assets3d.js';
import { surface, tiledBox, tiledFloor } from './surfaces.js';
import { box, cyl, ball, cone, at, tree } from './skins.js';
import { makeProp, itemGeometry } from './props.js';
import { makePoster, makeSign, glowSigns } from './posters.js';
import { makeVehicle } from './vehicles.js';
import { makeHeldGun } from './guns.js';
import { makePartPreview } from './parts.js';
import './cityprops.js';
import { cityPlan, WALK, BLOCK, ROAD, PITCH, COLS, ROWS, SHORE } from '../game/city.js';
import { ARMORIES, RACKS, LOBBY, BAGS } from '../game/lobby.js';
import { hourOf } from '../game/hub.js';
import { mallPlan } from '../game/arenas.js';
import { MALL } from '../game/mall.js';

/** 로비와 도시의 3D 모습. 벽·바닥·가구는 설계도(game/plan.js)에 적힌 대로 그린다 */
const rnd = (n) => { const v = Math.sin(n * 78.233 + 4.1) * 43758.5453; return v - Math.floor(v); };
const GLASS = new THREE.MeshStandardMaterial({ color: '#BFE4F4', transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide });

/** 비탈(계단·에스컬레이터): 비탈면을 따라 디딤판을 놓는다 */
function stairs(g, b) {
  const n = Math.max(6, Math.round((b.top - b.base) / 24)), x = b.ramp.axis === 'x', run = (x ? b.w : b.h) / n, rise = (b.top - b.base) / n, m = b.color ? mat(b.color, { rough: 0.6, metal: 0.3 }) : null;
  for (let i = 0; i < n; i++) {
    const along = (-(x ? b.w : b.h) / 2 + run * (i + 0.5)) * b.ramp.dir, y = b.base + rise * (i + 0.5), w = x ? run + 2 : b.w, d = x ? b.h : run + 2, h = Math.max(26, rise + 10);
    g.add(at(m ? box(w, h, d, m) : new THREE.Mesh(tiledBox(b.paint, w, h, d), surface(b.paint, b.tint)), b.x + (x ? along : 0), y - h / 2 + 4, b.y + (x ? 0 : along)));
  }
  // 옆 난간
  const L = Math.hypot(x ? b.w : b.h, b.top - b.base), tilt = Math.atan2(b.top - b.base, x ? b.w : b.h) * b.ramp.dir, rail = b.escalator ? mat('#16181C', { rough: 0.7 }) : mat('#2F8F6A', { rough: 0.5, metal: 0.4 });
  for (const s of [-1, 1]) { const r = x ? box(L, b.escalator ? 60 : 8, 9, rail) : box(9, b.escalator ? 60 : 8, L, rail); g.add(at(r, b.x + (x ? 0 : s * (b.w / 2 - 5)), (b.base + b.top) / 2 + (b.escalator ? 34 : 78), b.y + (x ? s * (b.h / 2 - 5) : 0), x ? { rz: tilt } : { rx: -tilt })); }
}

/** 설계도의 상자·소품·간판을 큰 것(shell)과 가까이서만 보이는 것(detail), 멀리서도 보이는 빌딩(far)으로 나눠 쌓는다 */
function construct(plan, shell, detail, far = shell) {
  const glass = [];
  for (const b of plan.boxes) {
    const g = b.detail ? detail : b.roof || b.far ? far : shell, H = b.top - b.base, y = (b.base + b.top) / 2;
    if (b.ramp) { stairs(g, b); continue; }
    if (b.glass) { const q = new THREE.BoxGeometry(b.w, H, b.h); q.translate(b.x, y, b.y); glass.push(q); if (H > 100) for (const e of [b.base + 6, b.top - 6]) g.add(at(box(b.w + 3, 12, b.h + 3, mat('#3A4048', { rough: 0.5, metal: 0.5 })), b.x, e, b.y)); continue; }
    if (b.floor) {
      if (b.round) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), surface(b.paint, b.tint)); m.scale.set(b.w, b.h, 1); g.add(at(m, b.x, b.top, b.y, { rx: -Math.PI / 2 })); } else if (b.paint) g.add(tiledFloor(b.paint, b.w, b.h, [b.x, b.top, b.y], { tint: b.tint })); else { const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), mat(b.color, { rough: b.rough ?? 0.75, metal: 0.02 })); g.add(at(m, b.x, b.top, b.y, { rx: -Math.PI / 2 })); }
      continue;
    }
    if (b.paint) {
      const side = Math.abs(H) > 60 && !b.slab;
      g.add(at(new THREE.Mesh(tiledBox(b.paint, b.w, H, b.h, { faces: side && b.roof ? 'sides' : 'all', shift: Math.floor(rnd(b.x + b.y) * 9) }), surface(b.paint, b.tint)), b.x, y, b.y));
      if (b.roof) { // 옥상: 난간과 물탱크·환풍기
        g.add(tiledFloor('concrete', b.w, b.h, [b.x, b.top, b.y], { tint: '#A8ADB4' }));
        const rail = mat('#C9CED6', { rough: 0.8 }), k = rnd(b.x * 0.3 + b.y);
        for (const s of [-1, 1]) g.add(at(box(b.w + 16, 46, 16, rail), b.x, b.top + 20, b.y + s * b.h / 2), at(box(16, 46, b.h + 16, rail), b.x + s * b.w / 2, b.top + 20, b.y));
        if (k > 0.35) g.add(at(cyl(80, 80, 130, mat('#8A5A3A', { rough: 0.9 }), 14), b.x + b.w * 0.2, b.top + 120, b.y - b.h * 0.2), at(cone(92, 50, mat('#5E3E2A', { rough: 0.9 }), 14), b.x + b.w * 0.2, b.top + 210, b.y - b.h * 0.2)); else g.add(at(box(190, 90, 150, rail), b.x - b.w * 0.2, b.top + 45, b.y), at(cyl(4, 5, 260, rail, 6), b.x - b.w * 0.2, b.top + 220, b.y));
      }
    } else g.add(at(box(b.w, H, b.h, mat(b.color, { rough: b.rough ?? 0.8, metal: 0.02, ...(b.glow ? { emissive: b.glow } : {}) })), b.x, y, b.y));
  }
  for (const q of plan.props) (q.detail ? detail : shell).add(makeProp(q));
  for (const s of plan.signs) {
    shell.add(s.poster ? makePoster(s) : makeSign(s));
    if (s.stand) shell.add(at(box(24, 330, 24, mat('#3A4048')), s.x, 100, s.y - 12)); // 세워 둔 간판의 다리
  }
  return glass;
}
/** 바닥에 은은하게 번지는 등불 빛 */
let warmPool = null;
function addPools(group, list, cell) {
  if (!list?.length) return;
  if (!warmPool) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 1, 32, 32, 31); q.addColorStop(0, 'rgba(255,206,140,.62)'); q.addColorStop(0.45, 'rgba(255,180,100,.24)'); q.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    warmPool = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 });
  }
  const zones = new Map();
  for (const p of list) { const q = new THREE.PlaneGeometry(p.r * 2, p.r * 2); q.rotateX(-Math.PI / 2); q.translate(p.x, p.z + 2, p.y); const k = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`; if (!zones.has(k)) zones.set(k, []); zones.get(k).push(q); }
  for (const z of zones.values()) { const m = new THREE.Mesh(mergeGeometries(z), warmPool); m.renderOrder = 1; group.add(m); }
}
/** 칸마다 나눠 합친 유리 */
function addGlass(group, list, cell) {
  const zones = new Map();
  for (const g of list) { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), k = `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`; if (!zones.has(k)) zones.set(k, []); zones.get(k).push(g); }
  const out = [];
  for (const z of zones.values()) { const m = new THREE.Mesh(mergeGeometries(z), GLASS); m.renderOrder = 2; group.add(m); out.push(m); }
  return out;
}
/** 같은 도형을 여러 자리에. places: [x, y, z, turn, k] */
function scatter(geometry, material, places, shadow = true) {
  const m = new THREE.InstancedMesh(geometry, material, places.length), o = new THREE.Object3D();
  places.forEach(([x, y, z, turn = 0, k = 1], i) => { o.position.set(x, y, z); o.rotation.set(0, turn, 0); o.scale.setScalar(k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = shadow; m.receiveShadow = shadow; m.computeBoundingSphere();
  return m;
}
const merged = (build) => { const g = new THREE.Group(); build(g); fuse(g); return g.children[0].geometry; };

// ── 하루의 빛 ──
const HOURS = [ // 시각, 하늘 위, 하늘 아래, 해·달빛 색, 세기, 하늘빛(위·아래·세기), 밤(0~1), 안개
  [0, '#050A1E', '#141E3E', '#9FB6EA', 0.9, '#5A6CA4', '#3A3E4C', 1.0, 1, '#10182E'], [4.8, '#0A1230', '#2A2E58', '#9FB6EA', 0.8, '#6072A8', '#3E404E', 1.0, 1, '#1E2442'],
  [6, '#3A5CA8', '#FFB27A', '#FFC48A', 1.9, '#B8C4E8', '#8A7A70', 1.0, 0.35, '#E0A888'], [7.5, '#3E86DC', '#DCEBFA', '#FFEBCB', 2.9, '#D0E2FA', '#A8A496', 1.0, 0, '#CFE0F0'],
  [12, '#2F78DC', '#CBE4FA', '#FFF6E4', 3.2, '#D8E8FF', '#B0AC9E', 1.0, 0, '#CADDF0'], [16.5, '#3A7CD4', '#E8E4D8', '#FFE6BC', 2.8, '#D4E0F6', '#AAA090', 1.0, 0, '#DCDCD4'],
  [18.4, '#3E4A9C', '#FF9A5A', '#FFA868', 2.0, '#C0B4DC', '#8A7068', 1.0, 0.45, '#D88C6C'], [19.6, '#141C48', '#5A4678', '#B0A8E0', 0.9, '#7880B8', '#48445A', 1.0, 1, '#38305A'], [24, '#050A1E', '#141E3E', '#9FB6EA', 0.9, '#5A6CA4', '#3A3E4C', 1.0, 1, '#10182E'],
];
const c1 = new THREE.Color(), c2 = new THREE.Color();
function lookAt(h) {
  const i = Math.max(0, HOURS.findIndex((q) => q[0] > h) - 1), a = HOURS[i], b = HOURS[i + 1], k = (h - a[0]) / (b[0] - a[0]);
  const mix = (n) => (typeof a[n] === 'number' ? a[n] + (b[n] - a[n]) * k : `#${c1.set(a[n]).lerp(c2.set(b[n]), k).getHexString()}`);
  // 해는 6시에 떠서 18시 40분쯤 지고, 밤에는 달이 뜬다
  const day = h > 5.6 && h < 19, p = day ? (h - 5.6) / 13.4 : ((h < 12 ? h + 24 : h) - 19) / 10.6, a2 = Math.PI * p;
  return { top: mix(1), low: mix(2), sun: mix(3), power: mix(4), up: mix(5), down: mix(6), hemi: mix(7), night: mix(8), fog: mix(9), day, dir: [Math.cos(a2) * 0.85, Math.max(0.16, Math.sin(a2)), 0.42] };
}
function makeDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    uniforms: { top: { value: new THREE.Vector3() }, low: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Vector3(1, 1, 1) }, night: { value: 0 }, time: { value: 0 }, day: { value: 1 } },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top, low, sunDir, sunCol; uniform float night, time, day;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 v = normalize(d); float up = max(v.y, 0.0);
        vec3 c = mix(low, top, pow(up, 0.55));
        float s = dot(v, normalize(sunDir));
        c += sunCol * (pow(max(s, 0.0), 8.0) * 0.22 + pow(max(s, 0.0), 90.0) * 0.4) * mix(0.35, 1.0, day);
        c = mix(c, day > 0.5 ? vec3(1.0, 0.98, 0.9) : vec3(0.93, 0.95, 1.0), smoothstep(day > 0.5 ? 0.9988 : 0.9992, day > 0.5 ? 0.9992 : 0.9995, s));
        vec3 g = floor(v * 190.0); float st = step(0.9972, hash(g)) * night * smoothstep(0.02, 0.25, v.y);
        c += st * (0.55 + 0.45 * sin(time * 2.0 + hash(g + 3.0) * 40.0));
        if (v.y > 0.03) { vec2 q = v.xz / (v.y + 0.16) * 2.1 + time * 0.006; float n = n2(q) * 0.55 + n2(q * 2.3) * 0.28 + n2(q * 5.1) * 0.17; float k = smoothstep(0.52, 0.8, n) * smoothstep(0.03, 0.2, v.y); c = mix(c, mix(vec3(1.0), low, 0.35 + 0.45 * night) * mix(1.0, 0.45, night), k * 0.75); }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), m);
  dome.frustumCulled = false; dome.renderOrder = -10;
  return dome;
}
const setVec = (u, hex) => { c1.set(hex); c1.getRGB(u.value.rgb ??= {}, THREE.SRGBColorSpace); u.value.set(u.value.rgb.r, u.value.rgb.g, u.value.rgb.b); };

/** 구역 한 벌의 3D 조각. 설계도(template)마다 한 번만 만들어 같은 구역끼리, 다음에 다시 올 때도 함께 쓴다 */
const kits = new Map();
const curb = () => mat('#C2C6CC', { rough: 0.9, metal: 0 });
function kitOf(tpl) {
  if (kits.has(tpl)) return kits.get(tpl);
  const shell = new THREE.Group(), detail = new THREE.Group(), far = new THREE.Group();
  if (tpl.zone !== 'bridge') {
    shell.add(tiledFloor('paving', tpl.w + WALK * 2, tpl.h + WALK * 2, [0, 1.2, 0], { tint: '#D9D6CF' }));
    for (const s of [-1, 1]) shell.add(at(box(tpl.w + WALK * 2, 9, 10, curb()), 0, 2, s * (tpl.h / 2 + WALK)), at(box(10, 9, tpl.h + WALK * 2, curb()), s * (tpl.w / 2 + WALK), 2, 0));
  }
  const glass = construct(tpl, shell, detail, far);
  for (const c of tpl.parked) { const v = makeVehicle(c.kind, c.color); v.position.set(c.x, 0, c.y); v.rotation.y = -c.turn; shell.add(v); }
  fuse(shell, { cell: tpl.w > 3000 ? 3600 : 0 }); fuse(detail, { cell: 1800, cast: false }); fuse(far);
  addGlass(shell, glass, 3600); addPools(detail, tpl.pools, 1800);
  const pieces = (g) => g.children.map((m) => {
    m.updateMatrix(); if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const q = m.geometry.boundingSphere.clone().applyMatrix4(m.matrix);
    return { m, c: q.center, r: q.radius };
  });
  const kit = { shell: pieces(shell), detail: pieces(detail), far: pieces(far) };
  kits.set(tpl, kit);
  return kit;
}
const VIEW = { shell: 7600, far: 15000, detail: 2100, lamps: 6400 };

export function buildCity(group, match, tools) {
  const plan = cityPlan(), W = COLS * PITCH + ROAD, cx = W / 2;
  tools.setFog(3200, 14500);
  const dome = makeDome(); group.add(dome);
  // ── 바닥: 들판·도로·바다 ──
  const ground = new THREE.Group();
  ground.add(tiledFloor('grass', W + 40000, SHORE + 20000, [cx, -14, SHORE / 2 - 10000], { tint: '#8FA878' }), tiledFloor('asphalt', W, SHORE, [cx, 0, SHORE / 2], { tint: '#A4A7AD' }), tiledFloor('water', W + 40000, 22000, [cx, -62, SHORE + 11000], { tint: '#8FD0EC' }));
  ground.add(at(box(W + 40000, 70, 30, mat('#A9A69C', { rough: 0.95, metal: 0 })), cx, -36, SHORE - 14));
  const metal = mat('#C9D2DA', { rough: 0.5, metal: 0.4 });
  for (const [a, b] of plan.rails) { ground.add(at(box(b - a, 8, 10, metal), (a + b) / 2, 84, SHORE - 20), at(box(b - a, 6, 8, metal), (a + b) / 2, 48, SHORE - 20)); }
  fuse(ground, { cast: false });
  // 차선과 횡단보도: 도로 한 도막을 만들어 자리마다 복제한다(다섯 칸씩 묶어 안 보이는 곳은 그리지 않는다)
  const white = mat('#E6E8EA', { rough: 0.8, metal: 0 }), yellow = mat('#EBBE45', { rough: 0.8, metal: 0 });
  const marks = merged((g) => { for (const s of [-1, 1]) { g.add(at(box(7, 1.6, BLOCK, yellow), s * 9, 1.4, 0)); for (let k = -4; k < 4; k++) g.add(at(box(44, 1.6, 150, white), 38 + k * 76, 1.4, s * (BLOCK / 2 - 30))); } });
  const paved = (x, y) => plan.lots.some((l) => Math.abs(x - l.x) < l.w / 2 + WALK && Math.abs(y - l.y) < l.h / 2 + WALK), roads = new Map();
  const mark = (x, y, turn, i, j) => { if (paved(x, y)) return; const k = `${Math.floor(i / 5)},${Math.floor(j / 5)}`; if (!roads.has(k)) roads.set(k, []); roads.get(k).push([x, 0, y, turn]); };
  for (let i = 0; i <= COLS; i++) for (let j = 0; j < ROWS; j++) mark(i * PITCH + ROAD / 2, j * PITCH + ROAD + BLOCK / 2, 0, i, j);
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < COLS; i++) mark(i * PITCH + ROAD + BLOCK / 2, j * PITCH + ROAD / 2, Math.PI / 2, i, j);
  for (const list of roads.values()) ground.add(scatter(marks, SOLID, list, false));
  // 공항 활주로
  const R = plan.runway, strip = new THREE.Group();
  strip.add(tiledFloor('asphalt', R.w, R.h, [R.x, 4, R.y], { tint: '#6A6D74' }));
  for (let x = -R.w / 2 + 500; x < R.w / 2 - 300; x += 420) strip.add(at(box(220, 1, 16, white), R.x + x, 5, R.y));
  for (const s of [-1, 1]) for (let k = -4; k <= 4; k++) strip.add(at(box(260, 1, 26, white), R.x + s * (R.w / 2 - 170), 5, R.y + k * 48));
  fuse(strip, { cast: false });
  // 도시 밖의 산: 멀리 안개 속에 보이도록 사람을 따라 움직인다(남쪽 바다 쪽은 비운다)
  const hills = new THREE.Group();
  for (let i = 0; i < 26; i++) { const a = Math.PI + (i / 25) * Math.PI, h = 1500 + rnd(i + 9) * 2600; hills.add(at(cone(2600 + rnd(i + 4) * 1800, h, mat(i % 3 ? '#5E7A5A' : '#6E8A78', { rough: 1, metal: 0 }), 7), Math.cos(a) * 19000, h / 2 - 200, Math.sin(a) * 19000, { ry: i })); }
  fuse(hills, { cast: false });
  group.add(ground, strip, hills);
  // ── 가로등과 나무: 기둥·등·바닥의 빛 웅덩이(밤에만 켜진다). 구역마다 묶어 가까이 가면 놓는다 ──
  const steel = mat('#4A5A5E', { metal: 0.6, rough: 0.5 });
  const pole = merged((g) => g.add(at(cyl(7, 12, 540, steel, 8), 0, 270, 0), at(box(200, 8, 8, steel), 96, 536, 0), at(box(80, 12, 30, steel), 190, 534, 0), at(cyl(20, 24, 26, steel, 10), 0, 13, 0)));
  const lampMat = new THREE.MeshBasicMaterial({ color: '#FFE2A0' }), poolTex = tools.canvasTexture(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 63); q.addColorStop(0, 'rgba(255,214,140,.8)'); q.addColorStop(0.5, 'rgba(255,190,100,.28)'); q.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 });
  const head = new THREE.BoxGeometry(64, 5, 24); head.translate(190, 526, 0);
  const pg = new THREE.PlaneGeometry(1000, 1000); pg.rotateX(-Math.PI / 2); pg.translate(190, 7, 0);
  const kinds = [0, 1, 2].map((i) => merged((g) => tree(g, 0, 0, 0, 1.5, i + 2, ['#4F8A3C', '#6A9A44', '#3E7A46'][i])));
  const byPlace = (list) => { const out = new Map(); for (const t of list) { if (!out.has(t.n)) out.set(t.n, []); out.get(t.n).push(t); } return out; };
  const lampsAt = byPlace(plan.lamps), treesAt = byPlace(plan.trees);
  /** 놓인 구역: 처음 가까이 갔을 때 메시를 만들고, 멀어지면 장면에서 뺀다 */
  const places = plan.places.map((q) => ({ ...q, hw: q.tpl.w / 2, hh: q.tpl.h / 2, on: {}, sets: {} }));
  const put = (list, x, y) => { const g = new THREE.Group(); g.position.set(x, 0, y); for (const { m, c, r } of list) { const k = new THREE.Mesh(m.geometry, m.material); k.position.copy(m.position); k.quaternion.copy(m.quaternion); k.scale.copy(m.scale); k.castShadow = m.castShadow; k.receiveShadow = m.receiveShadow; k.renderOrder = m.renderOrder; k.userData.ball = [c.x + x, c.z + y, r]; g.add(k); } return g; };
  const make = {
    shell: (q) => put(kitOf(q.tpl).shell, q.x, q.y), far: (q) => put(kitOf(q.tpl).far, q.x, q.y), detail: (q) => put(kitOf(q.tpl).detail, q.x, q.y),
    lamps: (q) => {
      const g = new THREE.Group(), spots = (lampsAt.get(q.n) ?? []).map((l) => [l.x, 0, l.y, -l.turn]), wood = (treesAt.get(q.n) ?? []).map((t, k) => [t.x, 0, t.y, k, t.k]);
      if (spots.length) { const pool = scatter(pg, poolMat, spots, false); pool.renderOrder = 1; g.userData.pool = pool; g.add(scatter(pole, SOLID, spots), scatter(head, lampMat, spots, false), pool); }
      if (wood.length) g.add(scatter(kinds[q.n % 3], SOLID, wood));
      return g;
    },
  };
  const city = new THREE.Group(); group.add(city);
  let lit = false;
  /** 사람 가까이의 구역만 장면에 둔다 */
  const stream = (people) => {
    for (const q of places) {
      const d = Math.min(...people.map((p) => Math.hypot(Math.max(0, Math.abs(p.x - q.x) - q.hw), Math.max(0, Math.abs(p.y - q.y) - q.hh))));
      for (const k of ['far', 'shell', 'lamps', 'detail']) {
        const near = d < VIEW[k] + (q.on[k] ? 300 : 0);
        if (near === !!q.on[k]) continue;
        if (near) city.add(q.sets[k] ??= make[k](q)); else city.remove(q.sets[k]);
        q.on[k] = near;
        if (q.sets[k].userData.pool) q.sets[k].userData.pool.visible = lit;
      }
      if (q.on.detail) for (const m of q.sets.detail.children) { const [x, z, r] = m.userData.ball; m.visible = Math.min(...people.map((p) => Math.hypot(p.x - x, p.y - z))) - r < VIEW.detail; }
    }
  };
  // ── 물건: 가까운 것만 종류별로 ──
  const stock = plan.spots.filter((s) => s.kind === 'item'), byItem = new Map();
  for (const s of stock) { if (!byItem.has(s.item)) byItem.set(s.item, []); byItem.get(s.item).push(s); }
  const piles = [...byItem].map(([id, list]) => { const m = new THREE.InstancedMesh(itemGeometry(id), SOLID, Math.min(list.length, 160)); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; group.add(m); return { m, list }; });
  // ── 자동차 ──
  const cars = (match.hub?.cars ?? []).map((c) => { const v = makeVehicle(c.kind, c.color); group.add(v); return v; }), own = makeVehicle('cabrio', '#E8302A');
  group.add(own);
  const beamMat = poolMat.clone(), beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(620, 300).rotateX(-Math.PI / 2).translate(480, 9, 0), beamMat, cars.length + 1);
  beams.frustumCulled = false; group.add(beams);
  // 우리 집 TV
  const screens = [0, 1, 2].map((i) => tools.canvasTexture(256, 144, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, ['#1E4AA0', '#7A2E8A', '#0E3A2A'][i]); q.addColorStop(1, ['#8FD0F6', '#F28C5A', '#6AD08A'][i]); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#FFF'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(['오늘의 날씨 맑음', '총 게임 결승전!', '좀비 다큐멘터리'][i], w / 2, 80); }));
  const tvSpot = plan.tv, tv = new THREE.Mesh(new THREE.PlaneGeometry(216, 118), new THREE.MeshBasicMaterial({ map: screens[0] }));
  at(tv, tvSpot.x - 6, tvSpot.z + 74, tvSpot.y, { ry: -Math.PI / 2 }); group.add(tv);
  // 뜨고 내리는 비행기
  const jet = makeProp({ kind: 'plane', x: 0, y: 0, color: '#8A5CC0' }); fuse(jet); group.add(jet);

  const towers = new Set([...new Set(plan.places.map((q) => q.tpl))].flatMap((t) => t.boxes).filter((b) => ['office', 'hotel'].includes(b.paint)).map((b) => surface(b.paint, b.tint)));
  // 밤에 건물 안으로 들어가면 켜지는 실내등(사람을 따라온다)
  const indoor = new THREE.PointLight('#FFE6BC', 0, 1900, 2); group.add(indoor);
  const covered = (p) => m0.highs.some((h) => !h.wall && (h.base ?? 0) > (p.z ?? 0) + 150 && (h.base ?? 0) < (p.z ?? 0) + 700 && Math.abs(p.x - h.x) < h.w / 2 && Math.abs(p.y - h.y) < h.h / 2), m0 = match;
  const mallLot = plan.lots.find((l) => l.zone === 'mall'), inMall = (p) => !p.ride && Math.abs(p.x - mallLot.x) < MALL.w / 2 && Math.abs(p.y - (mallLot.y - 850)) < MALL.h / 2;
  let dim = 0; // 쇼핑몰 안에서는 하늘빛을 줄이고 등불 빛으로
  const o = new THREE.Object3D();
  let last = -1, tick = 0, taken = -1, eyeX = 0, eyeY = 0;
  for (const t of new Set(plan.places.map((q) => q.tpl))) kitOf(t); // 들어올 때 한꺼번에 만든다
  return { moving: [...group.children], update(m, time, still) {
    const hub = m.hub, people = hub.people ?? m.players.filter((p) => !p.npc);
    // 하늘과 빛은 0.25초마다
    const wish = people.some(inMall) ? 1 : 0, turning = Math.abs(wish - dim) > 0.001;
    if (turning) dim += Math.sign(wish - dim) * Math.min(Math.abs(wish - dim), 0.05);
    if (turning || Math.abs(hub.clock - last) > 0.25) {
      last = hub.clock;
      const k = lookAt(hourOf(hub.clock)), u = dome.material.uniforms;
      setVec(u.top, k.top); setVec(u.low, k.low); setVec(u.sunCol, k.sun); u.sunDir.value.set(...k.dir); u.night.value = k.night; u.day.value = k.day ? 1 : 0;
      const warm = (hex, to) => `#${c1.set(hex).lerp(c2.set(to), dim).getHexString()}`, env = 0.5 - k.night * 0.28;
      tools.light({ sun: k.sun, power: k.power * (1 - dim * 0.65), dir: k.dir, up: warm(k.up, '#F0DCC4'), down: warm(k.down, '#8A7864'), hemi: k.hemi + (1.15 - k.hemi) * dim, env: env + (0.16 - env) * dim, fog: k.fog });
      const on = k.night > 0.3;
      lampMat.color.set(on ? '#FFE2A0' : '#8A8F94'); beams.visible = lit = on; for (const q of places) if (q.sets.lamps?.userData.pool) q.sets.lamps.userData.pool.visible = on; poolMat.opacity = 0.75 * k.night; beamMat.opacity = 0.7 * k.night;
      glowSigns(0.12 + k.night * 0.75);
      for (const t of towers) t.emissiveIntensity = 0.08 + k.night * 1.05;
    }
    dome.material.uniforms.time.value = still ? 0 : time;
    const near = (x, z) => Math.min(...people.map((p) => Math.hypot(p.x - x, p.y - z)));
    const jump = Math.hypot(people[0].x - eyeX, people[0].y - eyeY) > 400;
    if (tick++ % 12 === 0 || jump || taken !== hub.taken.size) {
      const guest = people.find((p) => !p.ride && covered(p));
      indoor.intensity = guest ? 420000 * (inMall(guest) ? 0.5 : 0.25 + dome.material.uniforms.night.value) : 0;
      if (guest) indoor.position.set(guest.x, (guest.z ?? 0) + 250, guest.y);
      taken = hub.taken.size; eyeX = people[0].x; eyeY = people[0].y;
      stream(people); hills.position.set(eyeX, 0, eyeY);
      for (const { m: pile, list } of piles) {
        let n = 0;
        for (const s of list) { if (n >= pile.instanceMatrix.count || hub.taken.has(s.id) || near(s.x, s.y) > 2300) continue; o.position.set(s.x, s.z, s.y); o.rotation.set(0, rnd(s.x) * 6, 0); o.scale.setScalar(1.25); o.updateMatrix(); pile.setMatrixAt(n++, o.matrix); }
        pile.count = n; pile.instanceMatrix.needsUpdate = true;
      }
    }
    const drive = (v, c, i) => {
      v.visible = near(c.x, c.y) < 9000; v.position.set(c.x, 0, c.y); v.rotation.y = -c.dir;
      for (const w of v.userData.wheels) w.rotation.z = -c.roll / 35;
      o.position.set(c.x, 0, c.y); o.rotation.set(0, -c.dir, 0); o.scale.setScalar(v.visible ? 1 : 0); o.updateMatrix(); beams.setMatrixAt(i, o.matrix);
    };
    hub.cars.forEach((c, i) => { if (cars[i]) drive(cars[i], c, i); });
    drive(own, hub.car, cars.length); beams.instanceMatrix.needsUpdate = true;
    if (!(hub.car.riders.length || hub.car.v)) { o.scale.setScalar(0); o.updateMatrix(); beams.setMatrixAt(cars.length, o.matrix); }
    tv.visible = hub.tv; tv.material.map = screens[Math.floor(time / 5) % 3];
    // 1분마다 한 대가 활주로를 달려 날아오른다
    const f = (still ? 0 : time) % 60, run = Math.min(1, f / 9), x = R.x - R.w / 2 + 500 + run * run * (R.w - 900) + Math.max(0, f - 9) * 1500, up = Math.max(0, f - 7) ** 2 * 34;
    jet.visible = f < 26; jet.position.set(x, Math.min(up, 6000), R.y); jet.rotation.set(0, 0, Math.min(0.28, Math.max(0, f - 6.6) * 0.12));
  } };
}

// ── 대형쇼핑몰 맵: 도시의 쇼핑몰과 같은 설계도 ──
export function buildMallStage(group, match, tools) {
  const plan = mallPlan(), B = match.bounds, cx = (B.minX + B.maxX) / 2, cy = (B.minY + B.maxY) / 2, x = cx, y = B.minY + MALL.back + MALL.h / 2;
  tools.setFog(4200, 17000);
  const shell = new THREE.Group(), detail = new THREE.Group();
  shell.add(tiledFloor('asphalt', 26000, 22000, [cx, 0, cy], { tint: '#A4A7AD' }), tiledFloor('paving', MALL.w + 700, MALL.h + 700, [x, 1, y], { tint: '#C9C6BE' }));
  const glass = construct(plan, shell, detail);
  for (const c of plan.parked) { const v = makeVehicle(c.kind, c.color); v.position.set(c.x, 0, c.y); v.rotation.y = -c.turn; shell.add(v); }
  // 진열된 물건
  const byItem = new Map(); for (const s of plan.spots) if (s.kind === 'item') { if (!byItem.has(s.item)) byItem.set(s.item, []); byItem.get(s.item).push([s.x, s.z, s.y, rnd(s.x) * 6, 1.25]); }
  // 길 건너 저녁 도시
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r = 1 + rnd(i) * 0.25, h = 1300 + rnd(i + 7) * 2600, b = tools.cityBuilding(900 + rnd(i + 3) * 500, h, 900 + rnd(i + 5) * 500, i); b.position.set(cx + Math.cos(a) * 8600 * r, 0, cy + Math.sin(a) * 7200 * r); shell.add(b); }
  const wood = []; for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, u = (Math.floor(i / 2) / 10 - 0.5) * (B.maxX - B.minX); wood.push([cx + u, 0, s > 0 ? B.maxY + 260 : B.minY - 260, i, 1.1]); }
  fuse(shell, { cell: 3000 }); fuse(detail, { cell: 1800, cast: false });
  addGlass(shell, glass, 3600); addPools(detail, plan.pools, 1800);
  const goods = [...byItem].map(([id, list]) => scatter(itemGeometry(id), SOLID, list, false));
  // 따뜻한 등 네 개: 홀과 양쪽 전시장, 유리 탑
  const lights = [[x, 640, y, 1.1, 3000], [x - 2900, 560, y, 0.9, 2700], [x + 2900, 560, y, 0.9, 2700], [x + MALL.tower.x, 700, y + MALL.h / 2 + 420, 0.8, 2200]].map(([a, h, b, k, r]) => { const l = new THREE.PointLight('#FFD2A0', k * 420000, r, 2); l.position.set(a, h, b); return l; });
  group.add(shell, detail, scatter(merged((g) => tree(g, 0, 0, 0, 1.5, 3, '#4F7A3C')), SOLID, wood), ...goods, ...lights);
  glowSigns(0.6);
  return { moving: [...group.children], update(m0) {
    const eyes = m0.players.filter((p) => !p.ai && !p.zombie);
    for (const m of detail.children) { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); const q = m.geometry.boundingSphere; m.visible = !eyes.length || Math.min(...eyes.map((p) => Math.hypot(p.x - q.center.x, p.y - q.center.z))) - q.radius < 2600; }
  } };
}

// ── 로비 ──
export function buildLobby(group, match, tools) {
  const hub = match.hub, plan = hub.plan, { minX, maxX, minY, maxY, height: H } = LOBBY, W = maxX - minX, D = maxY - minY, room = new THREE.Group();
  tools.setFog(6000, 20000);
  const gold = mat('#D9A93A', { metal: 0.85, rough: 0.25 }), dark = mat('#2A1F3E', { rough: 0.6 }), wood = mat('#5E3A24', { rough: 0.5 }), panel = surface('planks', '#8A5A48'), paper = surface('wallpaper', '#5A3F86'), brass = mat('#C9963A', { metal: 0.8, rough: 0.35 });
  // 바닥·천장·벽(아래는 나무 판, 위는 보라 벽지)
  room.add(tiledFloor('marble', W, D, [0, 0, 0], { tint: '#E6DAD8' }), at(new THREE.Mesh(new THREE.CircleGeometry(470, 48), mat('#6A2A3E', { rough: 0.95, metal: 0 })), 0, 1.4, 0, { rx: -Math.PI / 2 }), at(new THREE.Mesh(new THREE.RingGeometry(430, 450, 48), gold), 0, 2.2, 0, { rx: -Math.PI / 2 }));
  room.add(at(box(W, 20, D, mat('#6A5490', { rough: 0.9, emissive: '#2E2246' })), 0, H + 10, 0));
  for (const [w, d, x, z] of [[W, 30, 0, minY - 15], [W, 30, 0, maxY + 15], [30, D, minX - 15, 0], [30, D, maxX + 15, 0]]) {
    room.add(at(new THREE.Mesh(tiledBox('wallpaper', w, H - 150, d), paper), x, 150 + (H - 150) / 2, z), at(new THREE.Mesh(tiledBox('planks', w + 8, 150, d + 8), panel), x, 75, z), at(box(w + 12, 10, d + 12, gold), x, 152, z), at(box(w + 20, 22, d + 20, gold), x, H - 12, z));
  }
  for (let x = minX + 400; x < maxX; x += 800) room.add(at(box(34, 40, D, wood), x, H - 20, 0));
  for (const x of [-900, 900]) for (const z of [-560, 560]) room.add(at(cyl(56, 56, H, surface('marble', '#D8C6E0'), 22), x, H / 2, z), at(cyl(78, 78, 30, gold, 22), x, 15, z), at(cyl(78, 78, 30, gold, 22), x, H - 30, z));
  // 석상
  room.add(makeProp({ kind: 'statue', x: 0, y: 0, turn: Math.PI / 2, k: 1.45 }), at(box(200, 46, 5, dark), 0, 66, 119));
  room.add(makeSign({ x: 0, y: 122, z: 66, w: 190, h: 40, turn: Math.PI / 2, text: '모드 · 맵 고르기', back: '#2A1F4E' }));
  // 무기고: 벽판·선반·이름표·유리 진열장
  const cases = [];
  ARMORIES.forEach((a) => {
    const s = Math.sin(a.turn), z = a.y + s * 10;
    room.add(at(box(1020, 470, 16, mat('#C9A878', { rough: 0.85, emissive: '#4A3418' })), a.x, 385, z), at(box(1050, 16, 26, gold), a.x, 624, z + s * 5), at(box(1050, 16, 26, gold), a.x, 146, z + s * 5));
    for (const e of [-1, 1]) room.add(at(box(16, 490, 26, gold), a.x + e * 520, 385, z + s * 5));
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) for (const k of [-1, 1]) room.add(at(box(8, 8, 30, brass), a.x + (c ? 1 : -1) * 252 + k * 60, 540 - r * 84, z + s * 18));
    room.add(makeSign({ x: a.x, y: z + s * 14, z: 668, w: 420, h: 66, turn: a.turn, text: a.name, back: '#5A2A3E' }));
    room.add(at(box(980, 74, 110, wood), a.x, 37, a.y + s * 56), at(box(984, 5, 114, gold), a.x, 76, a.y + s * 56), at(box(960, 3, 96, mat('#7A2E4A', { rough: 1 })), a.x, 79, a.y + s * 56));
    const pane = new THREE.Mesh(new THREE.BoxGeometry(976, 40, 106), GLASS); at(pane, a.x, 99, a.y + s * 56); cases.push(pane);
  });
  // 도시로 나가는 문
  room.add(at(box(440, 520, 20, wood), 0, 260, maxY - 6), at(box(480, 24, 34, gold), 0, 530, maxY - 6), makeSign({ x: 0, y: maxY - 24, z: 590, w: 520, h: 84, turn: -Math.PI / 2, text: '도시로 나가는 문', back: '#1F6B4C' }));
  for (const s of [-1, 1]) room.add(at(box(190, 470, 8, mat('#8FD4F6', { emissive: '#3A7FA8', rough: 0.1 })), s * 104, 240, maxY - 19), at(box(8, 90, 14, gold), s * 18, 230, maxY - 26));
  // 작업대·안내대
  room.add(makeProp({ kind: 'counter', x: 620, y: maxY - 60, turn: Math.PI, wide: 300 }), makeSign({ x: 620, y: maxY - 14, z: 330, w: 360, h: 74, turn: -Math.PI / 2, text: '총기 개조 작업실', back: '#7A4A1E' }), makeProp({ kind: 'counter', x: -620, y: maxY - 60, turn: Math.PI, wide: 300 }), makeSign({ x: -620, y: maxY - 14, z: 330, w: 360, h: 74, turn: -Math.PI / 2, text: '전체 메뉴 · 설정', back: '#2B4F7A' }));
  // 재즈 피아노 무대
  room.add(at(new THREE.Mesh(tiledBox('planks', 460, 40, 560), surface('planks', '#C98A5A')), -1640, 20, 0), at(box(470, 8, 570, gold), -1640, 38, 0), makeProp({ kind: 'piano', x: -1640, y: -40, z: 42, turn: 0 }), makeProp({ kind: 'plant', x: -1800, y: 220, z: 40, big: true }), makeSign({ x: minX + 8, y: 0, z: 470, w: 440, h: 90, turn: 0, text: 'JAZZ NIGHT', back: '#7A1E3E' }));
  for (const [x, z] of [[-420, -760], [420, -760], [-420, 760], [420, 760]]) room.add(makeProp({ kind: 'sofa', x, y: z, turn: z < 0 ? Math.PI / 2 : -Math.PI / 2, color: '#7A2E4A', wide: 250 }), makeProp({ kind: 'plant', x: x + 190 * Math.sign(x), y: z, big: true }));
  for (const s of plan.signs) { room.add(makePoster(s)); const c = Math.cos(s.turn), n = Math.sin(s.turn), f = Math.abs(c) > 0.5 ? box(14, s.h + 36, s.w + 36, gold) : box(s.w + 36, s.h + 36, 14, gold); room.add(at(f, s.x - c * 9, s.z, s.y - n * 9)); }
  // 등: 천장 등과 큰 샹들리에
  const bulb = mat('#FFE9B8', { emissive: '#FFC860' });
  for (const x of [-1500, -500, 500, 1500]) for (const z of [-900, 900]) room.add(at(cyl(46, 60, 14, bulb, 18), x, H - 48, z), at(cyl(66, 66, 8, gold, 18), x, H - 38, z));
  room.add(at(cyl(5, 5, 90, gold, 8), 0, H - 60, 0));
  for (const [r, y, n] of [[240, H - 120, 16], [150, H - 86, 10]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 7, 8, 40), gold); room.add(at(t, 0, y, 0, { rx: Math.PI / 2 })); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; room.add(at(ball(13, bulb, 10, 8), Math.cos(a) * r, y + 18, Math.sin(a) * r)); } }
  // 샌드백 받침과 점수판
  BAGS.forEach((b) => room.add(at(box(260, 14, 260, dark), b.x, 7, b.y), at(box(18, 640, 18, wood), b.x + 130, 320, b.y), at(box(170, 18, 18, wood), b.x + 60, 640, b.y)));
  fuse(room, { cast: true });
  const lights = [[0, 520, 0, '#FFD9A0', 1.5], [-1500, 460, 0, '#FF9AC0', 1], [1450, 460, 0, '#FFE6C0', 1.1]].map(([x, y, z, c, k]) => { const l = new THREE.PointLight(c, k * 420000, 2600, 2); l.position.set(x, y, z); return l; });
  // 벽에 걸린 총: 네 무기고를 합치면 게임의 모든 무기가 있다
  const guns = new THREE.Group();
  const hung = new Map();
  RACKS.forEach((list, j) => list.forEach((id, i) => {
    if (!hung.has(id)) hung.set(id, makeHeldGun(id));
    const first = hung.get(id), model = first.parent ? first.clone() : first, a = ARMORIES[j];
    model.position.set(0, 0, 0);
    const bb = new THREE.Box3().setFromObject(model), size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3()), k = Math.min(300 / size.x, 74 / size.y);
    const s = Math.sin(a.turn), g = new THREE.Group();
    model.position.copy(mid).multiplyScalar(-1); g.add(model); g.scale.setScalar(k); g.position.set(a.x + (i % 2 ? 1 : -1) * 252, 556 - Math.floor(i / 2) * 78, a.y + s * 40); g.rotation.y = s > 0 ? 0 : Math.PI; guns.add(g);
  }));
  // 진열장에 넣은 내 무기와 파츠
  const store = new THREE.Group();
  let shown = null;
  const refill = (list) => {
    store.clear();
    (list ?? []).forEach((items, j) => items.forEach((it, i) => {
      const a = ARMORIES[j]; if (!a) return;
      const s = Math.sin(a.turn), m = it.part ? makePartPreview(it.part) : makeHeldGun(it.weapon), bb = new THREE.Box3().setFromObject(m), size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3()), k = Math.min(108 / Math.max(size.x, 1), 32 / Math.max(size.y, 1), 42 / Math.max(size.z, 1)), g = new THREE.Group();
      m.position.sub(mid); g.add(m); g.scale.setScalar(k); g.position.set(a.x - 420 + (i % 8) * 120, 98 + (i < 8 ? 10 : 0), a.y + s * (i < 8 ? 34 : 80)); g.rotation.y = s > 0 ? 0 : Math.PI; store.add(g);
    }));
  };
  // 샌드백: 맞은 쪽으로 흔들린다. 옆 점수판에 피해와 초당 피해
  const bags = BAGS.map((b, i) => {
    const swing = new THREE.Group(), red = mat('#B5302A', { rough: 0.75, metal: 0.02 }), tape = mat('#E8E4DA', { rough: 0.9 }), body = new THREE.Group();
    body.add(at(cyl(38, 38, 190, red, 22), 0, -500, 0), at(ball(38, red, 22, 12), 0, -595, 0), at(cyl(39, 39, 12, tape, 22), 0, -450, 0), at(cyl(39, 39, 12, tape, 22), 0, -560, 0), at(cyl(20, 38, 26, red, 22), 0, -392, 0), at(cyl(2.5, 2.5, 380, mat('#B9C0C9', { metal: 0.9, rough: 0.3 }), 6), 0, -190, 0), at(ball(30, mat('#D9A06A', { rough: 0.8 }), 18, 12), 0, -368 + 14, 0));
    fuse(body); swing.add(body); swing.position.set(b.x, 632, b.y); group.add(swing);
    const c = document.createElement('canvas'); c.width = 512; c.height = 320;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(330, 206), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); at(board, maxX - 4, 330, b.y, { ry: -Math.PI / 2 }); group.add(board);
    return { swing, c, tex, i, key: '' };
  });
  const paint = (q, m) => {
    const key = `${m.last}|${Math.round(m.dps)}|${m.total}|${m.hits.length > 0}`;
    if (key === q.key) return;
    q.key = key;
    const g = q.c.getContext('2d'); g.fillStyle = '#0E1420'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#D9A93A'; g.lineWidth = 12; g.strokeRect(6, 6, 500, 308);
    const line = (label, v, y, color, size) => { g.textAlign = 'left'; g.font = 'bold 30px sans-serif'; g.fillStyle = '#9FB0CC'; g.fillText(label, 36, y); g.textAlign = 'right'; g.font = `900 ${size}px sans-serif`; g.fillStyle = color; g.fillText(v, 478, y + 6); };
    line('초당 피해(DPS)', m.dps ? m.dps.toFixed(m.dps < 100 ? 1 : 0) : '0', 86, '#FFE24A', 70); line('마지막 한 방', String(m.last), 156, m.head ? '#FF6A5A' : '#FFFFFF', 52); line('연속 피해 합계', String(m.total), 222, '#8FE07A', 46); line('최고 초당 피해', m.best.toFixed(0), 284, '#7FD0FF', 40);
    q.tex.needsUpdate = true;
  };
  group.add(room, guns, store, ...cases, ...lights);
  return { moving: [...group.children], update(m, time, still) {
    if (m.hub.stores !== shown) { shown = m.hub.stores; refill(shown); }
    bags.forEach((q) => { const t = m.hub.bags[q.i].meter, a = t.swing > 0 && !still ? Math.sin((1 - t.swing) * 11) * t.swing * Math.min(0.22, 0.04 + t.last / 900) : 0; q.swing.rotation.z = Math.cos(t.dir) * a; q.swing.rotation.x = -Math.sin(t.dir) * a; paint(q, t); });
  } };
}

export const HUB_SKIES = {
  lobby: { sky: { stops: [[0, '#6A5A8A'], [0.6, '#4A3A6A'], [1, '#2A2040']], ground: '#5A4A3A', light: { yaw: 0.4, pitch: 1.3, color: '#FFE2B0', size: 90 } }, sun: { color: '#FFE4BE', intensity: 1.15, dir: [0.25, 1, 0.3] }, hemi: ['#EAD8F0', '#7A5E58', 1.25], env: 0.75, fog: '#2A2040', flat: '#1A1428' },
  city: { sky: { stops: [[0, '#2F78DC'], [0.8, '#A9D2F6'], [1, '#EAF4FC']], ground: '#9A9C98', light: { yaw: 0.6, pitch: 0.8, color: '#FFFFFF', size: 24 } }, sun: { color: '#FFF6E4', intensity: 3, dir: [0.5, 0.8, 0.42] }, hemi: ['#D8E8FF', '#B0AC9E', 1], env: 0.5, fog: '#CADDF0' },
};

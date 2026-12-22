import * as THREE from '../vendor/three.module.min.js';
import { prefab, joinedGeometry, SOLID, fuse } from './assets3d.js';
import { surface, tiledBox, tiledFloor } from './surfaces.js';
import { makeSkinHigh, makeSkinCover, hasCoverKind } from './skins.js';

/**
 * 1인칭 3D 화면의 탈것·장치·건축물 모델. 탈것과 소품은 Blender로 만든 모델(assets3d.js)을 쓰고, 크기가 제각각인 건축물은 도형과 무늬로 만든다.
 * 좌표: 경기장 위에서 본 (x, y)는 3D의 (X, Z)이고 Y가 위. 1단위 = 경기장 1px(몸 반지름 30 ≈ 40cm).
 * 모델은 앞(달리는 쪽·기수)이 +X를 보게 만든다(돌릴 때는 rotation.y = -각도).
 */

const cache = new Map();
/** 같은 색·성질의 재질은 한 번만 만든다 */
export function mat(color, { emissive = null, metal = 0.2, rough = 0.7, transparent = false, opacity = 1, basic = false, side = THREE.FrontSide } = {}) {
  const key = [color, emissive, metal, rough, transparent, opacity, basic, side].join('|');
  if (!cache.has(key)) {
    const m = basic
      ? new THREE.MeshBasicMaterial({ color, transparent, opacity, side })
      : new THREE.MeshStandardMaterial({
        color, metalness: metal, roughness: rough, transparent, opacity, side,
        ...(emissive ? { emissive, emissiveIntensity: 1 } : {}),
      });
    m.userData.shared = true; // 여러 곳에서 함께 쓰는 재질(버리지 않는다)
    cache.set(key, m);
  }
  return cache.get(key);
}

const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
const cyl = (rt, rb, h, material, seg = 16) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
const sphere = (r, material, w = 16, h = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), material);
function at(mesh, x, y, z) { mesh.position.set(x, y, z); return mesh; }

/**
 * 언덕(바닥의 고저차): 가운데가 평평한 사각뿔대(꼭대기 HILL_TOP 비율), 옆면은 완만한 비탈. 꼭대기 둘레에 옅은 테.
 * 하얀 섬(style 'white')은 하얀 블록 색, 그 밖은 바닥보다 조금 짙은 콘크리트 색.
 */
const HILL_TOP_RATIO = 0.45;
function makeHill(g) {
  const out = new THREE.Group();
  const white = g.style === 'white';
  const geo = new THREE.CylinderGeometry(HILL_TOP_RATIO * Math.SQRT2, Math.SQRT2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  geo.translate(0, 0.5, 0);
  const body = new THREE.Mesh(geo, mat(white ? '#EEF1F6' : g.color ?? '#7E828A', { rough: 0.95 }));
  body.scale.set(g.w / 2, g.height, g.h / 2);
  out.add(body);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), mat(white ? '#D6DCE6' : g.color ?? '#9A9EA6', { rough: 0.9 }));
  rim.scale.set(g.w * HILL_TOP_RATIO, 2, g.h * HILL_TOP_RATIO);
  rim.position.y = g.height + 1;
  out.add(rim);
  return out;
}

/**
 * 고지대: 올라설 수 있는 높은 단(철골 비계 위 철판 + 한쪽 계단 모양 옆면 + 노랑·검정 가장자리 줄). g는 { w, h(앞뒤 폭), height }.
 */
export function makeHigh(g) {
  if (g.skin) return makeSkinHigh(g); // 손으로 꾸민 경기장(arenas.js)
  return fuse(buildHigh(g));
}
function buildHigh(g) {
  if (g.hill) return makeHill(g);
  if (g.kind === 'container') return makeContainer(g);
  if (g.style === 'white' && !g.bridge && !g.ramp) return makeWhiteBlock(g);
  if (g.kind === 'tower' || g.kind === 'block' || g.kind === 'pylon') return makeBuilding(g);
  if (g.kind === 'trailer' || g.kind === 'bus') return makeVehicleBlock(g);
  if (g.bridge) return g.style === 'white' ? makeWhiteBridge(g) : makeBridgeDeck(g);
  if (g.ramp) return g.style === 'white' ? makeWhiteRamp(g) : makeRamp(g);
  if (g.kind === 'fortress') return makeFortress(g);
  const out = new THREE.Group();
  const H = g.height;
  const steel = mat('#5E6672', { metal: 0.7, rough: 0.4 });
  // 콘크리트 몸통과 위 철판
  out.add(at(tiled('concrete', g.w, H - 6, g.h, 'sides'), 0, (H - 6) / 2, 0));
  out.add(...deckTop(g.w + 4, g.h + 4, H));
  hazardEdge(out, g.w, g.h, H);
  // 옆면 철골 기둥·가로대
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(box(6, H, 6, steel), sx * (g.w / 2 - 2), H / 2, sz * (g.h / 2 - 2)));
  for (const sz of [-1, 1]) out.add(at(box(g.w - 6, 4, 2, steel), 0, H * 0.5, sz * (g.h / 2 + 0.5)));
  // 오르기 쉬운 쪽 표시: 낮은 받침 계단 두 칸(장식)
  out.add(at(box(40, H * 0.33, 24, mat('#8A847A', { rough: 0.9 })), -g.w / 2 + 30, H * 0.165, g.h / 2 + 12));
  out.add(at(box(40, H * 0.66, 12, mat('#8A847A', { rough: 0.9 })), -g.w / 2 + 30, H * 0.33, g.h / 2 + 6));
  return out;
}

/** 무늬 있는 상자(무늬 이름, 크기, 그릴 면) */
const tiled = (name, w, h, d, faces = 'all', { tint, shift } = {}) => new THREE.Mesh(tiledBox(name, w, h, d, { faces, shift }), surface(name, tint));
/** 윗면이 높이 H인 미끄럼 방지 철판(두께 8) */
const deckTop = (w, d, H, tint) => [at(box(w, 8, d, mat('#59616D', { metal: 0.6, rough: 0.5 })), 0, H - 4.2, 0), tiledFloor('deck', w - 2, d - 2, [0, H, 0], { tint })];

/** 노랑·검정 경고 줄을 가장자리 둘레에 붙인다(높이 H, 위에서 본 w×d) */
function hazardEdge(out, w, d, H, { sides = [true, true, true, true] } = {}) {
  const yellow = mat('#FFC53D', { rough: 0.6 }), black = mat('#1A1C20', { rough: 0.6 });
  const edges = [[w + 6, 3, 0, d / 2 + 2], [w + 6, 3, 0, -d / 2 - 2], [3, d + 6, w / 2 + 2, 0], [3, d + 6, -w / 2 - 2, 0]];
  edges.forEach(([ew, ed, x, z], i) => {
    if (!sides[i]) return;
    const along = ew > ed;
    const len = along ? ew : ed;
    const n = Math.floor(len / 24);
    for (let k = 0; k < n; k++) {
      const seg = box(along ? 24 : 4, 5, along ? 4 : 24, k % 2 ? black : yellow);
      seg.position.set(along ? -len / 2 + 12 + k * 24 : x, H - 2, along ? z : -len / 2 + 12 + k * 24);
      out.add(seg);
    }
  });
}

/**
 * 고공 요새의 매우 높은 고지대: 콘크리트 벽(가로 띠·창문 줄), 위 철판 바닥과 가장자리 경고 줄, 모서리 철골 기둥, 위 귀퉁이 경고등.
 */
function makeFortress(g) {
  const out = new THREE.Group();
  const H = g.height;
  out.add(at(tiled('concrete', g.w, H - 8, g.h, 'sides'), 0, (H - 8) / 2, 0));
  out.add(...deckTop(g.w + 8, g.h + 8, H));
  hazardEdge(out, g.w, g.h, H + 2);
  // 벽의 가로 띠와 불 켜진 창(창틀·차양이 벽에서 튀어나온다)
  const band = mat('#6E6A62', { rough: 1 }), frame = mat('#23272F', { metal: 0.6, rough: 0.4 });
  const lit = mat('#FFE6A0', { emissive: '#FFB84A' }), off = mat('#1B2638', { metal: 0.6, rough: 0.15 });
  const pane = (along, x, y, z, on) => {
    const [w, d] = along ? [1, 0] : [0, 1], part = (l, h, t, m) => box(l * w + t * d, h, l * d + t * w, m);
    out.add(at(part(64, 74, 5, frame), x, y, z), at(part(56, 66, 7, on ? lit : off), x, y, z), at(part(3, 66, 9, frame), x, y, z), at(part(78, 5, 22, band), x, y + 44, z), at(part(70, 4, 14, band), x, y - 39, z));
  };
  let i = 0;
  for (let y = 100; y < H - 60; y += 180) {
    out.add(at(box(g.w + 8, 10, g.h + 8, band), 0, y + 80, 0));
    for (let x = -g.w / 2 + 90; x < g.w / 2 - 60; x += 140) for (const sz of [1, -1]) pane(true, x, y, sz * (g.h / 2 + 1), (i++ * 7 + y / 20) % 3 >= 1);
    for (let z = -g.h / 2 + 90; z < g.h / 2 - 60; z += 140) for (const sx of [1, -1]) pane(false, sx * (g.w / 2 + 1), y, z, (i++ * 5 + y / 20) % 3 >= 1);
  }
  const steel = mat('#5E6672', { metal: 0.7, rough: 0.4 });
  const lamp = mat('#FF3B30', { emissive: '#FF2A1A' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (g.w / 2 - 5), z = sz * (g.h / 2 - 5);
    out.add(at(box(18, H, 18, steel), x, H / 2, z), at(cyl(7, 9, 8, steel, 12), x, H + 6, z), at(sphere(7, lamp, 12, 8), x, H + 14, z));
  }
  return out;
}

/** 높은 다리: 위에 서는 철판 상판(가장자리 경고 줄·낮은 난간 기둥), 상판 아래 철골 보, 일정 간격의 기둥(밑으로 지나다닐 수 있음) */
function makeBridgeDeck(g) {
  const out = new THREE.Group();
  const H = g.height;
  const long = g.w >= g.h;
  const L = long ? g.w : g.h, W = long ? g.h : g.w;
  const deck = new THREE.Group();
  deck.add(at(box(L, 14, W, mat('#59616D', { metal: 0.6, rough: 0.5 })), 0, H - 7.2, 0), tiledFloor('deck', L, W - 4, [0, H, 0]));
  deck.add(at(box(L, 18, W * 0.5, mat('#4A525C', { metal: 0.6, rough: 0.5 })), 0, H - 23, 0));
  // 상판 아래 트러스(비스듬한 보)
  const truss = mat('#4A525C', { metal: 0.6, rough: 0.5 });
  for (let x = -L / 2 + 40, k = 0; x < L / 2 - 30; x += 60, k++) for (const sz of [-1, 1]) {
    const b = at(box(68, 5, 5, truss), x, H - 40, sz * W * 0.4);
    b.rotation.z = k % 2 ? 0.5 : -0.5;
    deck.add(b);
  }
  for (const sz of [-1, 1]) deck.add(at(box(L, 7, 8, truss), 0, H - 58, sz * W * 0.4));
  hazardEdge(deck, L, W, H + 2, { sides: [true, true, false, false] });
  // 기둥: 다리 아래 두 줄, 300마다(가장자리 쪽에 붙여 밑으로 걸어 지나갈 수 있게 가늘게)
  const steel = mat('#5E6672', { metal: 0.7, rough: 0.4 });
  for (let x = -L / 2 + 150; x <= L / 2 - 150; x += 300) {
    for (const sz of [-1, 1]) deck.add(at(box(10, H - 30, 10, steel), x, (H - 30) / 2, sz * (W / 2 - 8)));
  }
  // 상판 가장자리 낮은 난간 기둥과 빛나는 띠(밤에도 다리가 보이게)
  const glow = mat('#7FE7FF', { emissive: '#2AB8E0' });
  for (const sz of [-1, 1]) {
    deck.add(at(box(L, 3, 3, glow), 0, H + 18, sz * (W / 2 - 2)));
    for (let x = -L / 2 + 10; x <= L / 2 - 10; x += 60) deck.add(at(box(3, 18, 3, steel), x, H + 9, sz * (W / 2 - 2)));
  }
  if (!long) deck.rotation.y = Math.PI / 2;
  out.add(deck);
  return out;
}

/** 오르막길: 비탈진 철판 길(미끄럼 방지 홈), 양옆 낮은 벽, 아래를 막는 콘크리트 받침. g.ramp.axis·dir 쪽으로 오른다 */
function makeRamp(g) {
  const out = new THREE.Group();
  const H = g.height;
  const alongX = g.ramp.axis === 'x';
  const L = alongX ? g.w : g.h, W = alongX ? g.h : g.w;
  const inner = new THREE.Group();
  // 옆에서 본 삼각형 받침(+X 쪽이 높다)
  const shape = new THREE.Shape([new THREE.Vector2(-L / 2, 0), new THREE.Vector2(L / 2, 0), new THREE.Vector2(L / 2, H), new THREE.Vector2(-L / 2, 0)]);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false }), mat('#8C877E', { rough: 0.95 }));
  body.position.z = -W / 2;
  inner.add(body);
  // 비탈 위 철판과 미끄럼 방지 홈
  const slope = Math.atan2(H, L), len = Math.hypot(L, H);
  const plate = at(box(len, 4, W, mat('#7C858F', { metal: 0.6, rough: 0.5 })), 0, H / 2 + 2, 0);
  plate.rotation.z = slope;
  inner.add(plate);
  const tread = tiledFloor('deck', len, W - 12, [0, 0, 0]);
  tread.geometry.rotateX(-Math.PI / 2);
  tread.rotation.set(0, 0, slope);
  tread.position.set(-Math.sin(slope) * 2.2, H / 2 + 2 + Math.cos(slope) * 2.2, 0);
  inner.add(tread);
  const grip = mat('#FFC53D', { rough: 0.6 });
  for (let i = 1; i < 12; i++) {
    const k = i / 12;
    const bar = at(box(5, 2, W - 20, grip), -L / 2 + L * k, H * k + 4, 0);
    bar.rotation.z = slope;
    inner.add(bar);
  }
  // 위쪽 화살표 표시(오르는 방향)
  const steel = mat('#5E6672', { metal: 0.7, rough: 0.4 });
  for (const sz of [-1, 1]) {
    const wall = at(box(len, 22, 6, steel), 0, H / 2 + 12, sz * (W / 2 - 3));
    wall.rotation.z = slope;
    inner.add(wall);
  }
  // 오르는 방향(+축 dir)으로 돌린다
  const dir = g.ramp.dir;
  if (alongX) inner.rotation.y = dir > 0 ? 0 : Math.PI;
  else inner.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
  out.add(inner);
  return out;
}

/* ───────── Blender 모델(assets/models/world.glb) ─────────
 * 움직이는 부품은 prefab이 userData에 배열로 모아 준다(바퀴 wheels, 회전날개 rotor, 프로펠러 props …).
 */
/** 자동차: team 'earth' 파란 스포츠카, 'isb' 검은 추격차(주황 줄·경광등). 바퀴는 rotation.z로 굴린다 */
export const makeCar = (team = 'earth') => prefab(team === 'earth' ? 'car-earth' : 'car-isb');
/** 엄폐물을 실은 평판 트럭(도로): 짐칸 길이 len, 폭 width. 앞(+X)에 운전석. 60 길이 짐칸 조각을 이어 붙인다 */
export function makeTruck(len, width) {
  const g = new THREE.Group();
  const n = Math.max(1, Math.round(len / 60)), k = len / (n * 60), wide = width / 90;
  const bed = new THREE.Mesh(joinedGeometry(`bed|${n}`, () => Array.from({ length: n }, (_, i) => ({ name: 'truck-bed', matrix: new THREE.Matrix4().makeTranslation((i - (n - 1) / 2) * 60, 0, 0) }))), SOLID);
  bed.scale.set(k, 1, wide);
  bed.castShadow = bed.receiveShadow = true;
  const cab = prefab('truck-cab');
  cab.position.x = len / 2;
  cab.scale.z = wide;
  g.add(bed, cab);
  g.userData.wheels = [...cab.userData.wheels];
  for (const x of len > 200 ? [-len / 2 + 34, -len / 2 + 74] : [-len / 2 + 34]) {
    const axle = prefab('truck-axle');
    axle.position.x = x;
    axle.scale.z = wide;
    g.add(axle);
    g.userData.wheels.push(...axle.userData.wheels);
  }
  return g;
}
/** 탱크(포탑 turret), 배, 헬리콥터(kind 'heli'·'gunship', 회전날개 rotor), 전투기, 라이트닝(프로펠러 props·불꽃 boost), 비행선 */
export const makeTank = () => prefab('tank');
export const makeShip = () => prefab('ship');
export const makeHelicopter = (kind = 'heli') => prefab(kind === 'gunship' ? 'heli-gunship' : 'heli');
export const makeIsbGunship = () => prefab('isb-saucer');
export const makeJet = () => prefab('jet');
export const makeLightning = () => { const g = prefab('lightning'); g.userData.boost[0].visible = false; return g; };
export const makeDeathstar = () => prefab('deathstar');
/** 강습 건쉽: 덕트 팬 fans, 날개 끝 개틀링 gatlings, 표시등 lights. 원점은 발 높이 */
export const makeAssaultGunship = () => prefab('assault');
/** 복도 벽 포탑(돌아가는 포대 head)과 낙하산(덮개 canopy) */
export const makeTurret = () => prefab('turret');
export const makeChute = () => prefab('chute');

/** 길이 방향(+X)으로 조각을 이어 붙인 도형을 L×W×H 크기로 놓는다. 긴 쪽이 세로면 90도 돌린다 */
function modular(key, list, { L, W, H, long }, base, material = SOLID) {
  const m = new THREE.Mesh(joinedGeometry(key, list), material);
  m.scale.set(L / base.L, H / base.H, W / base.W);
  if (!long) m.rotation.y = Math.PI / 2;
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** 화물 컨테이너(골판 옆면·문짝·모서리 쇠). g: { w, h, height, color } — 긴 쪽이 w(가로) 또는 h(세로) */
export function makeContainer(g) {
  const long = g.w >= g.h, L = long ? g.w : g.h, W = long ? g.h : g.w;
  const colors = { body: g.color ?? '#B4472F' };
  const n = Math.max(1, Math.round(L / 48)), half = n * 20;
  const out = new THREE.Group();
  out.add(modular(`container|${n}|${colors.body}`, () => [
    ...Array.from({ length: n }, (_, i) => ({ name: 'container-mid', colors, matrix: new THREE.Matrix4().makeTranslation((i - (n - 1) / 2) * 40, 0, 0) })),
    { name: 'container-end', colors, matrix: new THREE.Matrix4().makeTranslation(half, 0, 0) },
    { name: 'container-end', colors, matrix: new THREE.Matrix4().makeRotationY(Math.PI).setPosition(-half, 0, 0) },
  ], { L, W, H: g.height, long }, { L: half * 2 + 2, W: 100, H: 92 }));
  return out;
}

/** 엄폐물이 깎인 정도(0~4단계)마다 어두워지는 재질. 단계마다 하나씩만 만들어 함께 쓴다 */
const coverMats = Array.from({ length: 5 }, (_, i) => { const m = SOLID.clone(); m.color.setScalar(1 - i * 0.13); return m; });
/** 엄폐물 하나의 색을 남은 내구도(0~1)에 맞춘다 */
export function wearCover(g, ratio) {
  const m = coverMats[Math.min(4, Math.floor((1 - Math.max(0, Math.min(1, ratio))) * 5))];
  if (g.userData.block.material !== m) g.userData.block.material = m;
}
/** 엄폐물(콘크리트 방호벽·강철 방벽·하얀 섬의 블록): 폭 c.w, 두께 c.h, 높이 h. 팀 진영 엄폐물은 윗면에 팀 색 띠 */
export function makeCover(c, teamColor, h = 84, white = false) {
  if (hasCoverKind(c.kind)) return makeSkinCover(c, h);
  const long = c.w >= c.h, L = long ? c.w : c.h, W = long ? c.h : c.w;
  const name = c.steel ? 'cover-steel' : white ? 'cover-white' : 'cover';
  const n = Math.max(1, Math.round(L / 60)), colors = { team: teamColor ?? '#FFD45E' };
  const g = new THREE.Group();
  const block = modular(`${name}|${n}|${colors.team}`, () => Array.from({ length: n }, (_, i) => ({ name, colors, matrix: new THREE.Matrix4().makeTranslation((i - (n - 1) / 2) * 60, 0, 0) })),
    { L, W, H: h, long }, { L: n * 60, W: 44, H: 84 }, coverMats[0]);
  g.add(block);
  g.userData.block = block;
  return g;
}

/** 점프 패드: userData.glow(빛나는 고리)를 깜빡이고, 위쪽 화살표 userData.arrows를 띄운다 */
export function makeJumpPad(r = 70) {
  const out = prefab('jump-pad');
  out.children.forEach((c) => c.scale.setScalar(r / 70));
  const glow = out.userData.glow[0];
  const light = new THREE.MeshBasicMaterial({ color: '#5FEFFF' });
  glow.traverse((o) => { if (o.isMesh) { o.material = light; o.castShadow = false; } });
  const arrowMat = new THREE.MeshBasicMaterial({ color: '#BFF8FF', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const arrows = [];
  for (let i = 0; i < 3; i++) {
    const a = new THREE.Mesh(new THREE.ConeGeometry(r * 0.35, 30, 4, 1, true), arrowMat);
    a.position.y = 30 + i * 40;
    out.add(a);
    arrows.push(a);
  }
  out.userData = { glow: light, arrows, r };
  return out;
}

/** 하늘의 방공 기구(엄폐물): 은빛 기구와 지느러미, 아래로 늘어진 줄. c는 엄폐물({ w, h }) */
export function makeBalloon(c) {
  const out = new THREE.Group();
  const model = prefab('balloon');
  model.scale.setScalar(Math.max(c.w, c.h) / 200);
  model.position.y = 70;
  out.add(model);
  return out;
}

/* ───────── 거대한 경기장의 건축물(maps.js) ─────────
 * 벽은 Blender로 구운 무늬(surfaces.js: 색·요철·금속성·불 켜진 창)를 크기에 맞게 되풀이하고, 옥상 장식은 모델을 얹는다.
 */
/** 모델 하나를 놓는다(크기 비율 k, 도는 각 turn) */
function place(name, x, y, z, k = 1, turn = 0) {
  const m = prefab(name);
  m.position.set(x, y, z); m.scale.setScalar(k); m.rotation.y = turn;
  return m;
}
/** 윗면 가장자리 노랑 띠(네 변, 얇은 상자 넷) */
function rimStripes(out, w, d, H, color = '#FFC53D') {
  const m = mat(color, { rough: 0.6, emissive: '#3A2A00' });
  out.add(at(box(w + 6, 5, 6, m), 0, H + 1, d / 2));
  out.add(at(box(w + 6, 5, 6, m), 0, H + 1, -d / 2));
  out.add(at(box(6, 5, d + 6, m), w / 2, H + 1, 0));
  out.add(at(box(6, 5, d + 6, m), -w / 2, H + 1, 0));
}

/**
 * 건물·구조물(고지대): 'tower' 밤 빌딩(창문 불빛·옥상 환풍기·경고등·안테나), 'block' 본부 홀의 철판 구조물(위 띠·푸른 표시등),
 * 'pylon' 대교 주탑(붉은 콘크리트·눈 덮인 꼭대기·항공 경고등). g.core: 천장까지 닿는 벽 기둥(장식 없이).
 */
export function makeBuilding(g) {
  const out = new THREE.Group();
  const H = g.height, style = g.kind, seed = Math.abs(Math.round((g.x ?? 0) / 37) + Math.round((g.y ?? 0) / 53));
  out.add(at(tiled(style, g.w, H, g.h, 'sides', { shift: seed }), 0, H / 2, 0));
  if (g.core) return out;
  const small = Math.min(g.w, g.h);
  if (style === 'tower') {
    out.add(tiledFloor('roof', g.w, g.h, [0, H, 0], { tint: '#B9BDC8' }));
    // 옥상 실외기·물탱크·안테나·환풍기
    const k = Math.min(1, small / 420);
    out.add(place('water-tank', g.w * 0.26, H, -g.h * 0.24, k * 0.8), place('ac-unit', -g.w * 0.26, H, g.h * 0.24, k), place('antenna', g.w * 0.32, H, g.h * 0.32, k), place('vent', -g.w * 0.3, H, -g.h * 0.3, k, 1.2));
  } else out.add(...deckTop(g.w, g.h, H, style === 'pylon' ? '#E6ECF4' : undefined));
  rimStripes(out, g.w, g.h, H, style === 'pylon' ? '#F4F7FB' : '#FFC53D');
  const lamp = mat('#FF3B30', { emissive: '#FF2A1A' }), post = mat('#3A3F4D', { metal: 0.5, rough: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(at(cyl(5, 7, 10, post, 10), sx * (g.w / 2 - 10), H + 5, sz * (g.h / 2 - 10)), at(sphere(7, lamp, 12, 8), sx * (g.w / 2 - 10), H + 14, sz * (g.h / 2 - 10)));
  if (style === 'block') {
    // 위쪽 푸른 표시등 줄
    const glow = mat('#7FE7FF', { emissive: '#2AB8E0' });
    for (const s of [-1, 1]) out.add(at(box(g.w + 2, 6, 5, glow), 0, H - 30, s * (g.h / 2 + 1)), at(box(5, 6, g.h + 2, glow), s * (g.w / 2 + 1), H - 30, 0));
  } else if (style === 'pylon') {
    // 눈 덮인 꼭대기 테두리와 항공 경고등 기둥
    out.add(at(box(g.w + 20, 20, g.h + 20, mat('#6A3022', { rough: 0.8 })), 0, H - 60, 0), at(box(g.w + 22, 5, g.h + 22, mat('#F4F7FB', { rough: 0.9 })), 0, H - 48, 0));
    out.add(at(cyl(6, 9, 160, post, 12), 0, H + 80, 0), at(cyl(22, 26, 14, post, 16), 0, H + 7, 0), at(sphere(16, lamp, 16, 12), 0, H + 168, 0));
  }
  return out;
}

/** 도로의 대형 트레일러('trailer')·대교에 멈춘 버스('bus'): 바닥 차대·바퀴 위 상자 차체(위에 설 수 있음) */
export function makeVehicleBlock(g) {
  const out = new THREE.Group();
  const H = g.height, chassis = Math.min(40, H * 0.25);
  const long = g.w >= g.h, L = long ? g.w : g.h, W = long ? g.h : g.w;
  const inner = new THREE.Group();
  const style = g.kind;
  const end = mat(style === 'bus' ? '#26303E' : '#AEB4BE', { metal: 0.4, rough: 0.6 });
  const roof = mat(style === 'bus' ? '#C9CED6' : '#9AA3B1', { metal: 0.4, rough: 0.6 });
  const h = H - chassis, mid = chassis + h / 2;
  inner.add(at(box(L - 1, h - 1, W - 1, roof), 0, mid, 0), at(tiled(style, L, h, W, 'flanks', { tint: g.color }), 0, mid, 0), at(box(L + 2, h - 10, W - 10, end), 0, mid, 0));
  // 뒷문 경첩·손잡이와 뒤 등(앞뒤 같은 모양)
  const trim = mat('#23272F', { metal: 0.6, rough: 0.4 }), tail = mat('#FF3B30', { emissive: '#C81E14' });
  for (const s of [-1, 1]) {
    inner.add(at(box(3, h - 16, 3, trim), s * (L / 2 + 2), mid, 0));
    for (const z of [-1, 1]) inner.add(at(box(4, h * 0.8, 4, trim), s * (L / 2 + 2), mid, z * W * 0.18), at(box(4, 8, 18, tail), s * (L / 2 + 1), chassis + 8, z * (W / 2 - 16)));
  }
  inner.add(at(box(L * 0.96, chassis, W * 0.7, mat('#1A1C20', { metal: 0.5, rough: 0.6 })), 0, chassis / 2, 0));
  const tire = mat('#141518', { rough: 0.9 }), hub = mat('#9AA3B1', { metal: 0.8, rough: 0.3 });
  for (let i = 0; i < 3; i++) {
    const x = -L / 2 + L * (0.15 + i * 0.35);
    for (const s of [-1, 1]) {
      for (const [r, t, m] of [[chassis * 0.8, 16, tire], [chassis * 0.48, 18, hub]]) {
        const w = cyl(r, r, t, m, 22);
        w.rotation.x = Math.PI / 2;
        inner.add(at(w, x, chassis * 0.8, s * (W / 2 - 8)));
      }
    }
  }
  rimStripes(inner, L, W, H, style === 'bus' ? '#FFFFFF' : '#FFC53D');
  if (!long) inner.rotation.y = Math.PI / 2;
  out.add(inner);
  return out;
}

/* ───────── 구름 위 하얀 섬(cloud 맵): 하얀 타일 블록 ───────── */
/** 하얀 블록(탑·기둥·계단): 면마다 크기에 맞춰 타일을 되풀이하고, 꼭대기 가장자리에 옅은 하늘색 빛 띠 */
export function makeWhiteBlock(g) {
  const out = new THREE.Group();
  const H = g.height;
  const body = tiled('white', g.w, H, g.h);
  body.position.y = H / 2;
  out.add(body);
  rimStripes(out, g.w, g.h, H - 2, '#BFF4FF');
  return out;
}
/** 하얀 공중 다리: 두꺼운 하얀 상판과 아래 아치 모양 받침(가운데는 뚫려 밑으로 지나다님) */
function makeWhiteBridge(g) {
  const out = new THREE.Group();
  const H = g.height, long = g.w >= g.h, L = long ? g.w : g.h, W = long ? g.h : g.w;
  const inner = new THREE.Group();
  const deck = tiled('white', L, 30, W);
  deck.position.y = H - 15;
  inner.add(deck);
  // 상판 아래 양 끝을 둥글게 받치는 아치 턱
  for (const s of [-1, 1]) {
    const c = tiled('white', Math.min(160, L * 0.15), 60, W);
    c.position.set(s * (L / 2 - Math.min(80, L * 0.075)), H - 60, 0);
    inner.add(c);
  }
  rimStripes(inner, L, W, H - 2, '#BFF4FF');
  if (!long) inner.rotation.y = Math.PI / 2;
  out.add(inner);
  return out;
}
/** 하얀 오르막길(계단처럼 보이는 타일 비탈) */
function makeWhiteRamp(g) {
  const out = makeRamp(g);
  const white = mat('#EEF1F6', { rough: 0.75 });
  out.traverse((m) => { if (m.isMesh) m.material = white; });
  return out;
}

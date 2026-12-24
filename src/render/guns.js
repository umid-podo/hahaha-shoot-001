import * as THREE from '../vendor/three.module.min.js';
import { WEAPONS } from '../game/config.js';
import { modStore } from '../game/mods.js';
import { ROUND_START, ROUND_END } from '../game/ammo.js';
import { applyMods } from './parts.js';
import { fuse, SOLID } from './assets3d.js';
import { itemGeometry } from './props.js';
import { refined, refinedGeometry, shapeSources } from './refine.js';

/** 그 무기의 장탄 수(없거나 0이면 무제한) */
const WEAPON_MAG = (id) => (WEAPONS[id]?.mag > 0 ? WEAPONS[id].mag : Infinity);

/**
 * 1인칭 3D 화면의 손에 든 총(뷰모델)과 실제 총알 모양의 탄. 그림 파일 없이 three.js 도형으로 만든다.
 * 총 모델 좌표: 단위 cm, 총구가 +X, 위가 +Y, 총의 오른쪽(탄피 배출구 쪽)이 +Z. 총열 중심선이 y = 0.
 * 실제 총의 옆모습(윤곽)을 다각형으로 그려 두께만큼 밀어 만든다(ExtrudeGeometry). 손은 검은 양복 소매·흰 셔츠 소맷부리·맨손.
 *   권총: 글록 계열 폴리머 권총 · 쌍권총: 투톤(은색 슬라이드) 권총 두 자루를 양손에 하나씩
 *   돌격소총: M4 카빈(레일·도트 조준경·곡선 탄창) · 기관단총: MP5 · 저격총: 볼트액션 저격총(조준경·머즐 브레이크)
 *   샷건: 펌프액션 샷건(나무 개머리판) · RPG: RPG-7(나무 열 차폐판·PGO-7 조준경·탄두) · 크로스보우: 조준경 달린 컴파운드 석궁
 *   단검: 전투 나이프 · 즉사기: 분홍빛 코일 에너지 총 · 레이저 캐논(R-10): 손 없는 쌍열 포
 * 쏠 때: 뒤로 튀는 반동, 총구 불꽃(빛 + 잠깐 밝아지는 점광원), 총구 연기(world3d가 경기장에 띄움).
 */

const cache = new Map();
function mat(color, { metal = 0.2, rough = 0.6, emissive = null, intensity = 1 } = {}) {
  const key = [color, metal, rough, emissive, intensity].join('|');
  if (!cache.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, ...(emissive ? { emissive, emissiveIntensity: intensity } : {}) });
    m.userData.shared = true;
    cache.set(key, m);
  }
  return cache.get(key);
}
/** 재질의 역할: 'metal'(쇠 부분)·'furniture'(손잡이·개머리판 같은 몸통). 총 색깔 파츠가 이 역할대로 색을 바꾼다 */
const role = (m, r) => { m.userData.role = r; return m; };
const STEEL = () => role(mat('#4A4F59', { metal: 0.85, rough: 0.36 }), 'metal');
const BLUED = () => role(mat('#33373F', { metal: 0.8, rough: 0.42 }), 'metal');
const POLY = () => role(mat('#2B2D33', { metal: 0.05, rough: 0.62 }), 'furniture');
const POLY2 = () => role(mat('#3C3F47', { metal: 0.05, rough: 0.58 }), 'furniture');
const MAGMAT = () => role(mat('#454952', { metal: 0.6, rough: 0.45 }), 'metal');
const BLACK = () => mat('#0E1013', { metal: 0.2, rough: 0.8 });
const STAINLESS = () => role(mat('#B8BCC4', { metal: 0.95, rough: 0.22 }), 'metal');
const WOOD = () => role(mat('#7A4724', { metal: 0, rough: 0.55 }), 'furniture');
const WOOD_DARK = () => role(mat('#4E2C15', { metal: 0, rough: 0.6 }), 'furniture');
const OLIVE = () => role(mat('#5B6440', { metal: 0.05, rough: 0.7 }), 'furniture');
const BRASS = () => mat('#C9A34B', { metal: 1, rough: 0.28 });
const COPPER = () => mat('#C06E3C', { metal: 1, rough: 0.3 });
const SKIN = () => mat('#E9BC97', { metal: 0, rough: 0.68 });
const SLEEVE = () => mat('#23262F', { metal: 0, rough: 0.9 });
const CUFF = () => mat('#EDEFF2', { metal: 0, rough: 0.8 });

// ── 도형 도우미 ──
/** 옆모습 다각형(x 앞, y 위)을 두께 depth로 민 판. holes는 뚫린 구멍(방아쇠울 안쪽 등) */
function slab(points, depth, material, { bevel = 0.18, holes = [], z = 0 } = {}) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  // 나무·폴리머 손잡이와 개머리판은 손에 쥐기 좋게 옆모습은 그대로 두고 모서리를 크게 둥글린다
  const soft = material.userData.role === 'furniture' && material.metalness <= 0.05 && depth >= 1.6 && !holes.length;
  const round = soft ? Math.max(bevel, Math.min(0.95, depth * 0.32)) : bevel;
  const core = Math.max(0.02, depth - round * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: core, bevelEnabled: bevel > 0, bevelThickness: round, bevelSize: round, bevelOffset: bevel - round, bevelSegments: soft ? 5 : 2, curveSegments: 8,
  });
  geo.translate(0, 0, -core / 2 + z);
  return new THREE.Mesh(geo, material);
}
/** x0에서 x1까지 X축을 따라 놓인 원통(뒤 반지름 rBack, 앞 반지름 rFront) */
function tube(rBack, rFront, x0, x1, material, { y = 0, z = 0, seg = 20 } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rBack, rFront, x1 - x0, seg), material);
  m.rotation.z = Math.PI / 2; // 원통의 위(+Y, rBack)가 뒤(-X)로
  m.position.set((x0 + x1) / 2, y, z);
  return m;
}
function box(w, h, d, material, x, y, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}
function capsule(r, len, material) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), material);
}
/** X축을 따라 돌린 회전체(points: [x, 반지름]) — 탄두·총알 */
function lathe(points, material, seg = 18) {
  const geo = new THREE.LatheGeometry(points.map(([x, r]) => new THREE.Vector2(r, x)), seg);
  geo.rotateZ(-Math.PI / 2); // 회전축(+Y)을 +X로
  return new THREE.Mesh(geo, material);
}
/** 피카티니 레일(위에 홈이 줄지어 있는 레일) */
function rail(x0, x1, y, material) {
  const g = new THREE.Group();
  g.add(box(x1 - x0, 0.5, 2.1, material, (x0 + x1) / 2, y));
  for (let x = x0 + 0.5; x < x1 - 0.3; x += 1.0) g.add(box(0.5, 0.45, 2.1, material, x, y + 0.45));
  return g;
}

/** 탄창 묶음: 장전할 때 dir(총 좌표, 아래쪽) 방향으로 빠졌다가 새 탄창이 들어온다. base는 탄창 바닥(받치는 손이 갈 자리) */
function magazine(g, parts, dir, base) {
  const m = new THREE.Group();
  for (const p of parts) m.add(p);
  g.add(m);
  const v = new THREE.Vector2(dir[0], dir[1]).normalize();
  return { obj: m, dir: [v.x, v.y], base };
}

/** g 안의 묶음(개조할 때 통째로 숨기거나 바꾸는 부분: 기본 조준경·개머리판) */
function sub(g) { const m = new THREE.Group(); g.add(m); return m; }

// ── 손 ──
/** 손 살갗: Blender로 손바닥과 손가락을 한 덩어리로 이은 도형(guns.glb). 없으면 기본 도형 그대로 */
function handSkin(key, make) {
  shapeSources.set(key, make);
  const g = new THREE.Group(), geo = refinedGeometry(key);
  g.add(geo ? new THREE.Mesh(geo, SKIN()) : make());
  return g;
}
function gripFingers(w, d) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), SKIN()); // 손등(둥글게)
  palm.scale.set(d / 2 + 1.4, 5.0, 1.7);
  palm.position.set(-0.3, 0, w / 2 + 0.9);
  g.add(palm);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), SKIN()); // 손바닥 아래(손목 쪽 두툼한 곳)
  heel.scale.set(d / 2 + 0.8, 2.4, w / 2 + 1.2);
  heel.position.set(-d / 2 + 0.2, -3.4, 0.3);
  g.add(heel);
  // 손가락 넷: 손잡이 앞쪽을 감싼다
  [2.6, 0.6, -1.4, -3.3].forEach((y, i) => {
    const f = capsule(0.95, w + 1.2 - i * 0.25, SKIN());
    f.rotation.x = Math.PI / 2;
    f.position.set(d / 2 + 0.75, y, 0.25);
    g.add(f);
  });
  // 엄지: 왼쪽 위로 앞을 향해
  const thumb = capsule(1.0, 4.2, SKIN());
  thumb.rotation.z = Math.PI / 2 - 0.25;
  thumb.position.set(0.6, 4.0, -w / 2 - 0.8);
  g.add(thumb);
  return g;
}
function supportFingers(r) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), SKIN());
  palm.scale.set(4.8, 1.7, 4.2);
  palm.position.set(0, -r - 1.2, 0);
  g.add(palm);
  // 손가락: 먼 쪽(왼쪽, -Z)으로 감아 올라감
  [-2.7, -0.9, 0.9, 2.7].forEach((x) => {
    const f = capsule(0.9, r * 1.1 + 0.8, SKIN());
    f.position.set(x, -r * 0.35, -r - 0.8);
    f.rotation.x = 0.25;
    g.add(f);
  });
  const thumb = capsule(1.0, 4.0, SKIN());
  thumb.rotation.z = Math.PI / 2;
  thumb.position.set(1.2, -r * 0.4, r + 0.9);
  g.add(thumb);
  return g;
}
/**
 * 권총 손잡이를 쥔 오른손. 손잡이 기준 좌표(원점 = 손잡이 가운데, y = 손잡이 축 위쪽, x = 앞, z = 오른쪽)에서 만든다.
 * w: 손잡이 두께(z), d: 손잡이 앞뒤 폭(x). 팔(소매)은 아래 뒤 오른쪽(카메라 쪽)으로 뻗는다.
 */
function gripHand(w, d, { arm = [-26, -14, 12], tilt = 0 } = {}) {
  const g = handSkin(`grip-${w}-${d}`, () => gripFingers(w, d));
  // 팔 방향은 총 좌표로 받아 손잡이 기준 좌표로 돌린다
  const c = Math.cos(tilt), sn = Math.sin(tilt);
  arm = [c * arm[0] - sn * arm[1], sn * arm[0] + c * arm[1], arm[2]];
  g.add(forearm([-d / 2 - 0.6, -3.8, w / 2 + 0.6], arm));
  return g;
}
/** 총열 덮개 아래를 받친 왼손. 원점 = 받치는 곳(총열 덮개 중심), r = 총열 덮개 반지름 */
function supportHand(r, { arm = [-24, -20, -14] } = {}) {
  const g = handSkin(`support-${r}`, () => supportFingers(r));
  g.add(forearm([-3.6, -r - 2.2, 0], arm));
  return g;
}
/** 손목(from)에서 팔꿈치 쪽(from + dir)으로 뻗은 양복 소매와 흰 소맷부리 */
function forearm(from, dir) {
  const g = new THREE.Group();
  const a = new THREE.Vector3(...from);
  const v = new THREE.Vector3(...dir);
  const len = v.length();
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, v.clone().normalize());
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.8, 2.2, 18), CUFF());
  cuff.quaternion.copy(q);
  cuff.position.copy(a).addScaledVector(v, 1.1 / len);
  // 소매: 소맷단과 옅은 주름
  const folds = [[2.6, 0.5], [3.35, 0.5], [3.6, 0.3], [3.6, -0.6], [3.42, -0.8]];
  for (let k = 0; k <= 9; k++) folds.push([3.42 + k * 0.11 + (k % 2 ? 0.16 : -0.04), -2 - (k / 9) * (len - 2)]);
  const sleeve = new THREE.Mesh(new THREE.LatheGeometry(folds.reverse().map(([r, y]) => new THREE.Vector2(r, -y)).reverse(), 24), SLEEVE());
  sleeve.quaternion.copy(q);
  sleeve.position.copy(a).addScaledVector(v, 2.2 / len);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 2.4, 14), SKIN());
  wrist.quaternion.copy(q);
  wrist.position.copy(a);
  g.add(wrist, cuff, sleeve);
  return g;
}
/** 손잡이 기준 좌표의 손을 총 좌표의 (x, y)에 손잡이 기울기 tilt(아래가 뒤로 기운 각도)로 붙인다 */
function placeHand(hand, x, y, tilt) {
  hand.position.set(x, y, 0);
  hand.rotation.z = -tilt;
  return hand;
}

// ── 총 모델(손 포함) ──
/** 글록 계열 권총. two-tone이면 은색 슬라이드. 손잡이 기울기 0.2rad */
function pistolShape({ twoTone = false } = {}) {
  const g = new THREE.Group();
  const slide = twoTone ? STAINLESS() : STEEL();
  const moving = sub(g); // 슬라이드: 쏠 때마다 뒤로 빠르게 밀렸다 돌아온다
  moving.add(slab([[-10, -0.9], [8.6, -0.9], [8.6, 1.15], [8.1, 1.6], [-9.6, 1.6], [-10, 1.2]], 2.5, slide, { bevel: 0.2 }));
  for (let i = 0; i < 6; i++) moving.add(box(0.16, 1.5, 2.62, BLACK(), -9.3 + i * 0.4, 0.45)); // 뒤쪽 미끄럼 방지 홈
  moving.add(box(3.0, 0.9, 0.06, BLACK(), 1.2, 0.9, 1.27)); // 탄피 배출구
  moving.add(box(2.6, 0.55, 0.05, twoTone ? STEEL() : BRASS(), 1.2, 0.85, 1.29)); // 배출구 안의 약실(놋쇠빛)
  moving.add(tube(0.5, 0.5, 8.55, 8.7, BLACK(), { seg: 14 })); // 총구 구멍
  moving.add(box(0.45, 0.5, 0.35, BLACK(), 7.9, 1.85)); // 가늠쇠
  moving.add(box(0.5, 0.55, 0.65, BLACK(), -8.9, 1.85, 0.6)); // 가늠자(가운데 홈)
  moving.add(box(0.5, 0.55, 0.65, BLACK(), -8.9, 1.85, -0.6));
  const frame = [[-10.2, -0.9], [8.2, -0.9], [8.2, -1.9], [4.6, -2.1], [4.4, -3.6], [3.4, -4.4], [0.0, -4.5], [-1.4, -3.0],
    [-2.2, -4.0], [-3.4, -12.6], [-3.9, -13.2], [-9.0, -13.2], [-9.5, -12.6], [-9.8, -3.4], [-10.8, -2.1]];
  const guard = [[3.6, -2.05], [3.5, -3.3], [2.9, -3.8], [0.3, -3.85], [-0.8, -2.9], [-1.0, -2.05]];
  g.add(slab(frame, 2.8, POLY(), { bevel: 0.3, holes: [guard] }));
  // 탄창: 손잡이 안의 몸통(평소엔 손잡이에 가려 안 보임) + 바닥판
  const mag = magazine(g, [
    slab([[-3.7, -3.2], [-8.7, -3.2], [-9.2, -13.0], [-4.0, -13.0]], 2.2, MAGMAT(), { bevel: 0.1 }),
    box(5.9, 0.55, 2.9, POLY2(), -6.5, -13.4),
  ], [-0.2, -1], [-6.5, -13.7]);
  const trigger = box(0.35, 1.5, 0.45, BLACK(), 1.5, -2.9);
  trigger.rotation.z = 0.25;
  g.add(trigger);
  // 손잡이 미끄럼 방지 무늬(오른쪽 면)
  for (let y = -11.5; y < -4.5; y += 1.1) g.add(box(4.2, 0.12, 0.05, BLACK(), -6.4 + (y + 8) * 0.14, y, 1.42));
  mag.hideOnMod = [mag.obj.children[1]]; // 개조 탄창은 바닥판 자리에 붙는다(손잡이 안 탄창 몸통은 그대로)
  g.userData = {
    muzzle: [8.8, 0, 0], slide: moving, grip: { x: -6.3, y: -7.4, tilt: 0.2, w: 2.8, d: 5.4 }, mag, pivot: [1.4, -3.0],
    mods: { size: 0.55, bore: 0.55, scope: [-3.4, 1.6], magFit: { top: [-6.5, -13.6], w: 5.4, len: 3.6, depth: 2.7, curve: 0, pistol: true } },
  };
  return g;
}

/** M4 카빈: 위 리시버·레일·도트 조준경·총열 덮개·가늠쇠 기둥·소염기·곡선 탄창·접이식 개머리판 */
function rifleShape() {
  const g = new THREE.Group();
  g.add(slab([[-14, -1.6], [6, -1.6], [6, 2.0], [-14, 2.0]], 3.0, STEEL(), { bevel: 0.25 }));
  g.add(rail(-13.6, 5.6, 2.25, BLUED()));
  g.add(box(5.2, 1.6, 0.06, BLUED(), -5.5, 0.2, 1.53)); // 배출구 덮개
  g.add(tube(0.55, 0.55, -11.8, -10.4, STEEL(), { y: 1.0, z: 1.9 })); // 전진기
  g.add(box(2.6, 0.7, 3.6, BLUED(), -14.6, 1.6)); // 장전 손잡이
  // 도트 조준경(개조 스코프를 달면 숨김)
  const sight = sub(g);
  sight.add(box(4.0, 1.4, 2.2, BLUED(), -4, 3.3));
  sight.add(tube(2.0, 2.0, -7.2, -0.6, BLUED(), { y: 5.3 }));
  sight.add(tube(2.15, 2.15, -1.0, 0.2, BLUED(), { y: 5.3 }));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(1.7, 20), mat('#1C2A3A', { metal: 0.9, rough: 0.05 }));
  lens.rotation.y = -Math.PI / 2;
  lens.position.set(-7.25, 5.3, 0);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), new THREE.MeshBasicMaterial({ color: '#FF2030' }));
  dot.rotation.y = -Math.PI / 2;
  dot.position.set(-7.3, 5.3, 0);
  sight.add(lens, dot);
  sight.add(tube(0.9, 0.9, -4.6, -3.4, BLUED(), { y: 7.4, seg: 12 }));
  // 총열 덮개(팔각) · 델타 링
  const hg = tube(2.2, 2.2, 6.6, 22, POLY(), { seg: 8 });
  hg.rotation.x = Math.PI / 8;
  g.add(hg);
  for (let x = 8; x < 21; x += 2.2) g.add(box(1.2, 0.5, 0.05, BLACK(), x, 0.6, 2.05)); // 덮개 숨구멍
  g.add(tube(2.5, 2.5, 6, 6.8, BLUED()));
  g.add(rail(7, 21.6, 2.2, BLUED()));
  // 총열 · 가늠쇠 받침(A자) · 소염기
  g.add(tube(0.75, 0.7, 22, 36, STEEL(), { seg: 14 }));
  g.add(tube(1.05, 1.05, 25, 27.4, BLUED()));
  g.add(slab([[24.8, 0.4], [27.4, 0.4], [26.6, 4.0], [25.6, 4.0]], 1.2, BLUED(), { bevel: 0.1 }));
  g.add(box(0.35, 1.0, 0.35, BLACK(), 26.1, 4.4));
  g.add(tube(0.95, 0.95, 36, 40, BLUED(), { seg: 14 }));
  for (const a of [0.4, 1.2, 2.0]) {
    const s = box(2.4, 0.3, 0.6, BLACK(), 38.4, Math.cos(a) * 0.9, Math.sin(a) * 0.9);
    s.rotation.x = -a;
    g.add(s);
  }
  g.add(tube(0.6, 0.6, 39.9, 40.05, BLACK(), { seg: 12 }));
  // 아래 리시버 · 탄창 삽입구 · 곡선 탄창
  g.add(slab([[-14, -1.6], [4, -1.6], [4, -3.2], [-1, -3.6], [-14, -3.4]], 2.8, STEEL(), { bevel: 0.25 }));
  g.add(slab([[-4.6, -1.6], [2.6, -1.6], [2.7, -5.8], [-4.5, -5.8]], 3.1, STEEL(), { bevel: 0.25 }));
  const mag = magazine(g, [
    slab([[-4.2, -5.4], [2.3, -5.4], [3.7, -13.8], [4.6, -19.6], [-1.4, -20.4], [-2.5, -14.2]], 2.4, MAGMAT(), { bevel: 0.25 }),
    slab([[4.6, -19.6], [5.0, -20.6], [-1.6, -21.4], [-1.4, -20.4]], 2.8, POLY(), { bevel: 0.2 }),
  ], [0.15, -1], [1.6, -21.4]);
  // 방아쇠울 · 방아쇠 · 손잡이
  g.add(box(6.6, 0.45, 1.3, STEEL(), -8.2, -5.7));
  g.add(box(0.5, 2.3, 1.3, STEEL(), -4.9, -4.6));
  const trig = box(0.35, 1.7, 0.45, BLACK(), -6.4, -4.4);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[-12.4, -3.0], [-8.6, -3.0], [-10.8, -13.6], [-15.0, -13.2]], 3.0, POLY(), { bevel: 0.45 }));
  // 완충 튜브 · 개머리판 · 고무 받침
  g.add(tube(1.5, 1.5, -28, -14, BLUED(), { y: -0.2 }));
  const stock = sub(g);
  stock.add(slab([[-38, 2.2], [-27, 1.6], [-26, -2.6], [-27.5, -6.2], [-38, -9.6], [-39, -9.6], [-39, 2.2]], 3.8, POLY(), { bevel: 0.35 }));
  stock.add(box(0.9, 12, 4.0, BLACK(), -39.4, -3.6));
  g.userData = {
    muzzle: [40.3, 0, 0], grip: { x: -12.1, y: -8.3, tilt: 0.2, w: 3.0, d: 4.0 }, support: { x: 14.5, r: 2.2 }, mag,
    mods: { size: 1, bore: 0.95, scope: [-4, 2.7], sight, stock, stockAt: [-27, -0.2], stockFit: { len: 12, top: 2.4, bottom: -9.4 },
      magFit: { top: [-0.9, -5.4], w: 6.4, len: 15, depth: 2.4, curve: 0.25 } },
  };
  return g;
}

/** MP5: 둥근 리시버·장전 손잡이 튜브·둥근 가늠쇠 고리·곡선 탄창·접이식 개머리판(두 막대) */
function smgShape() {
  const g = new THREE.Group();
  g.add(tube(1.95, 1.95, -16, 8, STEEL(), { y: 0.2 }));
  g.add(slab([[-16, -2.0], [8, -2.0], [8, 0.6], [-16, 0.6]], 3.4, STEEL(), { bevel: 0.25 }));
  g.add(tube(0.9, 0.9, 3, 15.4, STEEL(), { y: 1.7 }));
  g.add(box(1.0, 0.8, 1.8, BLUED(), 12.2, 1.9, -1.4)); // 장전 손잡이(왼쪽)
  g.add(box(4.2, 1.2, 0.06, BLACK(), -4, 0.6, 1.98)); // 배출구
  g.add(slab([[8, -2.4], [17, -2.4], [17, 0.9], [8, 0.9]], 4.4, POLY(), { bevel: 0.9 }));
  for (let x = 9.5; x < 16; x += 1.6) g.add(box(0.5, 2.0, 0.06, BLACK(), x, -0.8, 2.25));
  g.add(tube(0.95, 0.95, 17, 19.6, STEEL()));
  g.add(tube(0.62, 0.62, 19.6, 21, STEEL(), { seg: 14 }));
  g.add(tube(0.45, 0.45, 20.9, 21.05, BLACK(), { seg: 12 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.28, 8, 20), BLUED());
  ring.rotation.y = Math.PI / 2;
  ring.position.set(15.2, 3.5, 0);
  g.add(ring, box(0.6, 1.4, 0.5, BLUED(), 15.2, 2.4));
  const drum = tube(0.9, 0.9, -14.5, -12.5, BLUED(), { y: 2.6 });
  g.add(drum);
  // 곡선 탄창
  const mag = magazine(g, [
    slab([[1.2, -2.0], [4.8, -2.0], [6.8, -9], [9.8, -15.4], [6.8, -16.6], [3.6, -9.6]], 2.1, MAGMAT(), { bevel: 0.2 }),
  ], [0.4, -1], [8.3, -16.4]);
  g.add(slab([[-10, -2], [-1, -2], [-1.5, -5.6], [-4.6, -5.8], [-7.4, -14], [-11.6, -13.4], [-10.6, -5.0], [-11.5, -2]], 3.0, POLY(), {
    bevel: 0.35, holes: [[[-2.1, -2.6], [-2.3, -4.9], [-4.9, -5.0], [-5.1, -2.6]]],
  }));
  const trig = box(0.35, 1.5, 0.4, BLACK(), -3.4, -3.6);
  trig.rotation.z = 0.25;
  g.add(trig);
  const stock = sub(g);
  for (const z of [-1.3, 1.3]) stock.add(tube(0.45, 0.45, -30, -15.6, STEEL(), { z, y: -0.6, seg: 10 }));
  stock.add(slab([[-31, 3.0], [-29.6, 3.0], [-29.6, -7.0], [-31, -7.0]], 4.6, POLY(), { bevel: 0.4 }));
  g.userData = {
    muzzle: [21.2, 0, 0], grip: { x: -8.8, y: -8.8, tilt: 0.3, w: 3.0, d: 4.0 }, support: { x: 12.5, r: 2.4 }, mag,
    mods: { size: 0.85, bore: 0.7, scope: [-6, 2.15], stock, stockAt: [-16, -0.4], stockFit: { len: 14, top: 2.6, bottom: -7.4 },
      magFit: { top: [3, -2.0], w: 3.6, len: 14, depth: 2.1, curve: 0.45 } },
  };
  return g;
}

/** 볼트액션 저격총: 국방색 개머리판·볼트 손잡이·조준경(대물렌즈·접안렌즈·다이얼)·머즐 브레이크·접은 양각대 */
function sniperShape() {
  const g = new THREE.Group();
  g.add(tube(1.7, 1.7, -14, 10, STEEL()));
  g.add(tube(1.25, 0.85, 10, 58, STEEL(), { seg: 16 }));
  g.add(tube(1.35, 1.35, 58, 63, BLUED(), { seg: 16 }));
  for (const x of [59.3, 60.8, 62.3]) for (const z of [-1, 1]) g.add(box(0.7, 0.9, 0.3, BLACK(), x, 0, z * 1.25));
  g.add(tube(0.6, 0.6, 62.95, 63.1, BLACK(), { seg: 12 }));
  // 볼트 손잡이(오른쪽, 끝에 둥근 손잡이)
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.4, 10), STEEL());
  bolt.rotation.x = Math.PI / 2 - 0.5;
  bolt.position.set(-10.5, -0.6, 2.8);
  g.add(bolt);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), BLUED());
  knob.position.set(-10.5, -1.6, 4.6);
  g.add(knob);
  // 개머리판
  // 앞(손잡이까지)과 뒤(개머리판: 개조하면 바뀜)로 나눈다
  g.add(slab([[-17, 1.6], [-14, -1.0], [14, -1.0], [14, -4.0], [-3.6, -4.4], [-5.8, -5.6], [-8.4, -13.2], [-12.8, -13.0], [-13.8, -6.6], [-17, -6.3]], 4.0, OLIVE(), { bevel: 0.6 }));
  const stock = sub(g);
  stock.add(slab([[-17.6, -6.3], [-22, -6.0], [-46, -8.6], [-54, -11.8], [-55, -11.8], [-55, 2.8], [-46, 2.8], [-38, 1.0], [-24, 1.4], [-17.6, 1.6]], 4.0, OLIVE(), { bevel: 0.6 }));
  stock.add(slab([[-40, 1.4], [-27, 1.6], [-26, 3.6], [-40, 3.8]], 3.4, role(mat('#4A5234', { metal: 0.05, rough: 0.7 }), 'furniture'), { bevel: 0.4 }));
  stock.add(box(1.0, 15, 4.2, BLACK(), -55.6, -4.5));
  g.add(box(5.2, 0.4, 1.3, STEEL(), -6.9, -6.9));
  g.add(box(0.4, 2.8, 1.3, STEEL(), -4.4, -5.5));
  const trig = box(0.35, 1.6, 0.45, BLACK(), -6.2, -5.6);
  trig.rotation.z = 0.25;
  g.add(trig);
  const mag = magazine(g, [box(5.0, 3.0, 2.6, STEEL(), 1.5, -5.0)], [0, -1], [1.5, -6.6]); // 탄창
  // 조준경(개조 스코프를 달면 숨김)
  const sight = sub(g);
  sight.add(tube(1.45, 1.45, -12, 12, BLUED(), { y: 5.8 }));
  sight.add(tube(1.45, 2.7, 12, 18, BLUED(), { y: 5.8, seg: 24 }));
  sight.add(tube(2.3, 1.45, -18.5, -12, BLUED(), { y: 5.8, seg: 24 }));
  const front = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), mat('#20385E', { metal: 0.9, rough: 0.05, emissive: '#2C5AA8', intensity: 0.25 }));
  front.rotation.y = Math.PI / 2;
  front.position.set(18.05, 5.8, 0);
  sight.add(front);
  sight.add(tube(1.0, 1.0, -0.8, 0.8, BLUED(), { y: 8.0, seg: 14 }).rotateZ(Math.PI / 2));
  const side = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.2, 14), BLUED());
  side.rotation.x = Math.PI / 2;
  side.position.set(0, 5.8, 2.1);
  sight.add(side);
  for (const x of [-7, 7]) { sight.add(tube(1.8, 1.8, x - 0.7, x + 0.7, BLACK(), { y: 5.8 })); sight.add(box(1.4, 3.4, 1.6, BLACK(), x, 3.2)); }
  // 접은 양각대
  for (const z of [-0.9, 0.9]) g.add(tube(0.3, 0.3, 16, 38, BLACK(), { y: -1.9, z, seg: 8 }));
  g.userData = {
    muzzle: [63.3, 0, 0], grip: { x: -10.4, y: -8.6, tilt: 0.3, w: 3.4, d: 4.2 }, support: { x: 6, r: 3.0 }, mag,
    mods: { size: 1.1, bore: 1.35, scope: [0, 1.6], sight, stock, stockAt: [-17, -1.2], stockFit: { len: 38, top: 4.2, bottom: -10.6 },
      magFit: { top: [1.5, -3.6], w: 5, len: 4.5, depth: 2.6, curve: 0 } },
  };
  return g;
}

/** 펌프액션 샷건: 총열·통 탄창·홈 파인 펌프·나무 개머리판 */
function shotgunShape() {
  const g = new THREE.Group();
  g.add(slab([[-12, -2.4], [8, -2.4], [8, 1.9], [-10, 1.9], [-12, 1.0]], 3.0, BLUED(), { bevel: 0.25 }));
  g.add(box(6.0, 1.6, 0.06, BLACK(), -1, 0.2, 1.53));
  g.add(tube(1.0, 1.0, 8, 52, BLUED(), { seg: 16 }));
  g.add(box(44, 0.35, 0.5, BLUED(), 30, 1.25));
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), BRASS());
  bead.position.set(51.6, 1.6, 0);
  g.add(bead);
  g.add(tube(0.8, 0.8, 51.9, 52.05, BLACK(), { seg: 14 }));
  g.add(tube(1.05, 1.05, 8, 44, BLUED(), { y: -2.5 }));
  g.add(tube(1.18, 1.18, 44, 45.6, STEEL(), { y: -2.5 }));
  g.add(tube(2.0, 2.0, 14, 30, WOOD_DARK(), { y: -2.2 }));
  for (let x = 15; x < 29.5; x += 1.5) g.add(tube(2.06, 2.06, x, x + 0.35, BLACK(), { y: -2.2 }));
  g.add(box(6.0, 0.45, 1.3, BLUED(), -5.8, -4.8));
  g.add(box(0.5, 2.4, 1.3, BLUED(), -2.9, -3.6));
  const trig = box(0.35, 1.6, 0.45, BLACK(), -4.4, -3.6);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[-12, 1.0], [-12, -2.4], [-9.6, -3.4], [-12.6, -6.8], [-20, -7.4], [-20, 0.6], [-14, 1.4]], 3.6, WOOD(), { bevel: 0.45 }));
  const stock = sub(g);
  stock.add(slab([[-20.6, -7.4], [-22, -7.6], [-46, -10.6], [-47, -10.6], [-47, 1.6], [-46, 1.6], [-24, 0.4], [-20.6, 0.6]], 3.6, WOOD(), { bevel: 0.45 }));
  stock.add(box(1.2, 12.6, 3.8, BLACK(), -47.6, -4.5));
  g.userData = {
    muzzle: [52.2, 0, 0], grip: { x: -13.4, y: -4.4, tilt: 0.55, w: 3.4, d: 3.8 }, support: { x: 22, r: 2.0, y: -2.2 },
    mods: { size: 1.05, bore: 1.0, scope: [-3, 1.9], stock, stockAt: [-20, -3.2], stockFit: { len: 27, top: 3.6, bottom: -7.6 } },
  };
  return g;
}

/** RPG-7: 발사관·나무 열 차폐판·뒤 나팔관·손잡이·PGO-7 조준경(왼쪽)·탄두(장전돼 있을 때) */
function rpgShape() {
  const g = new THREE.Group();
  g.add(tube(2.0, 2.0, -38, 40, BLUED(), { seg: 22 }));
  g.add(tube(4.6, 2.0, -56, -38, BLUED(), { seg: 22 }));
  g.add(tube(4.7, 4.7, -56.6, -55.6, STEEL(), { seg: 22 }));
  g.add(tube(2.35, 2.35, 39, 40.2, STEEL(), { seg: 22 }));
  g.add(tube(3.0, 3.0, -14, 12, WOOD(), { seg: 22 }));
  for (const x of [-14.4, 11.6]) g.add(tube(3.1, 3.1, x, x + 0.8, STEEL(), { seg: 22 }));
  g.add(slab([[2.2, -2.0], [6.4, -2.0], [5.0, -11.6], [0.8, -11.2]], 3.0, WOOD_DARK(), { bevel: 0.5 }));
  g.add(box(5.4, 0.45, 1.3, STEEL(), 9.2, -5.2));
  g.add(box(0.4, 3.0, 1.3, STEEL(), 11.8, -3.6));
  const trig = box(0.35, 1.6, 0.45, BLACK(), 8.2, -3.5);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[-22, -2.0], [-18.6, -2.0], [-19.6, -10.6], [-23.4, -10.2]], 3.0, WOOD_DARK(), { bevel: 0.5 }));
  // PGO-7 조준경(왼쪽, 개조 스코프를 달면 숨김)
  const sight = sub(g);
  sight.add(box(9, 3.2, 2.2, mat('#2F3A2A', { metal: 0.3, rough: 0.6 }), 4, 3.0, -3.4));
  sight.add(tube(1.3, 1.3, -3, 0, BLACK(), { y: 3.6, z: -3.4 }));
  sight.add(tube(1.7, 1.4, -5, -3, BLACK(), { y: 3.6, z: -3.4 }));
  g.add(box(0.4, 1.4, 0.4, BLACK(), 22, 2.6));
  // 탄두(PG-7): 추진 막대 + 국방색 원뿔형 탄두 + 신관
  const warhead = new THREE.Group();
  warhead.add(tube(1.6, 1.6, 40, 47, OLIVE(), { seg: 16 }));
  warhead.add(lathe([[47, 1.6], [48, 3.6], [52, 4.3], [56, 4.3], [61, 3.0], [64, 1.4], [65, 0.9]], mat('#4F5A35', { metal: 0.3, rough: 0.55 }), 22));
  warhead.add(lathe([[65, 0.9], [66.6, 0.6], [67.2, 0.0]], STEEL(), 14));
  g.add(warhead);
  g.userData = { muzzle: [40.5, 0, 0], back: [-57, 0, 0], grip: { x: 3.6, y: -6.6, tilt: 0.15, w: 3.0, d: 4.2 }, support: { x: 24, r: 2.0 }, warhead,
    mods: { size: 1, bore: 2.0, scope: [2, 2.0], sight } };
  return g;
}

/** 옆모습 대신 위에서 본 다각형(x 앞, z 오른쪽)을 두께 height로 민 판 */
function plate(points, height, material, y, opts) {
  const m = slab(points, height, material, opts);
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
}
/** 두 점을 잇는 가는 줄 */
function cord(a, b, r, material) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, from.distanceTo(to), 6), material);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  m.position.copy(from).add(to).multiplyScalar(0.5);
  return m;
}
/** 크로스보우: 검은 컴파운드 석궁. 앞으로 벌어진 활틀·뒤로 휜 활대·양 끝 도르래와 시위·조준경·뼈대 개머리판 */
function crossbowShape() {
  const g = new THREE.Group();
  const string = mat('#17181B', { metal: 0, rough: 0.9 });
  // 몸통과 화살길
  g.add(slab([[-13, -2.6], [2, -2.6], [5, -1.6], [32, -1.2], [34, 0], [34, 1.2], [-13, 1.8]], 3.0, BLUED(), { bevel: 0.3 }));
  for (const z of [-0.95, 0.95]) g.add(box(33, 0.6, 0.7, STEEL(), 16, 1.7, z));
  g.add(slab([[-13, 1.4], [0, 1.4], [-1.4, 3.4], [-12, 3.4]], 3.4, STEEL(), { bevel: 0.35 })); // 시위 걸개 덮개
  // 총열 덮개(옆에 홈이 줄지어 있다)
  g.add(slab([[6, -3.8], [22, -3.2], [23.4, -1.2], [5, -1.4]], 3.6, POLY(), { bevel: 0.4 }));
  for (let x = 8; x < 22; x += 2) g.add(box(0.8, 1.4, 4.2, BLACK(), x, -2.4));
  // 활틀(앞의 두 갈래)과 활대·도르래
  const cams = [];
  for (const s of [-1, 1]) {
    const side = (pts) => pts.map(([x, z]) => [x, z * s]);
    g.add(plate(side([[20, 1.2], [30, 1.2], [36, 2.4], [42, 2.2], [43, 4.2], [38, 6.4], [32, 6.0], [27, 3.4]]), 2.6, STEEL(), 0));
    g.add(plate(side([[33, 4.6], [39, 5.4], [36.4, 9.6], [30.6, 14.2], [29, 12.4], [32.4, 8.8]]), 3.4, POLY2(), 0));
    g.add(plate(side([[33.4, 10.4], [35, 11.6], [29.4, 16.4], [21, 19.6], [14.4, 20.6], [14.2, 19.2], [20.4, 17.8], [28, 14.6]]), 2.0, BLUED(), 0));
    g.add(box(0.7, 3.7, 0.7, BLACK(), 34.6, 0, s * 8.2));
    const cam = [14.6, 0, s * 19.8];
    const disc = (r, h, m, dx = 0, dz = 0) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), m); q.position.set(cam[0] + dx, 0, cam[2] + dz); g.add(q); };
    disc(2.9, 1.0, STEEL()); disc(2.4, 1.5, BLUED()); disc(0.55, 2.8, STAINLESS());
    for (let k = 0; k < 5; k++) disc(0.5, 1.6, BLACK(), Math.cos(k * 1.257) * 1.6, Math.sin(k * 1.257) * 1.6);
    cams.push(cam);
  }
  // 걸어 둔 시위와 엇갈린 보조줄
  for (const [i, [x, , z]] of cams.entries()) {
    g.add(cord([x + 1, 0.5, z * 1.12], [-0.6, 2.4, 0], 0.16, string));
    g.add(cord([x - 1.6, -0.5, z * 0.96], [33, -0.9, cams[1 - i][2] * 0.3], 0.13, string));
  }
  // 손잡이·방아쇠
  g.add(slab([[-11.6, -2.4], [-6.0, -2.4], [-7.4, -8.0], [-8.4, -13.2], [-13.2, -12.8], [-12.4, -7.0]], 3.0, POLY(), { bevel: 0.4 }));
  g.add(box(6.4, 0.4, 1.2, STEEL(), -3.4, -6.2), box(0.4, 3.6, 1.2, STEEL(), -0.4, -4.4), box(0.35, 1.8, 0.45, BLACK(), -4.2, -4.4));
  // 뼈대 개머리판
  g.add(slab([[-13, 1.6], [-13, -2.6], [-19, -3.4], [-29, -8.4], [-34, -8.4], [-34, 2.2], [-27, 2.2]], 2.6, POLY(), { bevel: 0.35, holes: [[[-18, -0.6], [-20, -2.2], [-28.6, -6.4], [-31.4, -6.4], [-31.4, 0.2], [-26, 0.4]]] }));
  g.add(box(1.2, 11.4, 3.2, BLACK(), -34.8, -3.1));
  // 조준경(개조 스코프를 달면 숨김)
  g.add(rail(-11.4, -1.6, 3.5, BLUED()));
  const sight = sub(g), y = 7.6;
  sight.add(tube(1.4, 1.4, -13, 2, BLUED(), { y }), tube(1.4, 2.4, 2, 5, BLUED(), { y, seg: 24 }), tube(2.4, 2.4, 5, 9, BLUED(), { y, seg: 24 }), tube(2.2, 1.4, -18, -13, BLUED(), { y, seg: 24 }));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(2.05, 24), mat('#20385E', { metal: 0.9, rough: 0.05, emissive: '#2C5AA8', intensity: 0.25 }));
  lens.rotation.y = Math.PI / 2; lens.position.set(9.05, y, 0);
  sight.add(lens);
  for (const x of [-10, -2.6]) sight.add(tube(1.85, 1.85, x - 0.8, x + 0.8, BLACK(), { y }), box(1.6, 2.6, 1.8, BLACK(), x, 5.2));
  sight.add(box(1.8, 1.6, 1.8, BLUED(), -5.6, y + 1.7));
  // 걸린 화살(쏘면 사라지고 장전하면 다시 걸린다)
  const bolt = new THREE.Group();
  bolt.add(tube(0.34, 0.34, 0, 36, mat('#3A3A3A', { metal: 0.2, rough: 0.6 }), { y: 2.4, seg: 8 }));
  bolt.add(lathe([[36, 0.8], [39.4, 0]], STAINLESS(), 10).translateY(2.4));
  for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
    const v = box(4.4, 0.06, 1.2, mat('#D9443A', { rough: 0.8 }), 3, 2.4 + Math.cos(a) * 0.7, Math.sin(a) * 0.7);
    v.rotation.x = a;
    bolt.add(v);
  }
  g.add(bolt);
  g.userData = { muzzle: [39.4, 2.4, 0], grip: { x: -10, y: -7.4, tilt: 0.12, w: 3.0, d: 4.2 }, support: { x: 14, y: -1.2, r: 2.6 }, arrow: bolt, noFlash: true,
    mods: { size: 1, scope: [-6, 4.4], sight } };
  return g;
}

/** 전투 나이프(클립 포인트 칼날·가드·고무 손잡이) */
function daggerShape() {
  const g = new THREE.Group();
  g.add(slab([[0, -0.4], [13.5, -0.4], [18, 1.2], [14.2, 1.8], [12.5, 2.6], [0, 2.6]], 0.42, mat('#C8CDD4', { metal: 1, rough: 0.18 }), { bevel: 0.08 }));
  g.add(box(13, 0.3, 0.46, mat('#8E949C', { metal: 1, rough: 0.3 }), 6.5, 2.2));
  g.add(box(0.9, 4.6, 1.8, BLUED(), -0.5, 1.1));
  g.add(slab([[-11, -0.2], [-1, -0.2], [-1, 2.4], [-11, 2.6]], 2.2, POLY(), { bevel: 0.5 }));
  for (let x = -9.5; x < -2; x += 1.4) g.add(box(0.3, 2.9, 2.3, BLACK(), x, 1.2));
  g.add(box(1.0, 2.8, 2.0, BLUED(), -11.4, 1.2));
  g.userData = { muzzle: [18, 1.2, 0], grip: { x: -5.8, y: 1.2, tilt: Math.PI / 2, w: 2.2, d: 2.8 } };
  return g;
}

/** 즉사기: 검은 몸통에 분홍빛 코일이 감긴 에너지 총 */
function instakillShape() {
  const g = new THREE.Group();
  const glow = mat('#FF3B6B', { metal: 0.2, rough: 0.3, emissive: '#FF2A60', intensity: 1.4 });
  g.add(slab([[-16, -2.6], [10, -2.6], [12, -1], [12, 2.4], [-14, 3.0], [-16, 1.2]], 4.4, mat('#24171E', { metal: 0.6, rough: 0.35 }), { bevel: 0.5 }));
  g.add(tube(1.8, 1.8, 12, 30, mat('#2A2C31', { metal: 0.9, rough: 0.25 })));
  for (const x of [15, 19, 23]) {
    const c = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.45, 10, 24), glow);
    c.rotation.y = Math.PI / 2;
    c.position.set(x, 0, 0);
    g.add(c);
  }
  g.add(tube(2.4, 2.4, 29, 31, mat('#2A2C31', { metal: 0.9, rough: 0.25 })));
  const emitter = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20), glow);
  emitter.rotation.y = Math.PI / 2;
  emitter.position.set(31.05, 0, 0);
  g.add(emitter);
  g.add(box(18, 0.5, 0.06, glow, -2, 0.6, 2.25));
  g.add(slab([[-9, -2.6], [-5, -2.6], [-7, -12.6], [-11.4, -12.2]], 3.2, POLY(), { bevel: 0.45 }));
  g.add(slab([[-30, 2.0], [-16, 1.2], [-16, -2.6], [-30, -8.0]], 3.6, POLY(), { bevel: 0.4 }));
  g.userData = { muzzle: [31.4, 0, 0], grip: { x: -8.4, y: -7.4, tilt: 0.2, w: 3.2, d: 4.0 }, support: { x: 21, r: 2.4 } };
  return g;
}

/** R-10 레이저 캐논: 손 없이 화면 아래 양쪽에서 나온 포신 두 개 */
function laserShape() {
  const g = new THREE.Group();
  const glow = mat('#FF2A2A', { emissive: '#FF2020', intensity: 1.6 });
  for (const z of [-1, 1]) {
    const side = new THREE.Group();
    side.add(tube(3.4, 3.0, -30, 4, mat('#C9CED6', { metal: 0.7, rough: 0.35 })));
    side.add(tube(1.8, 1.6, 4, 22, mat('#3A3F47', { metal: 0.8, rough: 0.3 })));
    side.add(tube(2.2, 2.2, 20, 22, glow));
    side.position.z = z * 16;
    g.add(side);
  }
  g.userData = { muzzles: [[22.3, 0, -16], [22.3, 0, 16]], noHands: true };
  return g;
}

// ── 전설 에너지 무기(상점) · 화염방사기 ──
// 에너지 무기 재질: 흰 외장판, 검은 몸통, 푸르게 빛나는 띠·육각 문양
// 총 색깔 파츠를 끼우면 흰 외장판은 몸통 색(furniture), 검은 몸통은 쇠 색(metal)으로 바뀐다(빛나는 띠·문양은 그대로)
/**
 * 에너지 무기 색. ePal이 있으면(빛의 버전: 백야·섬광성신) 노랑·하양·검정으로 바꿔 만든다(lightVersion).
 */
let ePal = null;
const LIGHT_PAL = { white: '#FFFFFF', black: '#141414', dark: '#2B2614', glow: '#FFF1A0', glowE: '#FFC400', bore: '#3A2E00', boreE: '#FFD21F' };
const E_WHITE = () => role(mat(ePal?.white ?? '#EEF2F5', { metal: 0.12, rough: 0.3 }), 'furniture');
const E_BLACK = () => role(mat(ePal?.black ?? '#1A1D23', { metal: 0.35, rough: 0.45 }), 'metal');
const E_DARK = () => role(mat(ePal?.dark ?? '#2A2F38', { metal: 0.4, rough: 0.4 }), 'metal');
const E_GLOW = () => mat(ePal?.glow ?? '#A8FBFF', { metal: 0, rough: 0.2, emissive: ePal?.glowE ?? '#3FE6FF', intensity: 2.4 });
const E_BORE = () => mat(ePal?.bore ?? '#0B3540', { metal: 0, rough: 0.3, emissive: ePal?.boreE ?? '#2FD8F0', intensity: 1.6 });
const GOLD = () => role(mat('#F2C14E', { metal: 1, rough: 0.2, emissive: '#8A6400', intensity: 0.35 }), 'metal');

/**
 * 황금 금속 날개 한 쌍: 깃털 판 세 장(긴 것부터)이 총 양옆(z = ±side)에서 뒤·위로 펼쳐진다.
 * (x, y)는 날개 뿌리, size는 가장 긴 깃털 길이.
 */
function goldWings(g, x, y, side, size) {
  for (const z of [side, -side]) {
    const wing = new THREE.Group();
    [[1, 0.0], [0.78, -0.32], [0.55, -0.62]].forEach(([len, tilt], i) => {
      const L = size * len, w = size * 0.16;
      const feather = slab([[0, 0], [-L * 0.2, w], [-L, w * 0.55], [-L * 1.04, 0], [-L * 0.82, -w * 0.35], [-L * 0.1, -w * 0.4]], 0.35, i ? GOLD() : role(mat('#FFD966', { metal: 1, rough: 0.15, emissive: '#A07800', intensity: 0.4 }), 'metal'), { bevel: 0.08 });
      feather.rotation.z = -0.55 + tilt * 0.6;
      feather.position.z = (i - 1) * 0.25 * Math.sign(z);
      wing.add(feather);
    });
    wing.position.set(x, y, z);
    wing.rotation.y = Math.sign(z) * -0.35; // 바깥으로 조금 벌어짐
    g.add(wing);
  }
}

/** 빛의 버전으로 만든다: 노랑·하양·검정 색에 황금 날개(wings: [x, y, 옆 거리, 크기]) */
function lightVersion(make, wings) {
  ePal = LIGHT_PAL;
  try {
    const g = make();
    goldWings(g, ...wings);
    g.userData.light = true;
    return g;
  } finally { ePal = null; }
}
const baekyaShape = () => lightVersion(energyPistolModel, [-4.5, 1.6, 1.7, 9]);
const seomgwangShape = () => lightVersion(energyRifleModel, [-8, 4.2, 2.2, 11]);
/** 모서리를 깎은 사각형 옆모습(x0~x1, y0~y1, 깎는 크기 c) */
const chamfer = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
/** 육각 문양: 검은 육각 받침 + 양옆 면에 푸르게 빛나는 육각 고리. (x, y) 가운데, r 반지름, depth 총 두께(z) */
function hexEmblem(g, x, y, r, depth) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth + 0.5, 6), E_BLACK());
  base.rotation.x = Math.PI / 2;
  base.position.set(x, y, 0);
  g.add(base);
  for (const side of [1, -1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.58, r * 0.14, 6, 6), E_GLOW());
    ring.rotation.z = Math.PI / 6;
    ring.position.set(x, y, side * (depth / 2 + 0.3));
    const core = new THREE.Mesh(new THREE.CircleGeometry(r * 0.42, 6), mat('#0E2A33', { metal: 0.2, rough: 0.3, emissive: '#0A5A6A', intensity: 0.8 }));
    core.rotation.set(0, side > 0 ? 0 : Math.PI, Math.PI / 6);
    core.position.set(x, y, side * (depth / 2 + 0.28));
    g.add(ring, core);
  }
}
/** 양옆 면에 붙는 얇은 판(옆모습 points, 두께 t, 가운데에서 면까지 z) */
function sidePlates(g, points, t, material, z) {
  for (const side of [1, -1]) g.add(slab(points, t, material, { bevel: 0.05, z: side * z }));
}

/**
 * 에너지 돌격소총(전설): 흰 윗몸통 앞쪽 옆면에 길게 빛나는 푸른 띠, 그 아래 검은 총열 덮개, 총구는 검은 덮개에 위(가늠쇠)·아래 두 총열.
 * 가운데 검은 육각 받침에 푸른 육각 고리, 그 위 작은 가늠자. 뒤는 흰 개머리판을 검은 테가 감싸고 손잡이와 이어진 큰 구멍(엄지 구멍 개머리판),
 * 개머리판 위 뒤쪽에 짧은 푸른 띠. 위에 검은 망원 조준경(앞뒤 렌즈가 푸르게 빛남).
 */
function energyRifleShape() {
  const g = new THREE.Group();
  // 흰 윗몸통(앞이 조금 높고, 앞 끝은 비스듬히)
  g.add(slab([[-9, -0.6], [31, -0.6], [33, 1.2], [33, 4.0], [30, 5.4], [7, 5.4], [4, 4.2], [-9, 4.2]], 3.6, E_WHITE(), { bevel: 0.3 }));
  g.add(box(25, 0.6, 2.2, E_BLACK(), 18.5, 5.6)); // 윗면 검은 띠
  // 옆면 푸른 빛 띠(양쪽)와 그 둘레 검은 테
  sidePlates(g, chamfer(6.8, 0.7, 29.2, 4.3, 1.5), 0.2, E_BLACK(), 1.86);
  sidePlates(g, chamfer(7.5, 1.2, 28.5, 3.8, 1.2), 0.3, E_GLOW(), 2.0);
  // 검은 총열 덮개(아래) · 그 아래 짙은 회색 받침
  g.add(slab([[2, -0.6], [31, -0.6], [31, -2.6], [28, -4.4], [6, -4.4], [2, -2.8]], 3.2, E_BLACK(), { bevel: 0.3 }));
  g.add(slab([[6, -4.2], [27, -4.2], [25, -6.6], [9, -6.6]], 2.6, E_DARK(), { bevel: 0.35 }));
  // 총구: 검은 덮개 + 위 총열(가늠쇠) · 아래 굵은 총열(안쪽이 푸르게 빛남)
  g.add(slab([[32, -1.4], [35.5, -1.4], [35.5, 4.4], [32, 4.4]], 3.0, E_BLACK(), { bevel: 0.3 }));
  g.add(tube(0.8, 0.8, 35, 38.2, E_BLACK(), { y: 3.1, seg: 14 }));
  g.add(tube(1.25, 1.25, 35, 37.6, E_BLACK(), { y: 0.3, seg: 16 }));
  g.add(tube(0.7, 0.7, 37.5, 37.7, E_BORE(), { y: 0.3, seg: 14 }));
  g.add(slab([[33.4, 4.2], [35.2, 4.2], [35, 6.6], [34, 6.6]], 0.7, E_BLACK(), { bevel: 0.05 })); // 가늠쇠
  // 가운데 육각 문양 · 그 위 가늠자
  hexEmblem(g, -1.5, 1.8, 2.9, 3.8);
  // 망원 조준경(개조 스코프를 달면 숨김): 받침 두 개 · 몸통 · 앞 큰 렌즈통 · 뒤 접안부 · 위 조절 손잡이 · 푸른 렌즈
  const sight = sub(g);
  for (const x of [-5, 2]) sight.add(slab([[x - 1.4, 4.1], [x + 1.4, 4.1], [x + 1, 6.9], [x - 1, 6.9]], 1.8, E_BLACK(), { bevel: 0.1 }));
  sight.add(tube(1.2, 1.2, -9, 5, E_BLACK(), { y: 8.0, seg: 18 }));
  sight.add(tube(1.3, 2.0, 5, 8.4, E_BLACK(), { y: 8.0, seg: 18 }));
  sight.add(tube(1.7, 1.4, -11.4, -9, E_BLACK(), { y: 8.0, seg: 18 }));
  sight.add(box(1.6, 1.0, 1.6, E_BLACK(), -1.5, 9.4));
  for (const [x, r, face] of [[8.45, 1.75, 1], [-11.45, 1.4, -1]]) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(r, 20), E_BORE());
    lens.rotation.y = face * Math.PI / 2;
    lens.position.set(x, 8.0, 0);
    sight.add(lens);
  }
  // 손잡이
  g.add(slab([[-5, -0.6], [-9.8, -0.6], [-12.8, -12.2], [-12.2, -14.2], [-9.4, -13.6]], 3.0, E_BLACK(), { bevel: 0.35 }));
  g.add(box(0.35, 1.8, 0.5, E_BLACK(), -4.4, -1.8)); // 방아쇠
  // 에너지 탄창: 손잡이 앞 검은 상자 안에 빛나는 전지 띠(장전하면 빼고 새 탄창을 끼운다)
  const mag = magazine(g, [
    slab([[-2.6, -0.6], [3.6, -0.6], [4.4, -9.6], [-1.6, -10.2]], 2.6, E_BLACK(), { bevel: 0.25 }),
    box(4.4, 6.0, 2.8, E_GLOW(), 0.8, -5.2),
    box(6.4, 0.7, 3.0, E_WHITE(), 1.4, -10.2),
  ], [0.08, -1], [1.4, -10.6]);
  // 개머리판(개조 개머리판을 달면 숨김): 흰 윗판 · 뒤쪽 짧은 푸른 띠 · 손잡이 뒤로 이어진 검은 테(가운데 큰 구멍)
  const stock = sub(g);
  stock.add(slab([[-9, 4.2], [-9, -0.6], [-31, -0.6], [-32, 1.2], [-30.5, 3.4], [-12, 4.2]], 3.4, E_WHITE(), { bevel: 0.3 }));
  sidePlates(stock, chamfer(-26.5, 1.0, -21.5, 2.6, 0.7), 0.3, E_GLOW(), 1.85);
  stock.add(slab([[-10.2, -0.6], [-32, -0.6], [-32.2, -8.4], [-29, -11.8], [-13.4, -14.0], [-12.4, -11.6]], 3.0, E_BLACK(), {
    bevel: 0.35, holes: [[[-12.4, -3.0], [-15.0, -10.8], [-28.4, -9.2], [-28.8, -3.0]]],
  }));
  g.userData = {
    muzzle: [38.4, 0.3, 0], grip: { x: -7.7, y: -7.4, tilt: 0.32, w: 3.0, d: 3.6 }, support: { x: 17, y: -2.6, r: 3.0 }, mag,
    mods: { size: 1, bore: 1.15, scope: [-2, 4.2], sight, stock, stockAt: [-9.4, 1.6], stockFit: { len: 20, top: 2.6, bottom: -9.6 } },
  };
  return g;
}

/**
 * 에너지 권총(전설 쌍권총의 한 자루): 검은 몸통 위 흰 슬라이드 판(앞뒤 두 장, 윗면 가운데 검은 홈), 손잡이 위 검은 육각 받침에 푸른 육각 고리,
 * 아래가 앞으로 말린 검은 손잡이, 육각 문양 아래 작은 장식 고리.
 */
function energyPistolShape() {
  const g = new THREE.Group();
  g.add(slab([[-10, -0.8], [9, -0.8], [9.4, 0.6], [8.6, 2.2], [-9.4, 2.2], [-10, 1.2]], 2.8, E_BLACK(), { bevel: 0.25 }));
  // 흰 슬라이드 판(옆면 앞·뒤, 윗면)
  sidePlates(g, [[1.6, 0.0], [8.6, 0.0], [8.9, 0.8], [8.3, 1.9], [0.8, 1.9]], 0.22, E_WHITE(), 1.45);
  sidePlates(g, [[-9.3, 0.0], [0.6, 0.0], [-0.2, 1.9], [-8.9, 1.9], [-9.5, 1.1]], 0.22, E_WHITE(), 1.45);
  g.add(box(17.6, 0.35, 2.2, E_WHITE(), -0.4, 2.35));
  g.add(box(17.6, 0.4, 0.35, E_BLACK(), -0.4, 2.45)); // 윗면 가운데 검은 홈
  g.add(box(0.6, 0.7, 0.6, E_BLACK(), -8.8, 2.8)); // 가늠자
  g.add(box(0.5, 0.6, 0.4, E_BLACK(), 7.8, 2.75)); // 가늠쇠
  g.add(tube(0.55, 0.55, 9.2, 9.5, E_BORE(), { y: 0.6, seg: 14 }));
  // 몸통 아래 · 방아쇠울 · 굽은 손잡이(아래가 앞으로 말림)
  const frame = [[-10.2, -0.8], [7.4, -0.8], [7.4, -2.2], [3.8, -2.4], [3.4, -4.1], [2.2, -4.6], [-0.2, -4.6], [-1.4, -3.4],
    [-2.4, -4.6], [-3.4, -11.6], [-2.4, -12.6], [-3.0, -13.8], [-5.6, -14.2], [-9.4, -13.4], [-11.2, -11.8], [-10.4, -3.6], [-11, -2.2]];
  const guard = [[2.8, -2.3], [2.6, -3.6], [1.9, -4.0], [-0.1, -4.0], [-0.9, -3.0], [-1.1, -2.3]];
  g.add(slab(frame, 2.6, E_BLACK(), { bevel: 0.3, holes: [guard] }));
  const trigger = box(0.35, 1.5, 0.45, E_DARK(), 1.0, -3.0);
  trigger.rotation.z = 0.25;
  g.add(trigger);
  hexEmblem(g, -4.6, -1.9, 2.1, 2.8);
  // 육각 문양 아래 작은 장식 고리
  g.add(box(0.22, 1.4, 0.22, mat('#C9D2DA', { metal: 0.9, rough: 0.25 }), -4.6, -4.6, 1.7));
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), E_GLOW());
  gem.position.set(-4.6, -5.6, 1.7);
  g.add(gem);
  g.userData = {
    muzzle: [9.6, 0.6, 0], grip: { x: -6.6, y: -7.8, tilt: 0.24, w: 2.6, d: 5.0 }, pivot: [0.8, -3.0],
    mods: { size: 0.55, bore: 0.6, scope: [-3.4, 2.5] },
  };
  return g;
}

/**
 * 유탄 발사기(보조무기): 짧고 굵은 총열(앞 고리·홈), 돌아가는 6발 실린더, 접이식 개머리판, 앞 손잡이, 위에 커다란 조준경(스코프).
 */
function grenadeLauncherShape() {
  const g = new THREE.Group();
  const OD = role(mat('#4B5240', { metal: 0.25, rough: 0.6 }), 'furniture');
  // 총열(굵음)과 앞 고리
  g.add(tube(2.6, 2.6, 6, 30, BLUED(), { seg: 22 }));
  g.add(tube(3.0, 3.0, 26, 30, STEEL(), { seg: 22 }));
  g.add(tube(2.0, 2.0, 29.8, 30.2, BLACK(), { seg: 18 }));
  for (let x = 9; x < 24; x += 3) g.add(tube(2.75, 2.75, x, x + 0.8, STEEL(), { seg: 20 }));
  // 회전 실린더(6발): 큰 원통 + 홈
  const drum = tube(5.0, 5.0, -6, 6, OD, { seg: 24 });
  g.add(drum);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(box(12.4, 0.8, 0.8, BLACK(), 0, Math.cos(a) * 5.05, Math.sin(a) * 5.05));
  }
  g.add(tube(1.4, 1.4, 6, 7, STEEL(), { seg: 14 }));
  // 몸통 · 손잡이 · 방아쇠울
  g.add(slab([[-14, -2.4], [-6, -2.4], [-6, 3.8], [-14, 3.2]], 3.0, POLY(), { bevel: 0.3 }));
  g.add(slab([[-11.4, -2.4], [-7.8, -2.4], [-9.6, -12.4], [-13.2, -12]], 3.0, POLY(), { bevel: 0.4 }));
  g.add(slab([[-7.6, -2.4], [-3, -2.4], [-3.4, -5.2], [-7.4, -5.2]], 0.8, POLY2(), { bevel: 0.1 }));
  g.add(box(0.35, 1.6, 0.45, BLACK(), -5.6, -3.4));
  // 앞 손잡이
  g.add(slab([[12, -2.4], [15, -2.4], [14.6, -10], [11.6, -10]], 2.6, POLY(), { bevel: 0.4 }));
  // 접이식 개머리판(철사 틀 + 어깨판)
  const stock = sub(g);
  stock.add(box(16, 0.9, 0.9, STEEL(), -22, 2.2, 1.2));
  stock.add(box(16, 0.9, 0.9, STEEL(), -22, -1.8, -1.2));
  stock.add(slab([[-31, -6], [-29, -6], [-29, 4], [-31, 4]], 3.2, POLY(), { bevel: 0.3 }));
  // 위 레일과 커다란 조준경(스코프)
  g.add(rail(-8, 8, 5.4, BLACK()));
  const scope = sub(g);
  scope.add(tube(1.9, 1.9, -8, 8, BLUED(), { y: 9.4, seg: 18 }));
  scope.add(tube(2.6, 1.9, 8, 12, BLUED(), { y: 9.4, seg: 18 }));
  scope.add(tube(2.4, 1.9, -12, -8, BLUED(), { y: 9.4, seg: 18 }));
  scope.add(tube(2.3, 2.3, 11.9, 12.1, mat('#3A6A9A', { metal: 0.9, rough: 0.05, emissive: '#18304A', intensity: 0.6 }), { y: 9.4, seg: 18 }));
  scope.add(box(2.2, 3.4, 2, BLACK(), -3, 6.8));
  scope.add(box(2.2, 3.4, 2, BLACK(), 4, 6.8));
  scope.add(tube(0.9, 0.9, -0.5, 1.5, BLACK(), { y: 12, seg: 12 }));
  g.userData = { muzzle: [30.4, 0, 0], grip: { x: -9.6, y: -7.4, tilt: 0.2, w: 3.0, d: 3.6 }, support: { x: 13.4, y: -6, r: 2.0 } };
  return g;
}

/**
 * 전기충격기 발사기(보조무기): 노란 몸통에 검은 손잡이, 앞에 넓은 발사구(안쪽에 노란 전기충격기 탄과 푸른 전극),
 * 옆면 노랑·검정 경고 띠와 푸른 충전 표시등.
 */
function stunLauncherShape() {
  const g = new THREE.Group();
  const YEL = role(mat('#F2C230', { metal: 0.2, rough: 0.45 }), 'furniture');
  g.add(slab([[-10, -2], [16, -2], [18, 0], [18, 5], [16, 7], [-6, 7], [-10, 4]], 4.4, YEL, { bevel: 0.5 }));
  // 발사구(검은 사각 테두리 · 안쪽 탄 · 전극)
  g.add(slab([[17, -2.6], [22, -2.6], [22, 7.6], [17, 7.6]], 5.6, BLACK(), { bevel: 0.3, holes: [[[17.6, -1.2], [21.4, -1.2], [21.4, 6.2], [17.6, 6.2]]] }));
  const dart = sub(g);
  dart.add(box(4, 6, 3.6, mat('#F7D560', { metal: 0.3, rough: 0.4 }), 19.4, 2.5));
  for (const z of [-1.2, 1.2]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), E_GLOW());
    e.position.set(21.6, 2.5, z);
    dart.add(e);
  }
  // 옆면 경고 띠와 충전 표시등
  for (const side of [1, -1]) {
    for (let i = 0; i < 6; i++) g.add(box(2, 1.4, 0.3, i % 2 ? BLACK() : YEL, -4 + i * 2.2, 5.4, side * 2.35));
    for (let i = 0; i < 3; i++) g.add(box(1.4, 1, 0.3, E_GLOW(), 6 + i * 2.2, 1.4, side * 2.35));
  }
  // 손잡이 · 방아쇠
  g.add(slab([[-6, -2], [-1.6, -2], [-3.6, -12.6], [-7.6, -12.2]], 3.4, POLY(), { bevel: 0.45 }));
  g.add(box(0.4, 2, 0.5, BLACK(), 0.6, -3.4));
  // 위 작은 가늠자
  g.add(box(6, 1.2, 1.4, BLACK(), 2, 7.6));
  g.userData = { muzzle: [22.4, 2.5, 0], grip: { x: -4.6, y: -7.4, tilt: 0.2, w: 3.4, d: 4.4 }, support: { x: 10, y: -2, r: 2.4 }, dart };
  return g;
}

/**
 * 화염방사기: 길고 짙은 남색 주 관 위로 큰 휜 손잡이, 그 아래 나란한 연료관(검은 이음 슬리브 여러 개)이 앞에서 위로 굽어 점화구로 올라가고,
 * 앞 끝에는 구멍이 숭숭 뚫린 붉은 방열 덮개와 작은 불씨. 가운데 아래 붉은 연료통, 뒤 손잡이, 뒤쪽 아래 작은 붉은 통에 은빛 갈매기 줄무늬.
 */
function flamethrowerShape() {
  const g = new THREE.Group();
  const PIPE = role(mat('#262B36', { metal: 0.55, rough: 0.42 }), 'metal');
  const SLEEVE_B = mat('#121418', { metal: 0.1, rough: 0.8 });
  const RED = role(mat('#8E1C1E', { metal: 0.25, rough: 0.5 }), 'furniture');
  const SILVER = mat('#C9CED6', { metal: 0.9, rough: 0.25 });
  const HOLE = mat('#050505', { rough: 1 });
  // 주 관
  g.add(tube(1.3, 1.3, -26, 46, PIPE, { seg: 16 }));
  // 앞 붉은 방열 덮개(구멍: 둘레 6개 × 길이 3줄, 줄마다 엇갈림)
  g.add(tube(3.0, 3.0, 44, 55, RED, { seg: 20 }));
  g.add(tube(3.15, 3.15, 54.4, 55.2, RED, { seg: 20 }));
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + (i % 2) * (Math.PI / 6);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.85, 10), HOLE);
      hole.position.set(46.5 + i * 3.2, Math.cos(a) * 3.03, Math.sin(a) * 3.03);
      hole.lookAt(hole.position.x, Math.cos(a) * 10, Math.sin(a) * 10);
      g.add(hole);
    }
  }
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(2.5, 18), HOLE);
  mouth.rotation.y = Math.PI / 2;
  mouth.position.set(55.25, 0, 0);
  g.add(mouth);
  // 아래 연료관 · 검은 슬리브 · 앞에서 위로 굽어 점화구로
  g.add(tube(0.85, 0.85, -6, 41, PIPE, { y: -4.2, seg: 12 }));
  for (const [x0, x1] of [[-2, 3], [6, 10], [14, 23], [27, 30], [33, 36]]) g.add(tube(1.35, 1.35, x0, x1, SLEEVE_B, { y: -4.2, seg: 14 }));
  const bend = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.85, 10, 16, Math.PI / 2), PIPE);
  bend.position.set(41, -0.8, 0);
  bend.rotation.z = -Math.PI / 2;
  g.add(bend);
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 5.2, 10), PIPE);
  riser.position.set(44.4, 1.8, 0);
  g.add(riser);
  g.add(box(1.8, 1.6, 1.8, SLEEVE_B, 44.4, 3.4, 0)); // 점화구(방열 덮개 위로 솟음)
  const pilot = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 10), mat('#FFC23A', { emissive: '#FF8A1A', intensity: 2.6, rough: 0.3 }));
  pilot.position.set(44.6, 5.6, 0);
  g.add(pilot);
  // 큰 휜 손잡이(위)
  const handle = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.5, 8, 6, Math.PI), SLEEVE_B);
  handle.position.set(-4, 1.2, 0);
  g.add(handle);
  for (const x of [-8.6, 0.6]) g.add(box(1.2, 1.4, 1.6, SLEEVE_B, x, 1.0));
  // 가운데 아래 붉은 연료통(둥근 끝) · 이음 부품
  g.add(box(1.6, 3.6, 1.6, SLEEVE_B, 8, -6.6));
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(3.3, 9, 6, 18), RED);
  tank.position.set(8, -14.6, 0);
  g.add(tank);
  // 뒤 손잡이 · 방아쇠
  g.add(box(4, 3, 2.6, SLEEVE_B, -12, -1.4));
  g.add(slab([[-13.6, -2.6], [-10.6, -2.6], [-11.4, -14], [-14.2, -14]], 2.6, SLEEVE_B, { bevel: 0.4 }));
  g.add(box(0.4, 2.0, 0.5, SLEEVE_B, -9.4, -3.8));
  // 뒤쪽 작은 붉은 통 · 은빛 갈매기 줄무늬 · 뒤 받침
  g.add(tube(2.3, 2.3, -27, -16, RED, { y: -4.6, seg: 18 }));
  for (let i = 0; i < 3; i++) {
    for (const side of [1, -1]) {
      const stripe = box(0.6, 3.0, 0.5, SILVER, -24.6 + i * 1.6, -4.6 + side * 1.0, 2.2);
      stripe.rotation.z = side * 0.6;
      g.add(stripe);
    }
  }
  g.add(box(3, 8, 2.4, PIPE, -27.5, -3.0));
  g.add(box(4.5, 1.2, 2.4, SLEEVE_B, -26, -7.4));
  g.userData = { muzzle: [55.6, 0, 0], grip: { x: -12.4, y: -8.2, tilt: 0.08, w: 2.6, d: 3.0 }, support: { x: 24, y: -4.2, r: 1.4 } };
  return g;
}


/** 카타나: 길고 살짝 휜 칼날(+X), 둥근 날밑(츠바), 검은 끈을 감은 긴 손잡이 */
function katanaShape() {
  const g = new THREE.Group();
  const blade = mat('#DDE2E8', { metal: 1, rough: 0.12 });
  // 칼날: 위로 살짝 휜 옆모습(등 쪽이 위)
  const pts = [];
  for (let i = 0; i <= 12; i++) { const x = 1.2 + (i / 12) * 46; pts.push([x, 0.04 * ((x - 1.2) / 46) ** 2 * 46 - 0.6]); }
  const top = pts.map(([x, y]) => [x, y + 1.9 - (x > 42 ? (x - 42) * 0.3 : 0)]);
  g.add(slab([...pts, [48.5, 1.2], ...top.reverse()], 0.45, blade, { bevel: 0.08 }));
  g.add(box(44, 0.25, 0.5, mat('#9AA1AA', { metal: 1, rough: 0.2 }), 24, 0.2)); // 칼날 무늬(하몬) 줄
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.8, 18), mat('#2A2420', { metal: 0.7, rough: 0.4 }));
  guard.rotation.z = Math.PI / 2;
  guard.position.set(0.6, 0.6, 0);
  g.add(guard);
  g.add(tube(1.1, 1.1, -12, 0, mat('#151417', { rough: 0.9 }), { y: 0.6 }));
  for (let x = -11; x < -0.5; x += 1.6) g.add(box(0.6, 2.4, 2.4, mat('#3A2A55', { rough: 0.8 }), x, 0.6).rotateX(0.7));
  g.userData = { muzzle: [48, 1, 0], grip: { x: -5.5, y: 0.6, tilt: Math.PI / 2, w: 2.2, d: 2.6 } };
  return g;
}

/** 폭동 진압 방패: 검은 테두리의 커다란 투명 방패(가운데 보는 창), 안쪽 손잡이 */
function riotShieldShape() {
  const g = new THREE.Group();
  const clear = new THREE.MeshPhysicalMaterial({ color: '#B8C8DA', roughness: 0.15, metalness: 0, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 46, 28), clear);
  g.add(panel);
  const rim = mat('#15171C', { metal: 0.3, rough: 0.6 });
  g.add(box(1.6, 1.6, 28, rim, 0, 23), box(1.6, 1.6, 28, rim, 0, -23), box(1.6, 46, 1.6, rim, 0, 0, 14), box(1.6, 46, 1.6, rim, 0, 0, -14));
  g.add(box(1.4, 3, 20, mat('#E8ECF2', { rough: 0.6 }), 0.1, 8)); // 흰 띠
  g.add(box(4, 2.4, 2.4, rim, -2.5, -2));
  g.userData = { muzzle: [2, 0, 0], grip: { x: -4, y: -2, tilt: 0, w: 2.4, d: 2.8 }, noHands: true };
  return g;
}

/** 화염폭탄: 기름이 든 초록 유리병에 불붙은 천 심지 */
function firebombShape() {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#4E8A3A', roughness: 0.15, transparent: true, opacity: 0.75 });
  g.add(lathe([[-7, 0.1], [-7, 3.2], [1, 3.4], [3, 1.4], [6, 1.1], [7, 1.2]], glass));
  g.add(lathe([[-6.5, 0.1], [-6.5, 2.8], [-1, 2.9], [-0.5, 0.1]], mat('#C98A2A', { rough: 0.3 })));
  const rag = mat('#D9CDB0', { rough: 1 });
  g.add(box(3, 2.2, 2.2, rag, 8, 0.4).rotateZ(0.3));
  g.add(box(2.6, 1.8, 1.6, rag, 9.6, 1.4).rotateZ(0.8));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5, 10), mat('#FFB23F', { emissive: '#FF7A1A', intensity: 2 }));
  flame.position.set(10.5, 4, 0);
  g.add(flame);
  g.userData = { muzzle: [11, 3, 0], grip: { x: -3, y: 0, tilt: Math.PI / 2, w: 3.2, d: 3.4 } };
  return g;
}

/** 구급상자(전설 보조무기): 빨간 상자에 흰 십자, 위 손잡이·금속 걸쇠 */
function medkitShape() {
  const g = new THREE.Group();
  const red = mat('#C8281E', { metal: 0.1, rough: 0.45 }), white = mat('#F4F4F2', { rough: 0.5 });
  g.add(box(12, 8, 4.4, red, 2, 0));
  g.add(box(12.4, 0.8, 4.8, mat('#8E1B14', { rough: 0.5 }), 2, 0)); // 가운데 이음매
  for (const z of [2.25, -2.25]) { g.add(box(5.6, 1.6, 0.2, white, 2, 0, z)); g.add(box(1.6, 5.6, 0.2, white, 2, 0, z)); }
  for (const x of [-2.6, 6.6]) g.add(box(1.2, 1.4, 4.8, STAINLESS(), x, 3.2)); // 걸쇠
  g.add(slab([[-1.4, 4], [5.4, 4], [5.4, 6.4], [-1.4, 6.4]], 1.6, POLY(), { bevel: 0.3, holes: [[[0, 4.6], [4, 4.6], [4, 5.8], [0, 5.8]]] }));
  g.userData = { muzzle: [8, 0, 0], grip: { x: -4, y: -2, tilt: Math.PI / 2, w: 3.2, d: 4.4 }, noFlash: true };
  return g;
}

/**
 * 붕대를 감는 왼팔(구급상자를 쓰는 동안만 보인다): 소매에서 나온 팔뚝을 화면 가운데로 내밀고,
 * 흰 붕대 두루마리가 팔을 빙글빙글 돌며 손목 쪽부터 붕대 감긴 자리가 하나씩 늘어난다(userData.bandage).
 */
function bandageArmShape() {
  const g = new THREE.Group();
  g.add(tube(2.9, 2.9, -26, -13, SLEEVE(), { seg: 16 }));
  g.add(tube(2.7, 2.9, -14, -12.6, CUFF(), { seg: 16 }));
  g.add(tube(2.1, 2.3, -13, 5, SKIN(), { seg: 16 }));
  const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), SKIN());
  hand.scale.set(4.2, 1.6, 2.8);
  hand.position.set(7.6, 0, 0);
  g.add(hand);
  const white = mat('#FAFAF6', { rough: 0.9 });
  const wraps = [];
  for (let i = 0; i < 8; i++) {
    const w = tube(2.55, 2.55, 3 - i * 1.9, 3 - i * 1.9 + 1.7, white, { seg: 16 });
    w.rotation.x = (i % 2 ? 0.25 : -0.25);
    w.visible = false;
    g.add(w);
    wraps.push(w);
  }
  const roll = new THREE.Group();
  roll.add(tube(1.4, 1.4, -1.1, 1.1, white, { seg: 14 }));
  const tail = box(0.2, 3.2, 1.8, white, 0, 1.6);
  roll.add(tail);
  g.add(roll);
  g.userData = { muzzle: [8, 0, 0], grip: { x: 0, y: 0 }, noHands: true, bandage: { wraps, roll } };
  return g;
}

/** 워프스톤(전설 보조무기): 보라빛으로 빛나는 팔각 수정, 금속 받침 고리 */
function warpstoneShape() {
  const g = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(3.6, 0), mat('#B78CFF', { metal: 0.2, rough: 0.1, emissive: '#7A3DFF', intensity: 1.8 }));
  crystal.scale.set(1, 1.5, 1);
  crystal.position.set(2, 3.4, 0);
  g.add(crystal);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.45, 8, 20), GOLD());
  ring.rotation.x = Math.PI / 2;
  ring.position.set(2, 1.2, 0);
  g.add(ring);
  g.userData = { muzzle: [2, 6, 0], grip: { x: -3, y: 0, tilt: Math.PI / 2, w: 3.2, d: 3.4 }, noFlash: true, crystal };
  return g;
}

/** 섬광탄 권총: 주황 몸통에 굵은 총열(안에 섬광탄), 검은 손잡이 */
function flareGunShape() {
  const g = new THREE.Group();
  const orange = role(mat('#F07A1A', { metal: 0.15, rough: 0.45 }), 'furniture');
  g.add(slab([[-5, -1], [5, -1], [6, 3], [-5, 3.2]], 3.4, orange, { bevel: 0.4 }));
  g.add(tube(2.4, 2.4, 2, 16, orange, { y: 1.6 }));
  g.add(tube(1.6, 1.6, 15.8, 16.4, mat('#FFF2C0', { emissive: '#FFE070', intensity: 1.6 }), { y: 1.6 }));
  g.add(slab([[-5, -1], [-1, -1], [-3, -10], [-7, -9.6]], 3.0, POLY(), { bevel: 0.4 }));
  g.add(box(0.4, 1.8, 0.5, BLACK(), 0.4, -2.2));
  g.add(box(1.4, 1.6, 1, BLACK(), -3.6, 3.8));
  g.userData = { muzzle: [16.6, 1.6, 0], grip: { x: -3.8, y: -5.4, tilt: 0.2, w: 2.8, d: 3.6 } };
  return g;
}


/** AK-47: 나무 개머리판·총열 덮개, 찍어 만든 리시버, 총열 위 가스관, 크게 휜 바나나 탄창, 앞 가늠쇠 */
function ak47Shape() {
  const g = new THREE.Group();
  g.add(slab([[-12, -1.8], [8, -1.8], [8, 2.2], [-10, 2.6], [-12, 2.2]], 3.2, STEEL(), { bevel: 0.25 }));
  g.add(box(10, 0.4, 0.08, BLUED(), -2, 1.2, 1.64)); // 덮개 홈
  g.add(box(2.2, 0.8, 1.2, STEEL(), -2, 0.6, 2.1)); // 장전 손잡이
  // 나무 총열 덮개(아래)·가스관 덮개(위)
  g.add(slab([[8, -1.8], [22, -1.4], [22, 0.6], [8, 0.6]], 3.4, WOOD(), { bevel: 0.4 }));
  g.add(tube(1.0, 1.0, 8, 22, WOOD(), { y: 2.2 }));
  g.add(tube(0.55, 0.55, 22, 30, STEEL(), { y: 2.2 })); // 가스관
  g.add(tube(0.7, 0.65, 22, 40, STEEL(), { seg: 14 })); // 총열
  g.add(slab([[34, 0.3], [36, 0.3], [35.6, 4.2], [34.4, 4.2]], 1.2, BLUED(), { bevel: 0.1 })); // 가늠쇠
  g.add(tube(1.0, 1.0, 39, 41.5, BLUED(), { seg: 12 })); // 총구 보정기
  g.add(box(3, 1.4, 1.8, BLUED(), 4, 3.0)); // 가늠자
  const mag = magazine(g, [
    slab([[-3.6, -1.8], [2.6, -1.8], [5.4, -9.0], [8.6, -16.0], [3.0, -18.4], [-1.0, -11.2]], 2.6, MAGMAT(), { bevel: 0.25 }),
  ], [0.35, -1], [5.8, -17.4]);
  g.add(box(6.0, 0.45, 1.3, STEEL(), -7.4, -5.3));
  g.add(box(0.5, 2.1, 1.3, STEEL(), -4.4, -4.3));
  const trig = box(0.35, 1.7, 0.45, BLACK(), -6, -4.0);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[-11, -1.8], [-7.8, -1.8], [-10, -12.6], [-13.8, -12.2]], 3.0, WOOD_DARK(), { bevel: 0.45 }));
  // 나무 개머리판(아래로 꺾인 모양)
  g.add(slab([[-12, 2.2], [-12, -1.8], [-36, -8.6], [-37.4, -8.0], [-37.4, 1.6], [-24, 2.0]], 3.6, WOOD(), { bevel: 0.4 }));
  g.add(box(0.9, 10.4, 3.8, BLACK(), -37.8, -3.4));
  g.userData = { muzzle: [41.6, 0, 0], grip: { x: -11, y: -7.4, tilt: 0.22, w: 3.0, d: 3.8 }, support: { x: 15, y: -0.6, r: 2.3 }, mag };
  return g;
}

/**
 * 점사 소총: 우밋이 준 사진대로. 온통 검은 각진 소총으로, 가는 총열 뒤에 깎인 앞판, 옆 홈이 파인 넓은 덮개, 세모로 뚫린 앞 가늠쇠 탑,
 * 구멍 난 운반 손잡이, 앞으로 휜 굵은 탄창, 그 바로 뒤의 커다란 네모 손잡이, 가는 대에 달린 개머리판, 은색 둥근 핀.
 */
function burstRifleShape() {
  const g = new THREE.Group();
  const body = role(mat('#2A2E35', { metal: 0.25, rough: 0.5 }), 'furniture'), dark = role(mat('#17191D', { metal: 0.35, rough: 0.5 }), 'metal'), slate = role(mat('#3A414B', { metal: 0.3, rough: 0.48 }), 'furniture');
  const pin = (x, y, z, d = 0.55) => { for (const k of [1, -1]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(d, d, 0.35, 14), STAINLESS()); q.rotation.x = Math.PI / 2; q.position.set(x, y, z * k); g.add(q); } };
  // 총열과 총구
  g.add(tube(1.15, 1.15, 22, 40, dark, { seg: 16 }), tube(0.72, 0.72, 39.9, 40.1, BLACK(), { seg: 14 }));
  // 앞판(모서리를 깎은 두꺼운 판)과 총열 덮개(옆에 긴 홈)
  g.add(slab([[20.4, -4.2], [22.2, -5.0], [24.6, -4.0], [24.6, 2.6], [23.0, 4.0], [20.4, 4.0]], 7.4, dark, { bevel: 0.5 }));
  g.add(slab([[2, -4.0], [20.6, -4.2], [20.6, 3.4], [2, 3.4]], 5.6, slate, { bevel: 0.75 }));
  for (const z of [2.9, -2.9]) { g.add(box(16.6, 1.7, 0.5, dark, 11.4, 1.3, z)); g.add(box(17.4, 0.7, 0.7, body, 11.4, -1.6, z)); }
  g.add(box(17.6, 1.2, 3.2, dark, 11.4, 3.9));
  // 이음 고리와 몸통
  g.add(slab([[0.4, -4.6], [2.8, -4.6], [2.8, 4.4], [0.4, 4.4]], 6.6, dark, { bevel: 0.5 }));
  g.add(slab([[-15.4, -3.6], [1, -4.2], [1, 3.6], [-15.4, 3.6]], 5.2, body, { bevel: 0.6 }));
  for (const z of [2.7, -2.7]) { g.add(box(9.2, 2.2, 0.5, dark, -6, 1.4, z)); g.add(box(1.6, 3.0, 0.6, slate, -13, 1.2, z)); }
  g.add(slab([[-17, -4.2], [-15, -4.2], [-15, 4.2], [-17, 4.2]], 6.2, dark, { bevel: 0.5 }));
  // 앞 가늠쇠: 앞은 곧고 뒤는 비스듬한 탑, 세모 구멍
  for (const z of [1.35, -1.35]) g.add(slab([[13.6, 3.6], [23.4, 3.6], [23.4, 11.6], [20.4, 12.6], [18.6, 11.8]], 0.9, dark, { bevel: 0.16, z, holes: [[[17.2, 5.4], [21.8, 5.4], [21.8, 9.6], [19.8, 10.2]]] }));
  g.add(box(2.6, 1.0, 2.4, dark, 21.6, 11.7), box(0.7, 2.2, 0.7, dark, 22.4, 12.6));
  pin(20.6, 11.2, 1.9, 0.42); pin(15.4, 4.6, 1.9, 0.42); pin(22.5, 4.6, 1.9, 0.42);
  // 운반 손잡이: 앞이 비스듬하고 긴 구멍이 뚫렸다
  g.add(slab([[-15.6, 3.4], [2.6, 3.4], [2.0, 7.0], [-2.0, 9.6], [-14.6, 9.6], [-15.6, 8.6]], 3.0, dark, { bevel: 0.3, holes: [[[-12.8, 5.0], [-0.8, 5.0], [-2.8, 7.8], [-12.8, 7.8]]] }));
  pin(-14.2, 8.4, 1.6, 0.42); pin(-14.2, 4.4, 1.6, 0.42); pin(0.6, 4.6, 1.6, 0.42);
  // 탄창집과 앞으로 휜 굵은 탄창(세로 홈, 벌어진 바닥)
  g.add(slab([[-13.6, -3.4], [3.6, -3.4], [2.6, -6.4], [-3.4, -7.0], [-13.6, -7.0]], 4.6, slate, { bevel: 0.35 }));
  pin(1.0, -4.6, 2.4, 0.75); pin(-6.4, -8.4, 2.2, 0.75);
  const mag = magazine(g, [
    slab([[-4.0, -5.6], [2.8, -5.6], [4.4, -10.4], [8.4, -16.0], [3.0, -21.0], [-1.6, -15.4], [-3.8, -10.0]], 3.4, dark, { bevel: 0.35 }),
    ...[1.9, -1.9].flatMap((z) => [slab([[-1.6, -7], [-0.2, -7], [1.4, -11.4], [4.6, -16.6], [3.4, -17.6], [0.2, -12.0]], 0.5, slate, { bevel: 0.1, z }), slab([[0.8, -7], [1.8, -7], [3.2, -11], [6.4, -15.6], [5.6, -16.4], [2.2, -11.6]], 0.5, slate, { bevel: 0.1, z })]),
    slab([[9.8, -16.0], [11.0, -18.4], [4.2, -24.0], [1.6, -21.4]], 4.6, dark, { bevel: 0.4 }),
  ], [0.45, -1], [5, -20.6]);
  // 커다란 네모 손잡이(밑판에 밝은 턱)
  g.add(slab([[-12.8, -5.6], [-4.6, -5.6], [-4.8, -19.4], [-13.2, -19.8]], 3.6, body, { bevel: 0.55 }));
  g.add(box(4.2, 0.9, 3.9, slate, -7.2, -18.9));
  g.add(box(0.35, 1.7, 0.45, BLACK(), -3.8, -8.0));
  // 개머리판: 가는 대, 뒤로 넓어지는 뼈대, 고무 받침
  g.add(tube(1.4, 1.4, -26, -16.6, dark, { y: 1.2, seg: 16 }));
  g.add(slab([[-29.4, 3.6], [-23.6, 1.6], [-17, -0.6], [-17, -3.2], [-22.4, -5.4], [-25.2, -10.4], [-29.4, -11.4]], 3.0, slate, { bevel: 0.35, holes: [[[-27.6, 0.8], [-23.8, -0.6], [-23.4, -3.6], [-26.0, -6.6], [-27.6, -7.0]]] }));
  g.add(slab([[-31.8, 4.4], [-29.2, 4.4], [-29.2, -11.8], [-30.4, -12.6], [-31.8, -11.8]], 4.6, dark, { bevel: 0.5 }));
  g.userData = { muzzle: [40.2, 0, 0], grip: { x: -9.0, y: -11.4, tilt: 0.04, w: 3.6, d: 6.0 }, support: { x: 12, y: -2.6, r: 3.2 }, mag, mods: { scope: [-6, 9.6] } };
  return g;
}

/**
 * 와일드캣: 스코프 없는 짧은 소총에 아주 긴 곧은 탄창. 모래빛 몸통, 검은 총열 덮개와 구멍 난 소염기, 앞뒤 낮은 가늠쇠, 할퀸 자국 무늬
 */
function wildcatShape() {
  const g = new THREE.Group();
  const sand = role(mat('#B98A4A', { metal: 0.15, rough: 0.5 }), 'furniture'), dark = role(mat('#1D1F24', { metal: 0.45, rough: 0.45 }), 'metal'), claw = mat('#FF7A1F', { rough: 0.4, emissive: '#C23A00', intensity: 0.6 });
  g.add(slab([[-15, -3.2], [6, -3.2], [8, -1.4], [8, 2.4], [5.6, 3.8], [-13.6, 3.8], [-15, 2.6]], 4.6, sand, { bevel: 0.5 }));
  g.add(slab([[8, -2.6], [21, -2.0], [22.4, -0.4], [22.4, 1.8], [20.6, 3.0], [8, 3.0]], 4.2, dark, { bevel: 0.55 }));
  for (const z of [2.2, -2.2]) for (let i = 0; i < 4; i++) g.add(box(1.8, 0.9, 0.4, STEEL(), 10.4 + i * 2.9, 1.2, z));
  g.add(tube(0.95, 0.9, 22, 31, STEEL(), { seg: 16 }), tube(1.6, 1.6, 29, 35, dark, { seg: 8 }), tube(0.8, 0.8, 34.9, 35.1, BLACK(), { seg: 12 }));
  for (const x of [30.6, 32.2, 33.8]) g.add(box(0.7, 0.9, 3.4, BLACK(), x, 0));
  // 낮은 가늠쇠(스코프 없음)
  g.add(box(22, 0.7, 1.7, dark, -3, 4.1), slab([[19, 2.8], [21.6, 2.8], [21, 5.8], [20.2, 5.8]], 0.7, dark, { bevel: 0.08 }));
  for (const z of [0.75, -0.75]) g.add(box(1.4, 1.7, 0.45, dark, -11, 5.2, z));
  for (const z of [2.38, -2.38]) for (let i = 0; i < 3; i++) { const m = box(5.4, 0.5, 0.12, claw, -5.4 + i * 1.3, 1.2 - i * 0.2, z); m.rotation.z = 0.9; g.add(m); }
  g.add(box(4.6, 1.3, 0.3, BLACK(), 2.6, 1.8, 2.25)); // 탄피 구멍
  // 아주 긴 탄창: 몸통 높이의 네 배쯤, 옆에 남은 총알이 보이는 홈
  const mag = magazine(g, [
    slab([[-0.6, -3.0], [4.4, -3.0], [7.4, -33.6], [2.4, -34.2]], 2.6, dark, { bevel: 0.3 }),
    ...[1.4, -1.4].flatMap((z) => Array.from({ length: 9 }, (_, i) => box(2.4, 0.9, 0.2, BRASS(), 2.3 + i * 0.29, -6 - i * 2.9, z))),
    slab([[1.6, -33.6], [8.2, -33.0], [8.4, -35.4], [1.6, -36.0]], 3.4, sand, { bevel: 0.35 }),
  ], [0.1, -1], [5, -34.6]);
  g.add(box(6.4, 0.45, 1.3, STEEL(), -5.0, -6.6), box(0.45, 3.4, 1.3, STEEL(), -1.9, -5.0));
  const trig = box(0.35, 1.8, 0.45, BLACK(), -4.4, -5.0); trig.rotation.z = 0.25; g.add(trig);
  g.add(slab([[-11.6, -3.2], [-7.6, -3.2], [-9.8, -13.6], [-14.0, -13.2]], 3.2, dark, { bevel: 0.5 }));
  g.add(slab([[-15, 2.6], [-15, -2.4], [-20, -3.0], [-31, -7.6], [-31, 3.0]], 3.0, sand, { bevel: 0.45, holes: [[[-20, 0.6], [-28, 0.8], [-28, -4.0], [-20.6, -1.4]]] }));
  g.add(box(1.4, 11, 3.4, BLACK(), -31.6, -2.2));
  g.userData = { muzzle: [35.2, 0, 0], grip: { x: -10.6, y: -7.8, tilt: 0.2, w: 3.2, d: 4.4 }, support: { x: 14, y: -1.8, r: 2.6 }, mag, mods: { scope: [-4, 4.4] } };
  return g;
}

/** 개틀링: 총열 여섯 개 묶음(돈다)·앞뒤 고리, 네모난 몸통, 위 손잡이, 옆 탄통과 탄띠 */
function gatlingShape() {
  const g = new THREE.Group();
  g.add(slab([[-14, -4], [4, -4], [4, 5], [-14, 5]], 7.0, STEEL(), { bevel: 0.6 }));
  const barrels = new THREE.Group();
  barrels.position.set(4, 0.5, 0);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    barrels.add(tube(0.8, 0.8, 0, 34, STEEL(), { y: Math.cos(a) * 2.4, z: Math.sin(a) * 2.4, seg: 10 }));
  }
  for (const x of [2, 16, 31]) barrels.add(tube(3.4, 3.4, x, x + 1.4, BLUED(), { seg: 18 }));
  g.add(barrels);
  g.add(slab([[-10, 5], [0, 5], [-2, 10], [-8, 10]], 2.0, BLUED(), { bevel: 0.3, holes: [[[-7.6, 6.2], [-2.4, 6.2], [-3.2, 8.8], [-6.8, 8.8]]] })); // 위 손잡이
  // 옆 탄통·탄띠
  g.add(box(10, 8, 6, OLIVE(), -6, -6, -6.5));
  for (let i = 0; i < 4; i++) g.add(box(1.2, 1.6, 0.8, BRASS(), -2 + i * 1.6, -1.6, -4.2));
  g.add(slab([[-12, -4], [-8.4, -4], [-10.4, -13], [-14.4, -12.6]], 3.2, POLY(), { bevel: 0.45 }));
  const trig = box(0.35, 1.7, 0.45, BLACK(), -7.4, -5.4);
  g.add(trig);
  g.userData = { muzzle: [39, 0.5, 0], grip: { x: -12, y: -8.4, tilt: 0.2, w: 3.2, d: 4.2 }, support: { x: -4, y: 9, r: 2.4 }, barrels };
  return g;
}

/** 투척용 단검: 우밋이 준 사진대로. 창끝처럼 뾰족한 양날 칼날(짙은 회색 몸, 밝게 간 날), 세모 구멍이 줄지은 검은 손잡이 */
function throwKnifeShape() {
  const g = new THREE.Group();
  const flat = role(mat('#4B5058', { metal: 0.75, rough: 0.34 }), 'metal'), edge = role(mat('#D9E0E8', { metal: 0.95, rough: 0.14 }), 'metal'), grip = role(mat('#1B1D21', { metal: 0.15, rough: 0.6 }), 'furniture');
  const y0 = 0.4;
  for (const s of [1, -1]) {
    const inner = [[0.2, y0 + 0.75 * s], [6, y0 + 0.95 * s], [14, y0 + 0.8 * s], [20.5, y0]], outer = [[0.2, y0 + 1.7 * s], [6, y0 + 2.1 * s], [14.6, y0 + 1.8 * s], [22.5, y0]];
    g.add(cuttingEdge(s > 0 ? inner.slice().reverse() : inner, s > 0 ? outer.slice().reverse() : outer, 0.7, edge));
  }
  g.add(slab([[-0.4, y0 - 0.75], [6, y0 - 0.95], [14, y0 - 0.8], [20.5, y0], [14, y0 + 0.8], [6, y0 + 0.95], [-0.4, y0 + 0.75]], 0.72, flat, { bevel: 0 }));
  // 손잡이: 칼날 쪽이 벌어진 짧은 목, 세모 구멍 다섯
  g.add(slab([[-1.6, y0 - 1.9], [0.5, y0 - 1.7], [0.5, y0 + 1.7], [-1.6, y0 + 1.9]], 1.5, grip, { bevel: 0.25 }));
  const holes = [0, 1, 2, 3, 4].map((i) => { const x = -3.2 - i * 2.35, up = i % 2 ? 1 : -1; return [[x, y0 + 0.75 * up], [x - 1.7, y0 + 0.75 * up], [x - 0.85, y0 - 0.75 * up]]; });
  g.add(slab([[-14.6, y0 - 1.2], [-13.8, y0 - 1.75], [-1.4, y0 - 1.5], [-1.4, y0 + 1.5], [-13.8, y0 + 1.75], [-14.6, y0 + 1.2]], 1.2, grip, { bevel: 0.2, holes }));
  g.userData = { muzzle: [22.5, y0, 0], pivot: [-1, y0], grip: { x: -7.4, y: y0, tilt: Math.PI / 2, w: 1.8, d: 2.9 } };
  return g;
}

/** 창: 긴 검은 자루, 잎 모양 양날 창날, 붉은 술과 쇠고리, 뒤끝 쇠. 앞이 +X, 손은 자루 가운데 */
function spearShape() {
  const g = new THREE.Group();
  const shaft = role(mat('#33251C', { rough: 0.55 }), 'furniture'), steel = role(mat('#8E98A6', { metal: 0.9, rough: 0.25 }), 'metal'), edge = role(mat('#E4EAF0', { metal: 0.95, rough: 0.12 }), 'metal'), red = mat('#B3261E', { rough: 0.8 });
  g.add(tube(1.05, 1.05, -62, 40, shaft, { seg: 14 }));
  for (const x of [-20, -8, 4, 16]) g.add(tube(1.25, 1.25, x, x + 3, WOOD_DARK(), { seg: 14 }));
  g.add(lathe([[40, 1.5], [43, 1.9], [46, 1.4], [50, 1.1]].map(([x, y]) => [x, y]), steel, 16));
  for (const s of [1, -1]) {
    const inner = [[49, 0.5 * s], [54, 1.6 * s], [62, 1.1 * s], [74, 0]], outer = [[48.6, 1.0 * s], [54, 4.0 * s], [63, 2.7 * s], [77, 0]];
    g.add(cuttingEdge(s > 0 ? inner.slice().reverse() : inner, s > 0 ? outer.slice().reverse() : outer, 1.1, edge));
  }
  g.add(slab([[48.4, -0.5], [54, -1.6], [62, -1.1], [74, 0], [62, 1.1], [54, 1.6], [48.4, 0.5]], 1.12, steel, { bevel: 0 }));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, m = box(7, 0.6, 0.6, red, 38, Math.cos(a) * 1.6 - 0.6, Math.sin(a) * 1.6); m.rotation.z = -0.25; g.add(m); }
  g.add(tube(1.5, 0.4, -62, -68, steel, { seg: 12 }));
  g.userData = { muzzle: [77, 0, 0], pivot: [0, 0], grip: { x: -4, y: 0, tilt: Math.PI / 2, w: 2.2, d: 2.4 }, support: { x: 14, y: 0, r: 1.2 } };
  return g;
}

/** 연막탄: 국방색 원통, 흰 띠와 회색 뚜껑, 안전 손잡이와 고리 */
function smokeBombShape() {
  const g = new THREE.Group();
  const up = (r1, r2, y0, y1, m, seg = 18) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, y1 - y0, seg), m); c.position.y = (y0 + y1) / 2; return c; };
  g.add(up(2.7, 2.7, -5, 5, OLIVE()), up(2.76, 2.76, 1.2, 2.8, mat('#E8ECEF', { rough: 0.6 })), up(2.76, 2.76, -3.2, -2.6, mat('#9AA3AE', { rough: 0.6 })), up(2.9, 2.9, -5.4, -4.8, STEEL()), up(2.4, 1.5, 5, 6.4, STEEL()), up(0.9, 0.9, 6.4, 8, BLUED()));
  const lever = box(0.5, 7.4, 1.2, STEEL(), 2.9, 3.4); lever.rotation.z = 0.12; g.add(lever, box(2.4, 0.5, 1.2, STEEL(), 1.4, 7.6));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.2, 8, 20), STAINLESS()); ring.position.set(-1.9, 7.4, 0); g.add(ring);
  g.userData = { muzzle: [0, 0, 0], grip: { x: 0, y: -1, tilt: 0, w: 5.0, d: 5.0 } };
  return g;
}

/** 접은 터렛(손에 든 모습): 네모난 가방 모양 몸통에 짧은 쌍총열, 접힌 다리 */
function turretKitShape() {
  const g = new THREE.Group(), body = role(mat('#4C5662', { metal: 0.4, rough: 0.45 }), 'metal'), amber = mat('#FFB020', { rough: 0.4, emissive: '#C46A00', intensity: 0.8 });
  g.add(slab([[-9, -6], [8, -6], [11, -3], [11, 3], [8, 5], [-9, 5], [-11, 3], [-11, -4]], 9, body, { bevel: 0.7 }));
  for (const z of [2.4, -2.4]) g.add(tube(0.9, 0.8, 10, 20, BLUED(), { z, seg: 14 }), tube(1.3, 1.3, 18, 20.6, BLACK(), { z, seg: 12 }));
  for (const z of [4.7, -4.7]) { g.add(box(16, 1.2, 0.6, amber, 0, 1.8, z)); for (const x of [-6, 5]) { const m = box(9, 1.3, 1.1, STEEL(), x, -5.4, z); m.rotation.z = x < 0 ? 0.15 : -0.15; g.add(m); } }
  g.add(slab([[-6, 5], [5, 5], [4, 9], [-5, 9]], 1.8, BLACK(), { bevel: 0.3, holes: [[[-3.8, 6], [3, 6], [2.4, 7.8], [-3.2, 7.8]]] }));
  g.userData = { muzzle: [21, 0, 0], grip: { x: -0.4, y: 8.4, tilt: Math.PI / 2, w: 1.8, d: 2.0 } };
  return g;
}

/** 칼날의 날: 두꺼운 안쪽 선(inner)에서 얇은 바깥 선(edge)으로 비스듬히 깎인 면. 두 선은 같은 순서·같은 수의 점 */
function cuttingEdge(inner, edge, depth, material) {
  const pos = [], h = depth / 2;
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let i = 0; i + 1 < inner.length; i++) {
    const [a, b, c, d] = [inner[i], inner[i + 1], edge[i + 1], edge[i]];
    for (const s of [1, -1]) {
      const q = [[...a, h * s], [...b, h * s], [...c, 0.05 * s], [...d, 0.05 * s]];
      if (s < 0) q.reverse();
      tri(q[2], q[1], q[0]); tri(q[3], q[2], q[0]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}
/** 총검: 가는 총열 아래에 총열보다 훨씬 긴 커다란 칼날을 단 짧은 소총. 각진 몸통과 아래로 꺾인 개머리판 */
function bayonetShape() {
  const g = new THREE.Group();
  const body = role(mat('#41464A', { metal: 0.35, rough: 0.55 }), 'metal'), wood = role(mat('#363A3B', { metal: 0.05, rough: 0.65 }), 'furniture');
  const steel = role(mat('#A3AFBF', { metal: 0.5, rough: 0.3 }), 'metal'), edge = role(mat('#7F7DA3', { metal: 0.5, rough: 0.34 }), 'metal');
  // 칼날: 등은 총열 밑에 붙고, 배는 앞에서 두 번 꺾여 올라가 칼끝이 된다
  const belly = [[10, -7.2], [46.6, -9.8], [53.2, -9.0], [60.4, -6.0], [67, -0.2]], inner = [[12.4, -3.8], [45.6, -5.9], [51, -5.2], [57, -3.2], [67, -0.2]];
  g.add(slab([[7, 1.5], [7, -2.6], [8.8, -4.6], [10.2, -4.2], ...inner, [60, 1.0], [48, 1.7]], 1.1, steel, { bevel: 0 }));
  g.add(cuttingEdge([[10.2, -4.2], ...inner], [[8.8, -4.8], ...belly], 1.1, edge));
  // 총열·가늠쇠 고리
  g.add(tube(1.25, 1.15, 6, 45, BLUED(), { y: 2.6, seg: 16 }), tube(1.35, 1.35, 44.2, 46.6, BLUED(), { y: 2.6, seg: 16 }), tube(0.8, 0.8, 46.5, 46.7, BLACK(), { y: 2.6, seg: 14 }));
  g.add(tube(1.8, 1.8, 36.6, 39.6, BLUED(), { y: 2.6, seg: 10 }), box(2.2, 1.6, 1.5, BLUED(), 38.1, 0.8), slab([[37, 4.0], [39.4, 4.0], [38.9, 6.4], [38.0, 6.4]], 0.6, BLUED(), { bevel: 0.08 }));
  // 각진 몸통·탄피 구멍·나사·뒤 가늠자
  g.add(slab([[-5, -3.0], [-2.4, -5.2], [6, -4.6], [9, -1.8], [9, 4.0], [7.4, 4.8], [-1.4, 4.8], [-5, 2.2]], 4.4, body, { bevel: 0.4 }));
  g.add(box(6.2, 1.9, 0.3, BLACK(), 3, 2.4, 2.15));
  for (const [x, y] of [[-2.6, 1.4], [7.2, -0.4]]) for (const z of [-2.3, 2.3]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12), STAINLESS()); q.rotation.x = Math.PI / 2; q.position.set(x, y, z); g.add(q); }
  g.add(box(2.6, 0.7, 1.8, BLUED(), 0.2, 5.0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.2, 8, 16), BLUED());
  ring.rotation.y = Math.PI / 2; ring.position.set(-0.4, 6.1, 0);
  g.add(ring);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 12), BLUED());
  knob.rotation.x = Math.PI / 2; knob.position.set(0.9, 5.4, 0);
  g.add(knob);
  // 방아쇠
  g.add(box(5.0, 0.4, 1.2, STEEL(), -2.6, -8.0), box(0.4, 3.0, 1.2, STEEL(), 0, -6.6), box(0.35, 1.7, 0.45, BLACK(), -2.8, -6.2));
  // 아래로 꺾인 개머리판(손목 자리에 턱이 있다)
  g.add(slab([[-4.4, 2.4], [-10.4, -1.8], [-12.6, -1.4], [-20, -3.2], [-23, -2.4], [-27.4, -16.2], [-21.4, -17.8], [-13.6, -12.2], [-9.6, -12.4], [-7.4, -8.2], [-3.4, -5.0]], 3.0, wood, { bevel: 0.45 }));
  g.add(slab([[-23.2, -2.0], [-24.6, -2.4], [-28.9, -16.0], [-27.4, -16.6]], 3.4, BLACK(), { bevel: 0.2 }));
  g.userData = { muzzle: [46.8, 2.6, 0], grip: { x: -8.4, y: -6.4, tilt: 0.3, w: 3.0, d: 4.2 }, support: { x: 4.4, y: -2.6, r: 2.6 }, mods: { size: 1, scope: [0, 4.8] } };
  return g;
}

/**
 * 산탄총(주무기): 우밋이 준 사진대로. 굵은 총열과 그 밑의 탄창관, 관을 감싼 둥근 앞손잡이, 총구 뒤 고리와 가늠쇠, 각진 검은 몸통,
 * 왼쪽 약실 셋에 꽂힌 빨간 산탄(둘은 놋쇠가 위, 하나는 아래), 네모난 손잡이, 아래로 꺾인 어두운 초록빛 개머리판, 은색 핀.
 * barrel: 장전할 때 앞으로 밀리는 총신, shells: 왼쪽 약실의 산탄 셋, hatch: 오른쪽 약실 덮개, round: 손으로 넣는 산탄
 */
function combatShotgunShape() {
  const g = new THREE.Group();
  const black = role(mat('#1E2023', { metal: 0.35, rough: 0.5 }), 'metal'), coal = role(mat('#26292B', { metal: 0.3, rough: 0.55 }), 'metal'), green = role(mat('#2B3230', { metal: 0.08, rough: 0.6 }), 'furniture'), gray = role(mat('#3A3E42', { metal: 0.5, rough: 0.45 }), 'metal');
  // 앞으로 밀리는 총신: 총열, 총구 고리와 가늠쇠, 앞손잡이
  const barrel = sub(g);
  barrel.add(tube(1.75, 1.75, 5, 42, coal, { y: 1.4, seg: 20 }), tube(2.15, 2.15, 37.4, 46, black, { y: 1.4, seg: 20 }), tube(1.25, 1.25, 45.9, 46.1, BLACK(), { y: 1.4, seg: 18 }));
  barrel.add(tube(2.5, 2.5, 33.6, 37.8, black, { y: 1.4, seg: 20 }), slab([[33.8, 3.4], [37.4, 3.4], [36.2, 6.6], [34.6, 5.0]], 1.0, black, { bevel: 0.12 }), box(3.4, 2.2, 2.2, black, 35.6, -1.0));
  barrel.add(tube(2.75, 2.75, 17, 35, black, { y: -3.2, seg: 10 }), tube(2.85, 2.6, 34.6, 36.4, coal, { y: -3.2, seg: 10 }));
  // 탄창관
  g.add(tube(1.55, 1.55, 5, 38, gray, { y: -3.2, seg: 18 }), tube(1.9, 1.9, 38, 40.6, gray, { y: -3.2, seg: 8 }));
  // 몸통
  g.add(slab([[-15, -5.0], [6.6, -6.0], [7.4, -4.6], [7.4, 3.6], [6.0, 4.4], [-9, 4.4], [-15, 1.2]], 5.0, black, { bevel: 0.4 }), slab([[3.4, -6.4], [8.6, -6.4], [8.6, 4.8], [3.4, 4.8]], 5.6, coal, { bevel: 0.5 }));
  for (const [x, y] of [[-10.4, 1.6], [-11.0, -3.2]]) for (const z of [-2.65, 2.65]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.4, 14), STAINLESS()); q.rotation.x = Math.PI / 2; q.position.set(x, y, z); g.add(q); }
  // 왼쪽 약실 셋: 세워 꽂은 산탄(빨간 몸통에 놋쇠 밑동)
  const red = mat('#D8321E', { rough: 0.42 }), brass = mat('#F5B53A', { metal: 0.15, rough: 0.4 });
  const shell = (up) => {
    const c = new THREE.Group(), cyl = (r1, h, y, m) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r1, h, 16), m); q.position.y = y * up; return q; };
    c.add(cyl(1.35, 5.4, -1.1, red), cyl(1.42, 2.6, 2.7, brass), cyl(1.65, 0.6, 4.1, brass), cyl(0.5, 0.2, 4.45, STEEL()));
    return c;
  };
  const shells = [1, 1, -1].map((up, i) => { const c = shell(up); c.position.set(1.4 - i * 3.3, -0.4 - (i === 2 ? 0.9 : 0), -3.5); g.add(c); return c; });
  g.add(box(10.6, 1.0, 1.2, coal, -1.9, -4.6, -3.0));
  // 오른쪽 약실: 뚫린 칸과 여닫는 덮개
  g.add(box(8.4, 3.6, 0.4, BLACK(), -1.4, 0.4, 2.5));
  const hatch = new THREE.Group(); hatch.position.set(-1.4, 2.3, 2.75); hatch.add(box(8.6, 3.8, 0.45, gray, 0, -1.9, 0), box(1.6, 0.6, 0.7, STEEL(), 2.4, -3.0, 0.35)); g.add(hatch);
  const round = shell(1); round.visible = false; g.add(round);
  // 네모 손잡이와 방아쇠, 개머리판
  g.add(slab([[-8.6, -5.2], [-0.6, -5.4], [-1.4, -16.4], [-3.2, -17.2], [-9.6, -16.6]], 3.8, coal, { bevel: 0.5 }), box(2.0, 1.2, 4.0, black, -1.2, -15.6));
  g.add(box(0.35, 1.8, 0.45, BLACK(), -10.8, -6.2), box(5.0, 0.45, 1.3, STEEL(), -11.4, -7.6));
  g.add(slab([[-13.6, 1.4], [-16.4, 1.0], [-19, 2.6], [-36, -3.2], [-34, -14.6], [-27, -13.0], [-19, -6.6], [-13.6, -4.8]], 4.0, green, { bevel: 0.6 }), slab([[-35.6, -2.4], [-38.4, -3.4], [-36.4, -15.4], [-33.6, -14.8]], 4.6, black, { bevel: 0.45 }));
  g.userData = { muzzle: [46.2, 1.4, 0], grip: { x: -5.2, y: -10.6, tilt: 0.04, w: 3.8, d: 6.4 }, support: { x: 25, y: -3.6, r: 2.9 }, barrel, shells, hatch, round, mods: { scope: [-3, 4.6] } };
  return g;
}

/** 경기관총: 굵은 총열·구멍 뚫린 총열 덮개·운반 손잡이·아래 탄통·접은 양각대 */
function lmgShape() {
  const g = new THREE.Group();
  g.add(slab([[-16, -2.2], [10, -2.2], [10, 3.0], [-16, 3.0]], 4.2, STEEL(), { bevel: 0.35 }));
  g.add(rail(-15, 9, 3.3, BLUED()));
  g.add(slab([[-8, 3.4], [4, 3.4], [3, 7.0], [-7, 7.0]], 1.4, BLUED(), { bevel: 0.2, holes: [[[-6, 4.2], [2, 4.2], [1.4, 6.2], [-5.4, 6.2]]] }));
  const shroud = tube(2.4, 2.4, 10, 30, BLUED(), { seg: 10 });
  g.add(shroud);
  for (let x = 12; x < 29; x += 2.4) g.add(box(1.2, 0.8, 4.9, BLACK(), x, 1.0));
  g.add(tube(1.0, 0.95, 30, 44, STEEL(), { seg: 14 }));
  g.add(tube(1.3, 1.3, 42, 46, BLUED(), { seg: 12 }));
  // 탄통(아래) · 탄띠
  const mag = magazine(g, [
    box(9, 8, 5.2, OLIVE(), -2, -7.2),
    box(9.4, 0.8, 5.6, BLUED(), -2, -11.4),
  ], [0, -1], [-2, -11.8]);
  for (let i = 0; i < 4; i++) g.add(box(0.9, 1.4, 0.8, BRASS(), -5 + i * 1.3, -2.6, 2.3));
  // 접은 양각대
  for (const z of [1.2, -1.2]) g.add(box(16, 0.6, 0.6, BLACK(), 22, -2.8, z));
  g.add(box(6.0, 0.45, 1.3, STEEL(), -10, -5.6));
  const trig = box(0.35, 1.7, 0.45, BLACK(), -9, -4.4);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[-14, -2.2], [-10.4, -2.2], [-12.6, -13], [-16.6, -12.6]], 3.2, POLY(), { bevel: 0.45 }));
  g.add(slab([[-16, 3.0], [-16, -2.2], [-38, -6.8], [-39, -6.0], [-39, 2.4]], 3.8, POLY(), { bevel: 0.4 }));
  g.userData = { muzzle: [46.2, 0, 0], grip: { x: -13.4, y: -7.6, tilt: 0.2, w: 3.2, d: 4.2 }, support: { x: 18, y: -1.2, r: 2.6 }, mag };
  return g;
}

/** 지정사수소총: 국방색 몸통·긴 총열·큰 조준경·10발 직선 탄창·조절식 개머리판 */
function dmrShape() {
  const g = new THREE.Group();
  g.add(slab([[-14, -1.8], [8, -1.8], [8, 2.2], [-14, 2.2]], 3.2, OLIVE(), { bevel: 0.3 }));
  g.add(rail(-13, 7, 2.4, BLUED()));
  g.add(tube(2.1, 2.1, 8, 26, OLIVE(), { seg: 8 }));
  g.add(tube(0.75, 0.7, 26, 46, STEEL(), { seg: 14 }));
  g.add(tube(1.1, 1.1, 44, 48, BLUED(), { seg: 12 }));
  // 조준경
  g.add(tube(1.6, 1.6, -9, 7, BLACK(), { y: 6.0, seg: 18 }));
  g.add(tube(1.6, 2.3, 7, 11, BLACK(), { y: 6.0, seg: 18 }));
  g.add(tube(2.0, 1.6, -12, -9, BLACK(), { y: 6.0, seg: 18 }));
  for (const x of [-5, 4]) g.add(box(1.4, 2.6, 1.6, BLUED(), x, 3.8));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), mat('#1C2A3A', { metal: 0.9, rough: 0.05 }));
  lens.rotation.y = Math.PI / 2; lens.position.set(11.05, 6.0, 0);
  g.add(lens);
  const mag = magazine(g, [slab([[-4.2, -1.8], [1.8, -1.8], [2.4, -11], [-3.6, -11]], 2.4, MAGMAT(), { bevel: 0.25 })], [0.05, -1], [-0.6, -11.4]);
  g.add(box(6.0, 0.45, 1.3, STEEL(), -8, -5.3));
  const trig = box(0.35, 1.7, 0.45, BLACK(), -6.6, -4.0);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[-12, -1.8], [-8.6, -1.8], [-10.8, -12.6], [-14.6, -12.2]], 3.0, POLY(), { bevel: 0.45 }));
  g.add(slab([[-14, 2.2], [-14, -1.8], [-36, -6.4], [-37, -5.6], [-37, 3.4], [-30, 3.4], [-26, 2.4]], 3.6, OLIVE(), { bevel: 0.4 }));
  g.userData = { muzzle: [48.2, 0, 0], grip: { x: -11.4, y: -7.4, tilt: 0.2, w: 3.0, d: 3.8 }, support: { x: 16, y: -1.4, r: 2.3 }, mag };
  return g;
}

/** 리볼버: 긴 총열·여섯 발 실린더(장전할 때 돈다)·공이치기·나무 손잡이 */
function revolverShape() {
  const g = new THREE.Group();
  g.add(slab([[-6, -0.8], [2, -0.8], [2, 2.2], [-6, 2.2]], 2.4, STAINLESS(), { bevel: 0.2 }));
  g.add(tube(0.75, 0.75, 2, 14, STAINLESS(), { y: 1.2, seg: 14 }));
  g.add(box(12, 0.9, 1.0, STAINLESS(), 8, 2.1)); // 총열 위 리브
  g.add(box(0.5, 0.8, 0.4, BLACK(), 13.5, 2.8)); // 가늠쇠
  const cyl = new THREE.Group();
  cyl.position.set(-2, 0.7, 0);
  cyl.add(tube(1.9, 1.9, -2.4, 2.4, STEEL(), { seg: 6 }));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; cyl.add(tube(0.45, 0.45, 2.3, 2.5, BRASS(), { y: Math.cos(a) * 1.15, z: Math.sin(a) * 1.15, seg: 8 })); }
  g.add(cyl);
  g.add(box(1.0, 1.6, 0.8, BLACK(), -6.4, 2.6)); // 공이치기
  const frame = [[-6.6, -0.8], [0.6, -0.8], [0.4, -2.4], [-1.6, -3.4], [-2.8, -2.2], [-4.4, -3.0], [-6.2, -11.6], [-10.4, -11.2], [-9.6, -2.4]];
  g.add(slab(frame, 2.6, WOOD(), { bevel: 0.35 }));
  const trigger = box(0.35, 1.5, 0.45, BLACK(), -1.4, -2.4);
  trigger.rotation.z = 0.25;
  g.add(trigger);
  g.userData = { muzzle: [14.2, 1.2, 0], grip: { x: -7.6, y: -6.6, tilt: 0.3, w: 2.8, d: 5.0 }, pivot: [-1.4, -2.6], cylinder: cyl,
    mods: { size: 0.55, bore: 0.6, scope: [-1, 2.4] } };
  return g;
}

/** 기관권총: 권총에 긴 탄창·총구 보정기·앞 손잡이 레일 */
function machinePistolShape() {
  const g = pistolModel();
  g.add(tube(0.9, 0.9, 8.6, 12, BLUED(), { seg: 12 }));
  for (let i = 0; i < 3; i++) g.add(box(0.5, 0.3, 2.0, BLACK(), 9.6 + i * 0.9, 0.9));
  g.add(slab([[-4.0, -13.2], [-8.8, -13.2], [-9.2, -22], [-4.4, -22]], 2.2, MAGMAT(), { bevel: 0.1 })); // 긴 탄창
  g.add(box(4.0, 1.2, 2.4, mat('#B3261E', { rough: 0.5 }), 4.0, -1.6)); // 연사 표시
  g.userData.muzzle = [12.1, 0, 0];
  return g;
}

/** 우지(보조무기): 네모난 검은 몸통·위 홈 네 줄·앞뒤 가늠쇠 귀·짧고 둥근 총열, 손잡이 아래로 길게 나온 푸른 회색 탄창 */
function uziShape() {
  const g = new THREE.Group();
  const body = role(mat('#23252B', { metal: 0.3, rough: 0.6 }), 'metal');
  const dark = role(mat('#17181C', { metal: 0.3, rough: 0.65 }), 'furniture');
  const pin = mat('#5C6076', { metal: 0.6, rough: 0.4 });
  g.add(slab([[-13, -2.2], [10.5, -2.2], [10.5, 1.0], [9.4, 2.4], [-13, 2.4]], 4.0, body, { bevel: 0.25 }));
  for (const z of [-1.2, -0.4, 0.4, 1.2]) g.add(tube(0.42, 0.42, -9.5, 6.5, dark, { y: 2.6, z, seg: 8 })); // 위쪽 세로 홈
  g.add(box(2.0, 1.0, 1.2, STEEL(), -1.0, 3.2)); // 장전 손잡이
  // 앞뒤 가늠쇠 보호 귀
  for (const z of [-1.45, 1.45]) {
    g.add(slab([[7.0, 1.8], [9.8, 1.8], [9.4, 5.0], [8.0, 5.4], [7.2, 4.4]], 0.6, body, { bevel: 0.12, z }));
    g.add(slab([[-12.6, 1.8], [-9.6, 1.8], [-10.2, 4.3], [-11.2, 4.7], [-12.4, 4.0]], 0.6, body, { bevel: 0.12, z }));
  }
  g.add(box(0.4, 1.8, 0.4, BLACK(), 8.6, 3.3), box(0.4, 1.2, 1.0, BLACK(), -11.2, 3.0));
  g.add(tube(1.55, 1.35, 10.4, 12.6, body, { seg: 14 })); // 총열 고정 너트
  g.add(tube(0.95, 0.95, 12.6, 18, STEEL(), { seg: 14 }));
  g.add(tube(0.55, 0.55, 17.9, 18.1, BLACK(), { seg: 12 }));
  for (const side of [1, -1]) for (const [x, y] of [[8.4, -1.0], [2.6, -1.0], [-9.2, -1.0], [-11.4, 0.9], [-11.4, -1.6]]) {
    const q = tube(0.45, 0.45, -0.12, 0.12, pin, { seg: 10 });
    q.rotation.set(Math.PI / 2, 0, 0); q.position.set(x, y, side * 2.02);
    g.add(q);
  }
  g.add(slab([[1.6, -2.2], [-5.2, -2.2], [-6.6, -12.4], [-0.6, -12.4]], 3.4, dark, { bevel: 0.35 })); // 손잡이(탄창집)
  g.add(box(5.4, 0.4, 1.2, body, 3.8, -5.2), box(0.5, 3.0, 1.2, body, 6.3, -3.7));
  const trig = box(0.35, 1.6, 0.45, STEEL(), 3.0, -3.6);
  trig.rotation.z = 0.25;
  g.add(trig);
  const steelBlue = role(mat('#4A5162', { metal: 0.35, rough: 0.5 }), 'metal'), pale = role(mat('#5D667A', { metal: 0.35, rough: 0.45 }), 'metal');
  const mag = magazine(g, [
    slab([[-0.9, -4.0], [-5.2, -4.0], [-7.6, -20], [-3.2, -20.4]], 2.2, steelBlue, { bevel: 0.15 }),
    slab([[-2.4, -20.2], [-7.9, -19.6], [-8.2, -21.6], [-2.6, -22.4]], 2.9, pale, { bevel: 0.2 }),
  ], [-0.15, -1], [-5.4, -21.8]);
  g.userData = { muzzle: [18.3, 0, 0], grip: { x: -2.9, y: -7.4, tilt: 0.14, w: 2.8, d: 5.4 }, mag, pivot: [2.4, -3.4] };
  return g;
}

/** 스프레이(보조무기): 굵고 긴 검은 총열·각진 청회색 윗몸통·검은 손잡이, 앞 아래로 비스듬한 판 손잡이, 뒤 아래 접이식 고리 */
function sprayShape() {
  const g = new THREE.Group();
  const blue = role(mat('#4B5063', { metal: 0.25, rough: 0.5 }), 'metal'), blue2 = role(mat('#5C6277', { metal: 0.25, rough: 0.5 }), 'metal');
  const black = role(mat('#17181C', { metal: 0.15, rough: 0.6 }), 'furniture');
  g.add(slab([[-11, -1.4], [6.5, -1.4], [9.5, 0.2], [9.5, 1.9], [7.6, 2.6], [-10.2, 2.6], [-11.6, 1.2]], 3.6, blue, { bevel: 0.45 }));
  g.add(slab([[2, 2.2], [8.8, 2.2], [8.0, 3.8], [6.4, 4.5], [5.4, 3.4], [2.6, 3.0]], 1.5, blue2, { bevel: 0.25 })); // 가늠쇠 콧등
  g.add(tube(1.25, 1.25, -3.5, 19, BLACK(), { y: 1.0, seg: 18 })); // 굵은 총열
  g.add(tube(1.5, 1.5, 17.4, 19.4, black, { y: 1.0, seg: 18 }));
  g.add(tube(0.75, 0.75, 19.35, 19.5, mat('#050506', { rough: 1 }), { y: 1.0, seg: 14 }));
  g.add(box(5.2, 1.3, 3.7, BLACK(), -1.2, 1.5)); // 옆으로 보이는 노리쇠 창
  for (let i = 0; i < 7; i++) for (const side of [1, -1]) g.add(box(0.28, 1.8, 0.14, BLACK(), -9.9 + i * 0.62, 1.1, side * 1.84)); // 뒤 홈
  for (const z of [-0.9, 0.9]) g.add(box(1.3, 0.9, 0.6, BLACK(), -9.4, 3.0, z)); // 가늠자
  g.add(slab([[-10.6, -1.2], [6.4, -1.2], [5.2, -3.6], [4.2, -6.0], [0.2, -6.2], [-1.8, -4.4], [-3.2, -5.4], [-4.6, -13.4], [-10.6, -13.0], [-10.2, -4.2]], 3.0, black,
    { bevel: 0.35, holes: [[[2.8, -2.6], [2.6, -5.0], [0.6, -5.2], [-0.8, -3.6], [-0.9, -2.6]]] }));
  const trig = box(0.35, 1.6, 0.45, STEEL(), 0.7, -3.6);
  trig.rotation.z = 0.25;
  g.add(trig);
  g.add(slab([[3.2, -4.2], [7.2, -3.6], [13.6, -11.0], [11.0, -13.6], [8.6, -13.0]], 1.5, blue2, { bevel: 0.25 })); // 앞 판 손잡이
  for (const side of [1, -1]) for (const [x, y] of [[4.8, -4.4], [-9.0, -9.8]]) {
    const q = tube(0.55, 0.55, -0.15, 0.15, STAINLESS(), { seg: 10 });
    q.rotation.set(Math.PI / 2, 0, 0); q.position.set(x, y, side * 1.55);
    g.add(q);
  }
  // 접이식 어깨 고리
  g.add(slab([[-8.6, -9.0], [-18.4, -7.0], [-18.4, -8.2], [-8.6, -10.8]], 0.8, blue2, { bevel: 0.15 }));
  g.add(slab([[-18.2, -5.4], [-19.6, -5.0], [-20.2, -11.0], [-18.8, -11.4]], 1.3, black, { bevel: 0.2 }));
  const mag = magazine(g, [
    slab([[-5.0, -4.6], [-9.2, -4.6], [-10.0, -13.0], [-5.6, -13.4]], 2.2, MAGMAT(), { bevel: 0.1 }),
    slab([[-4.0, -13.2], [-10.8, -12.8], [-10.8, -14.4], [-9.4, -15.6], [-5.0, -15.8]], 3.2, black, { bevel: 0.25 }),
  ], [-0.12, -1], [-7.4, -15.4]);
  g.userData = { muzzle: [19.6, 1.0, 0], grip: { x: -7.2, y: -7.8, tilt: 0.12, w: 2.8, d: 5.4 }, mag, pivot: [0.6, -3.4] };
  return g;
}

/** 만년서리(전설 주무기): 얼음빛 흰 판·남색 굵은 총열·얼음 결정이 든 유리통 앞 손잡이·위 운반 관·뒤 냉각 통·뼈대 개머리판 */
function frostburstShape() {
  const g = new THREE.Group();
  const ice = role(mat('#C9DDF2', { metal: 0.1, rough: 0.35 }), 'furniture'), ice2 = role(mat('#A9C2E0', { metal: 0.1, rough: 0.4 }), 'furniture');
  const navy = role(mat('#33415F', { metal: 0.35, rough: 0.42 }), 'metal'), navy2 = role(mat('#25304A', { metal: 0.3, rough: 0.5 }), 'metal');
  // 총열: 굵은 소음기 모양 통 두 마디
  g.add(tube(2.5, 2.8, 17, 22, navy, { seg: 8 }));
  g.add(lathe([[22, 2.6], [22.6, 3.5], [32.5, 3.6], [35, 3.0], [35, 1.9], [30, 1.7]], navy, 12));
  g.add(tube(1.8, 1.8, 30.4, 30.6, mat('#0A0F1A', { rough: 1 }), { seg: 14 }));
  // 앞 흰 덮개(각진 고리)와 그 사이로 보이는 남색 속관
  g.add(slab([[13.5, -3.4], [18.4, -2.6], [18.4, 3.0], [16.6, 5.0], [13.5, 4.4]], 6.2, ice, { bevel: 0.6 }));
  g.add(tube(2.4, 2.4, -2, 16, navy2, { y: 1.6, seg: 10 }));
  g.add(slab([[-2, -4.2], [14, -3.2], [14, 0.8], [-2, 0.8]], 5.4, ice, { bevel: 0.5 }));
  for (const side of [1, -1]) g.add(tube(0.75, 0.75, 3.4, 12.6, navy, { y: -0.6, z: side * 2.75, seg: 10 })); // 옆 홈
  // 가운데 몸통: 앞이 솟은 흰 판
  g.add(slab([[-13, -4.6], [2.6, -4.6], [4.0, -2.4], [4.0, 4.6], [2.4, 5.4], [-13, 3.4]], 6.0, ice, { bevel: 0.6 }));
  g.add(slab([[-13.4, -4.4], [-8.6, -4.4], [-7.8, 2.0], [-13.4, 2.0]], 6.4, navy, { bevel: 0.3 }));
  for (let i = 0; i < 3; i++) for (const side of [1, -1]) g.add(box(3.8, 0.7, 0.2, navy2, -10.8, -2.8 + i * 1.6, side * 3.3)); // 방열 홈
  for (const side of [1, -1]) g.add(tube(1.0, 1.0, -7.5, 0.6, navy, { y: 1.6, z: side * 3.1, seg: 10 }));
  // 위 운반 관(ㄷ자)과 뒤 둥근 냉각 통
  for (const x of [-4.2, -10.6]) { const q = tube(0.9, 0.9, -1.7, 1.7, navy, { seg: 10 }); q.rotation.z = 0; q.position.set(x, 5.8, 0); g.add(q); }
  g.add(tube(1.0, 1.0, -11.4, -3.4, navy, { y: 7.5, seg: 10 }));
  g.add(lathe([[-16.6, 0.2], [-16.2, 2.0], [-14.4, 3.4], [-11.6, 3.4], [-9.8, 2.2], [-9.4, 0.4]], navy, 14).translateY(3.4));
  // 뒤 흰 어깨와 뼈대 개머리판
  g.add(slab([[-21, -3.4], [-13, -4.2], [-13, 2.4], [-18, 2.6], [-21, 0.8]], 4.6, ice2, { bevel: 0.5 }));
  for (const side of [1, -1]) { const q = tube(1.0, 1.0, -0.2, 0.2, navy2, { seg: 12 }); q.rotation.set(Math.PI / 2, 0, 0); q.position.set(-17.4, -1.4, side * 2.3); g.add(q); }
  g.add(tube(1.0, 1.0, -30, -20, ice, { y: 1.0, seg: 10 }));
  g.add(slab([[-21.4, -1.8], [-29, 2.4], [-34, 2.4], [-35.4, -10.6], [-31.4, -11.4]], 2.4, navy, { bevel: 0.35, holes: [[[-24.6, -2.0], [-29.4, 0.8], [-32.2, 0.8], [-33.0, -8.6], [-31.6, -8.8]]] }));
  // 앞 손잡이: 남색 마개 사이의 유리통, 안에 얼음 결정
  const can = new THREE.Group();
  can.position.set(9.0, -4.2, 0);
  can.rotation.z = -0.18;
  const ring = (r, y0, y1, m, seg = 10) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, seg), m); q.position.y = (y0 + y1) / 2; can.add(q); return q; };
  ring(2.5, -0.6, 1.4, navy2); ring(3.1, -3.0, -0.6, navy); ring(3.3, -15.6, -12.6, navy); ring(2.0, -12.6, -3.0, mat('#7FC4F2', { metal: 0.1, rough: 0.15, emissive: '#2E7FC0', intensity: 0.45 }), 14);
  for (const a of [0.6, 2.7, 4.7]) can.add(box(0.7, 9.8, 1.6, navy2, Math.cos(a) * 1.9, -7.8, Math.sin(a) * 1.9));
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), mat('#E6F8FF', { metal: 0, rough: 0.1, emissive: '#7FD8FF', intensity: 0.9 }));
    c.scale.set(0.5, 1.4, 0.5); c.position.set(Math.cos(i * 2.2) * 1.75, -5 - i * 1.6, Math.sin(i * 2.2) * 1.75); c.rotation.set(i, i * 1.3, i * 0.7);
    can.add(c);
  }
  g.add(can);
  g.add(slab([[-8.0, -4.2], [-4.4, -4.2], [-6.2, -13.2], [-10.0, -12.6]], 3.0, navy2, { bevel: 0.4 })); // 손잡이
  g.add(box(5.2, 0.4, 1.2, navy2, -1.8, -7.0), box(0.35, 1.6, 0.45, BLACK(), -3.0, -5.6));
  const mag = magazine(g, [
    slab([[-19.4, -3.4], [-14.0, -3.8], [-13.4, -10], [-12.0, -15.6], [-19.0, -17.4], [-20.4, -14.6], [-19.0, -10]], 3.4, navy2, { bevel: 0.35 }),
    slab([[-19.8, -14.8], [-12.2, -13.4], [-11.8, -15.8], [-19.2, -17.8]], 3.8, navy, { bevel: 0.3 }),
  ], [0.02, -1], [-16, -17]);
  g.userData = { muzzle: [35.4, 0, 0], grip: { x: -7.4, y: -8.6, tilt: 0.18, w: 3.0, d: 4.0 }, support: { x: 7.0, y: -9.0, r: 2.6 }, mag,
    mods: { size: 1, bore: 1.7, scope: [-4, 5.4] } };
  return g;
}

/** 그래플러(보조무기): 노란 줄감개가 달린 갈고리 발사기. 쏘면 갈고리가 날아가 줄이 당겨진다 */
function grapplerShape() {
  const g = new THREE.Group();
  const orange = role(mat('#E08A1E', { metal: 0.2, rough: 0.5 }), 'furniture');
  g.add(slab([[-9, -2.0], [8, -2.0], [9.4, -0.6], [9.4, 1.6], [7, 2.6], [-8, 2.6], [-9.6, 1.0]], 3.6, orange, { bevel: 0.4 }));
  g.add(box(9, 0.7, 3.8, BLUED(), -0.5, 0.4));
  g.add(tube(1.7, 1.7, 8.6, 15, STEEL(), { y: 0.4, seg: 14 }));
  g.add(tube(2.1, 2.1, 13.4, 15.2, BLUED(), { y: 0.4, seg: 14 }));
  // 줄감개
  const reel = new THREE.Group();
  reel.position.set(-3.5, 5.0, 0);
  for (const [r, w, m] of [[3.4, 0.5, STEEL()], [2.6, 2.6, mat('#D9D2BE', { rough: 0.9 })]]) for (const z of w === 0.5 ? [-1.5, 1.5] : [0]) {
    const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), m);
    q.rotation.x = Math.PI / 2; q.position.z = z;
    reel.add(q);
  }
  reel.add(box(5.6, 0.5, 0.2, BLUED(), 0, 0, 1.85), box(0.5, 5.6, 0.2, BLUED(), 0, 0, 1.85));
  g.add(reel);
  g.add(slab([[-7.8, -2.0], [-3.0, -2.0], [-4.8, -12.6], [-9.8, -12.0]], 3.0, POLY(), { bevel: 0.4 }));
  g.add(box(5.6, 0.4, 1.1, STEEL(), 0, -5.2), box(0.4, 3.0, 1.1, STEEL(), 2.6, -3.7), box(0.35, 1.6, 0.45, BLACK(), -0.8, -3.4));
  // 갈고리(쏘면 날아간다)
  const hook = new THREE.Group();
  hook.position.set(0, 0.4, 0);
  hook.add(tube(0.7, 0.7, 14, 19, STAINLESS(), { seg: 10 }), lathe([[19, 1.1], [21, 0.9], [24, 0.05]], STAINLESS(), 10));
  for (let k = 0; k < 3; k++) {
    const arm = new THREE.Group();
    arm.rotation.x = (k / 3) * Math.PI * 2;
    arm.add(slab([[18.6, 0.6], [20.4, 0.6], [19.0, 3.4], [15.4, 4.8], [14.8, 4.2], [17.4, 2.8]], 0.6, STAINLESS(), { bevel: 0.1 }));
    hook.add(arm);
  }
  g.add(hook);
  g.userData = { muzzle: [15.4, 0.4, 0], grip: { x: -6.4, y: -7.0, tilt: 0.18, w: 2.8, d: 5.0 }, pivot: [-0.6, -3.4], hook, reel, noFlash: true };
  return g;
}

/** 리볼버를 장전할 때 손끝에 들린 총알 한 발(하나씩 실린더에 넣는다) */
function revolverWithRound() {
  const g = revolverModel();
  const round = new THREE.Group();
  round.add(tube(0.5, 0.5, -1.4, 1.0, BRASS(), { seg: 10 }), lathe([[1.0, 0.48], [1.7, 0.4], [2.2, 0.05]], COPPER(), 10));
  round.visible = false;
  g.add(round);
  g.userData.round = round;
  return g;
}

/** 총마다 Blender로 다듬은 도형을 끼운 모델(refine.js) */
const pistolModel = refined('pistol', pistolShape);
const rifleModel = refined('rifle', rifleShape);
const smgModel = refined('smg', smgShape);
const sniperModel = refined('sniper', sniperShape);
const shotgunModel = refined('shotgun', shotgunShape);
const rpgModel = refined('rpg', rpgShape);
const crossbowModel = refined('crossbow', crossbowShape);
const daggerModel = refined('dagger', daggerShape);
const instakillModel = refined('instakill', instakillShape);
const laserModel = refined('laser', laserShape);
const energyRifleModel = refined('energyRifle', energyRifleShape);
const energyPistolModel = refined('energyPistol', energyPistolShape);
const grenadeLauncherModel = refined('grenadeLauncher', grenadeLauncherShape);
const stunLauncherModel = refined('stunLauncher', stunLauncherShape);
const flamethrowerModel = refined('flamethrower', flamethrowerShape);
const katanaModel = refined('katana', katanaShape);
const riotShieldModel = refined('riotShield', riotShieldShape);
const firebombModel = refined('firebomb', firebombShape);
const medkitModel = refined('medkit', medkitShape);
const bandageArmModel = refined('bandageArm', bandageArmShape);
const warpstoneModel = refined('warpstone', warpstoneShape);
const flareGunModel = refined('flareGun', flareGunShape);
const ak47Model = refined('ak47', ak47Shape);
const burstRifleModel = refined('burstRifle', burstRifleShape);
const gatlingModel = refined('gatling', gatlingShape);
const throwKnifeModel = refined('throwKnife', throwKnifeShape);
const wildcatModel = refined('wildcat', wildcatShape);
const spearModel = refined('spear', spearShape);
const smokeBombModel = refined('smokeBomb', smokeBombShape);
const turretKitModel = refined('turretKit', turretKitShape);
const bayonetModel = refined('bayonet', bayonetShape);
const combatShotgunModel = refined('combatShotgun', combatShotgunShape);
const lmgModel = refined('lmg', lmgShape);
const dmrModel = refined('dmr', dmrShape);
const revolverModel = refined('revolver', revolverShape);
const machinePistolModel = refined('machinePistol', machinePistolShape);
const baekyaModel = refined('baekya', baekyaShape);
const seomgwangModel = refined('seomgwang', seomgwangShape);

/** 따로 움직이는 부품(탄창·탄두·화살·총열 묶음 등)만 남기고 총 하나를 재질별로 합쳐 그리기 호출을 줄인다 */
function fuseGun(model) {
  const u = model.userData;
  const moving = [u.mag?.obj, u.warhead, u.arrow, u.barrels, u.cylinder, u.crystal, u.dart, u.slide, u.hook, u.reel, u.round, u.barrel, u.hatch, ...(u.shells ?? []), ...(u.bandage ? [...u.bandage.wraps, u.bandage.roll] : [])].filter(Boolean);
  fuse(model, { keep: moving });
  for (const m of moving) if (m.isGroup) { const shown = m.visible; m.visible = true; fuse(m); m.visible = shown; }
  return model;
}

/** 모든 총의 손 모양을 한 번씩 만든다(tools/blender/shapes.mjs가 손 도형을 모을 때) */
export function handShapes() {
  for (const make of Object.values(HELD)) {
    const { grip, support } = make().userData;
    if (grip?.w) gripHand(grip.w, grip.d);
    if (support?.r) supportHand(support.r);
  }
}

/** 도시에서 손에 든 물건(weapon이 'item:이름'). 물건을 손바닥 위로 쥔다 */
function itemInHand(id) {
  const model = new THREE.Group(), mesh = new THREE.Mesh(itemGeometry(id), SOLID);
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox, k = Math.min(0.24, 7 / Math.max(b.max.y - b.min.y, b.max.x - b.min.x));
  mesh.scale.setScalar(k); mesh.position.y = 1;
  model.add(mesh);
  model.userData = { grip: { w: 3.4, d: 3.4, tilt: 0, x: 0, y: 0 } };
  return model;
}
function build(weapon, equipped = {}) {
  const root = new THREE.Group();
  const mod = (model) => applyMods(model, equipped); // 개조 파츠 장착(작업실에서 고른 것)
  /**
   * 손에 든 한 자루: item(손 포함) 안에 spin(총만, 방아쇠 둘레로 돌릴 수 있게) 안에 model.
   * 손은 item에 붙어 있어 총을 돌려도(쌍권총 장전) 손은 그 자리에 있다.
   */
  const gun = (model, hands = 'two', reverse = false) => {
    fuseGun(model);
    const g = new THREE.Group();
    const spin = new THREE.Group();
    const [px, py] = model.userData.pivot ?? [0, 0];
    spin.position.set(px, py, 0);
    model.position.set(-px, -py, 0);
    if (reverse) { model.rotation.z = Math.PI; model.position.set(px, py, 0); model.userData.grip = { ...model.userData.grip, x: 2 * px - model.userData.grip.x, y: 2 * py - model.userData.grip.y }; } // 역수
    spin.add(model);
    g.add(spin);
    g.userData = { ...model.userData, model, spin };
    const { grip, support } = model.userData;
    if (!model.userData.noHands) {
      g.add(placeHand(gripHand(grip.w, grip.d, { tilt: grip.tilt }), grip.x, grip.y, grip.tilt));
      if (hands === 'two' && support) {
        const s = supportHand(support.r);
        s.position.set(support.x, support.y ?? 0, 0);
        g.add(s);
        g.userData.helper = { obj: s, home: s.position.clone() };
      } else if (hands === 'cup') {
        // 권총 두 손 쥐기: 왼손이 오른손을 감싼다(거울 손)
        const left = placeHand(gripHand(grip.w, grip.d, { arm: [-24, -16, 14], tilt: grip.tilt }), grip.x + 0.4, grip.y - 0.8, grip.tilt);
        left.scale.z = -1;
        left.position.z = -0.4;
        g.add(left);
        g.userData.helper = { obj: left, home: left.position.clone() };
      }
    }
    return g;
  };
  /** 뷰모델 자리: 카메라 기준(cm, 앞이 -Z). pose: { x, y, z, yaw, pitch, roll } */
  const set = (obj, pose) => { obj.userData.pose = pose; root.add(obj); return obj; };
  const items = [];
  switch (weapon) {
    case 'pistol':
      items.push(set(gun(mod(pistolModel()), 'cup'), { x: 6.5, y: -6.6, z: -31, yaw: 0.16, pitch: 0.03, k: 1.25 }));
      break;
    case 'dual':
    case 'dualrpg': {
      const r = set(gun(mod(pistolModel({ twoTone: true })), 'one'), { x: 12, y: -7.2, z: -31, yaw: 0.18, pitch: 0.03, roll: -0.15, k: 1.25 });
      const l = set(gun(mod(pistolModel({ twoTone: true })), 'one'), { x: -12, y: -7.2, z: -31, yaw: -0.18, pitch: 0.03, roll: 0.15, mirror: true, k: 1.25 });
      items.push(r, l);
      break;
    }
    case 'crossbow':
      items.push(set(gun(mod(crossbowModel())), { x: 12.5, y: -12, z: -32, yaw: 0.16, pitch: 0.04, roll: -0.05, k: 1.55 }));
      break;
    case 'rifle':
      items.push(set(gun(mod(rifleModel())), { x: 12.5, y: -11, z: -30, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'smg':
      items.push(set(gun(mod(smgModel())), { x: 12, y: -10.5, z: -30, yaw: 0.2, pitch: 0.03, roll: -0.08, k: 1.5 }));
      break;
    case 'sniper':
    case 'jsniper':
      items.push(set(gun(mod(sniperModel())), { x: 12.5, y: -11.5, z: -32, yaw: 0.17, pitch: 0.02, roll: -0.06, k: 1.6 }));
      break;
    case 'shotgun':
      items.push(set(gun(mod(shotgunModel())), { x: 12.5, y: -11, z: -32, yaw: 0.18, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'rpg':
      items.push(set(gun(mod(rpgModel())), { x: 13, y: -7.5, z: -30, yaw: 0.1, pitch: 0.02, k: 1.6 }));
      break;
    case 'dagger':
      items.push(set(gun(daggerModel(), 'one'), { x: 11, y: -11, z: -24, yaw: 0.25, pitch: 0.35, roll: -0.5 }));
      break;
    case 'instakill':
      items.push(set(gun(instakillModel()), { x: 12.5, y: -11, z: -30, yaw: 0.18, pitch: 0.03, roll: -0.06, k: 1.5 }));
      break;
    case 'laser':
      items.push(set(gun(laserModel()), { x: 0, y: -13, z: -26, yaw: 0, pitch: 0.04, k: 1.6 }));
      break;
    case 'energyrifle':
      items.push(set(gun(mod(energyRifleModel())), { x: 12.5, y: -10.5, z: -30, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'energydual':
      items.push(set(gun(mod(energyPistolModel()), 'one'), { x: 12, y: -7.2, z: -31, yaw: 0.18, pitch: 0.03, roll: -0.15, k: 1.25 }));
      items.push(set(gun(mod(energyPistolModel()), 'one'), { x: -12, y: -7.2, z: -31, yaw: -0.18, pitch: 0.03, roll: 0.15, mirror: true, k: 1.25 }));
      break;
    case 'flamethrower':
      items.push(set(gun(flamethrowerModel()), { x: 12.5, y: -9, z: -32, yaw: 0.17, pitch: 0.03, roll: -0.05, k: 1.6 }));
      break;
    case 'grenadelauncher':
      items.push(set(gun(grenadeLauncherModel()), { x: 12.5, y: -10.5, z: -30, yaw: 0.18, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'stunlauncher':
      items.push(set(gun(stunLauncherModel()), { x: 11.5, y: -9, z: -30, yaw: 0.18, pitch: 0.03, roll: -0.06, k: 1.5 }));
      break;
    case 'ak47':
      items.push(set(gun(ak47Model()), { x: 12.5, y: -11, z: -30, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'burstrifle':
      items.push(set(gun(burstRifleModel()), { x: 12, y: -10.5, z: -30, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'wildcat':
      items.push(set(gun(mod(wildcatModel())), { x: 12.5, y: -10, z: -32, yaw: 0.2, pitch: 0.04, roll: -0.08, k: 1.55 }));
      break;
    case 'spear':
      items.push(set(gun(spearModel()), { x: 15, y: -9, z: -26, yaw: 0.12, pitch: 0.05, roll: 0, k: 1.5 }));
      break;
    case 'smokebomb':
      items.push(set(gun(smokeBombModel(), 'one'), { x: 11, y: -10, z: -24, yaw: 0.3, pitch: 0.25, roll: -0.2 }));
      break;
    case 'turret':
      items.push(set(gun(turretKitModel(), 'one'), { x: 11, y: -15, z: -32, yaw: 0.25, pitch: 0.05, roll: 0, k: 1.35 }));
      break;
    case 'gatling':
      items.push(set(gun(gatlingModel()), { x: 12, y: -10, z: -30, yaw: 0.16, pitch: 0.03, roll: -0.05, k: 1.6 }));
      break;
    case 'rknife':
      // 단검 배틀 투척 단검: 오른손에 칼끝이 앞으로
      items.push(set(gun(throwKnifeModel(), 'one'), { x: 11, y: -10, z: -24, yaw: 0.25, pitch: 0.4, roll: -0.4 }));
      break;
    case 'rdash':
      items.push(set(gun(daggerModel(), 'one'), { x: 11, y: -11, z: -24, yaw: 0.25, pitch: 0.35, roll: -0.5 }));
      break;
    case 'throwknives':
      // 오른손은 칼끝이 앞으로, 왼손은 역수(칼끝이 새끼손가락 쪽 아래로). 번갈아 던진다
      items.push(set(gun(throwKnifeModel(), 'one'), { x: 11, y: -9.5, z: -27, yaw: 0.45, pitch: 0.55, roll: -0.7 }));
      items.push(set(gun(throwKnifeModel(), 'one', true), { x: -11, y: -7.5, z: -27, yaw: -0.5, pitch: 0.35, roll: 0.5, mirror: true }));
      break;
    case 'bayonet':
      items.push(set(gun(bayonetModel()), { x: 12.5, y: -9.5, z: -30, yaw: 0.24, pitch: 0.05, roll: 0.24, k: 1.55 }));
      break;
    case 'pumpshotgun':
      items.push(set(gun(combatShotgunModel()), { x: 12.5, y: -11, z: -32, yaw: 0.18, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'lmg':
      items.push(set(gun(lmgModel()), { x: 12.5, y: -11, z: -31, yaw: 0.18, pitch: 0.03, roll: -0.06, k: 1.6 }));
      break;
    case 'dmr':
      items.push(set(gun(dmrModel()), { x: 12.5, y: -11.5, z: -32, yaw: 0.17, pitch: 0.02, roll: -0.06, k: 1.6 }));
      break;
    case 'uzi':
      items.push(set(gun(uziShape(), 'cup'), { x: 7.5, y: -6.8, z: -32, yaw: 0.17, pitch: 0.03, roll: -0.05, k: 1.35 }));
      break;
    case 'spray':
      // 옆으로 눕혀 든다(손잡이가 오른쪽, 총 윗면이 왼쪽)
      items.push(set(gun(sprayShape(), 'one'), { x: 6.5, y: -5.4, z: -31, yaw: 0.14, pitch: 0.03, roll: -1.4, k: 1.35 }));
      break;
    case 'frostburst':
      items.push(set(gun(mod(frostburstShape())), { x: 12.5, y: -10.5, z: -31, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'grappler':
      items.push(set(gun(grapplerShape(), 'one'), { x: 8, y: -7.0, z: -31, yaw: 0.16, pitch: 0.03, roll: -0.05, k: 1.3 }));
      break;
    case 'revolver':
      items.push(set(gun(revolverWithRound(), 'cup'), { x: 6.5, y: -6.6, z: -31, yaw: 0.16, pitch: 0.03, k: 1.25 }));
      break;
    case 'machinepistol':
      items.push(set(gun(machinePistolModel(), 'cup'), { x: 6.5, y: -6.6, z: -31, yaw: 0.16, pitch: 0.03, k: 1.25 }));
      break;
    case 'baekya':
      items.push(set(gun(baekyaModel(), 'one'), { x: 12, y: -7.2, z: -31, yaw: 0.18, pitch: 0.03, roll: -0.15, k: 1.25 }));
      items.push(set(gun(baekyaModel(), 'one'), { x: -12, y: -7.2, z: -31, yaw: -0.18, pitch: 0.03, roll: 0.15, mirror: true, k: 1.25 }));
      break;
    case 'seomgwang':
      items.push(set(gun(seomgwangModel()), { x: 12.5, y: -10.5, z: -30, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
      break;
    case 'twinkatana':
      // 쌍 카타나(전설): 양손에 한 자루씩 비스듬히 들고, 번갈아 휘둘러 검기를 날린다
      items.push(set(gun(katanaModel(), 'one'), { x: 13, y: -12, z: -26, yaw: 0.5, pitch: 0.55, roll: -0.6 }));
      items.push(set(gun(katanaModel(), 'one'), { x: -13, y: -12, z: -26, yaw: -0.5, pitch: 0.55, roll: 0.6, mirror: true }));
      break;
    case 'katana':
      // 오른손에 비스듬히 든 칼(벨 때 가로로 휘두른다)
      items.push(set(gun(katanaModel(), 'one'), { x: 13, y: -12, z: -26, yaw: 0.55, pitch: 0.55, roll: -0.6 }));
      break;
    case 'riotshield':
      // 왼쪽 앞에 세운 방패(아래쪽만 보인다)
      items.push(set(gun(riotShieldModel(), 'one'), { x: -9, y: -20, z: -26, yaw: 0.05, pitch: 0, roll: 0 }));
      break;
    case 'firebomb':
      items.push(set(gun(firebombModel(), 'one'), { x: 11, y: -10, z: -24, yaw: 0.3, pitch: 0.4, roll: -0.3 }));
      break;
    case 'medkit':
      // 오른손에 구급상자, 쓰는 동안은 왼팔을 내밀어 붕대를 감는다
      items.push(set(gun(medkitModel(), 'one'), { x: 12, y: -11, z: -26, yaw: 0.3, pitch: 0.2, roll: -0.2 }));
      items.push(set(gun(bandageArmModel(), 'none'), { x: -3, y: -9, z: -24, yaw: -1.25, pitch: 0.15, roll: 0.2 }));
      break;
    case 'warpstone':
      items.push(set(gun(warpstoneModel(), 'one'), { x: 11, y: -10, z: -24, yaw: 0.3, pitch: 0.3, roll: -0.2 }));
      break;
    case 'flaregun':
      items.push(set(gun(flareGunModel(), 'cup'), { x: 6.5, y: -6.6, z: -31, yaw: 0.16, pitch: 0.03, k: 1.25 }));
      break;
    default:
      if (weapon.startsWith('item:')) { items.push(set(gun(itemInHand(weapon.slice(5)), 'one'), { x: 9, y: -9.5, z: -25, yaw: 0.35, pitch: 0.12, roll: 0.1 })); break; }
      items.push(set(gun(mod(rifleModel())), { x: 12.5, y: -11, z: -30, yaw: 0.19, pitch: 0.03, roll: -0.06, k: 1.55 }));
  }
  root.userData.items = items;
  return root;
}

// ── 총구 불꽃 ──
function flashTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,240,1)');
  r.addColorStop(0.18, 'rgba(255,230,140,0.95)');
  r.addColorStop(0.45, 'rgba(255,150,40,0.55)');
  r.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  // 뾰족한 불꽃 갈래
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    g.save();
    g.translate(64, 64);
    g.rotate(a);
    const s = g.createLinearGradient(0, 0, 60, 0);
    s.addColorStop(0, 'rgba(255,240,180,0.9)');
    s.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = s;
    g.beginPath(); g.moveTo(0, -7); g.lineTo(60 - (i % 2) * 18, 0); g.lineTo(0, 7); g.closePath(); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** 총 옆에서 본 불꽃(앞으로 뻗는 원뿔꼴) */
function flashSideTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(10, 32, 0, 10, 32, 118);
  r.addColorStop(0, 'rgba(255,255,230,1)');
  r.addColorStop(0.25, 'rgba(255,210,110,0.85)');
  r.addColorStop(0.6, 'rgba(255,130,30,0.4)');
  r.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = r;
  g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(70, 0, 128, 32); g.quadraticCurveTo(70, 64, 0, 38); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let flashTex = null, flashSideTex = null, smokeTex = null;
export function getFlashTexture() { return (flashTex ??= flashTexture()); }
/** 부드러운 연기 덩어리 */
export function getSmokeTexture() {
  if (!smokeTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    for (let i = 0; i < 5; i++) {
      const x = 32 + Math.cos(i * 1.7) * 9, y = 32 + Math.sin(i * 2.3) * 9;
      const r = g.createRadialGradient(x, y, 0, x, y, 24);
      r.addColorStop(0, 'rgba(225,225,228,0.55)');
      r.addColorStop(1, 'rgba(225,225,228,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }
    smokeTex = new THREE.CanvasTexture(c);
    smokeTex.colorSpace = THREE.SRGBColorSpace;
  }
  return smokeTex;
}
const FLASH_COLOR = { laser: '#FF3030', instakill: '#FF4FA0', energyrifle: '#5FEFFF', energydual: '#5FEFFF', stunlauncher: '#7FF4FF', flamethrower: '#FF8A2A', frostburst: '#9FE4FF' };
function makeFlash() {
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: getFlashTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  front.rotation.y = Math.PI / 2; // 총구 앞을 보는 판
  g.add(front);
  flashSideTex ??= flashSideTexture();
  for (const a of [0, Math.PI / 2]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({
      map: flashSideTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    side.geometry.translate(0.5, 0, 0);
    side.rotation.x = a;
    g.add(side);
  }
  g.visible = false;
  return g;
}

/** 금속이 실제처럼 비치도록 하늘빛·바닥빛·조명판이 있는 주변 환경 맵. 렌더러마다 한 번 만든다(작업실 화면도 쓴다) */
const envMaps = new WeakMap();
export function environmentMap(renderer) {
  if (envMaps.has(renderer)) return envMaps.get(renderer);
  const env = new THREE.Scene();
  const c = document.createElement('canvas');
  c.width = 16; c.height = 256;
  const g2 = c.getContext('2d');
  const grad = g2.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#E8EEF8'); grad.addColorStop(0.45, '#8A94A8'); grad.addColorStop(0.55, '#4A4E58'); grad.addColorStop(1, '#1A1C22');
  g2.fillStyle = grad; g2.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  env.add(new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));
  const panel = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  for (const [x, y, z, w, h] of [[-40, 70, 40, 60, 20], [60, 40, -30, 20, 50], [0, 80, -60, 80, 14]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), panel);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  }
  // 화면 나누기용 가위 자르기(scissor)가 켜져 있으면 환경 맵 일부만 그려지므로 잠깐 끄고, 화면 칸 설정은 되돌린다
  const vp = renderer.getViewport(new THREE.Vector4()), sc = renderer.getScissor(new THREE.Vector4());
  const scissor = renderer.getScissorTest();
  renderer.setScissorTest(false);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(env, 0.02).texture;
  renderer.setScissorTest(scissor);
  renderer.setViewport(vp);
  renderer.setScissor(sc);
  pmrem.dispose();
  envMaps.set(renderer, map);
  return map;
}

/** 작업실 책상에 올려놓을 총(손 없이, 개조 파츠 장착). 쌍권총은 한 자루. 앞이 +X */
const SHOWCASE = {
  energyrifle: () => energyRifleModel(), energydual: () => energyPistolModel(), flamethrower: () => flamethrowerModel(),
  twinkatana: () => katanaModel(), baekya: () => baekyaModel(), seomgwang: () => seomgwangModel(),
  rifle: () => rifleModel(), smg: () => smgModel(), sniper: () => sniperModel(), shotgun: () => shotgunModel(), pistol: () => pistolModel(), dual: () => pistolModel({ twoTone: true }), rpg: () => rpgModel(), crossbow: () => crossbowModel() };
export function buildShowcase(weapon, equipped = {}) {
  const model = applyMods((SHOWCASE[weapon] ?? HELD[weapon] ?? SHOWCASE.rifle)(), equipped);
  if (model.userData.warhead) model.userData.warhead.visible = true;
  return model;
}

/**
 * 다른 사람(적·동료)이 손에 든 총(3인칭). 캐릭터 그림 손 높이에서 조준 방향으로 겨눈다. 손은 그림에 있으므로 총만.
 * 쌍권총·쌍 RPG는 양손에 한 자루씩. 돌려주는 Group의 userData.items가 한 자루씩(장전 동작은 1인칭과 같은 applyReload).
 */
const HELD = {
  rifle: () => rifleModel(), smg: () => smgModel(), sniper: () => sniperModel(), jsniper: () => sniperModel(), shotgun: () => shotgunModel(),
  pistol: () => pistolModel(), dual: () => pistolModel({ twoTone: true }), rpg: () => rpgModel(), dualrpg: () => rpgModel(),
  crossbow: () => crossbowModel(), dagger: () => daggerModel(), instakill: () => instakillModel(),
  energyrifle: () => energyRifleModel(), energydual: () => energyPistolModel(), flamethrower: () => flamethrowerModel(),
  grenadelauncher: () => grenadeLauncherModel(), stunlauncher: () => stunLauncherModel(),
  uzi: () => uziShape(), spray: () => sprayShape(), frostburst: () => frostburstShape(), grappler: () => grapplerShape(),
  ak47: () => ak47Model(), burstrifle: () => burstRifleModel(), gatling: () => gatlingModel(), throwknives: () => throwKnifeModel(), wildcat: () => wildcatModel(), spear: () => spearModel(), spearthrow: () => spearModel(), smokebomb: () => smokeBombModel(), turret: () => turretKitModel(), rknife: () => throwKnifeModel(), rdash: () => daggerModel(),
  katana: () => katanaModel(), twinkatana: () => katanaModel(), riotshield: () => riotShieldModel(), firebomb: () => firebombModel(), flaregun: () => flareGunModel(),
  medkit: () => medkitModel(), warpstone: () => warpstoneModel(),
  bayonet: () => bayonetModel(), pumpshotgun: () => combatShotgunModel(), lmg: () => lmgModel(), dmr: () => dmrModel(), revolver: () => revolverWithRound(),
  machinepistol: () => machinePistolModel(), baekya: () => baekyaModel(), seomgwang: () => seomgwangModel(),
};
/** 다른 사람이 들었을 때도 옆으로 눕혀 드는 총 */
const HELD_ROLL = { spray: -1.4 };
const PAIRED = new Set(['dual', 'dualrpg', 'energydual', 'throwknives', 'twinkatana', 'baekya']);
export const hasHeldGun = (weapon) => !!HELD[weapon];
export function makeHeldGun(weapon, equipped = {}) {
  const root = new THREE.Group();
  const items = [];
  for (const side of PAIRED.has(weapon) ? [1, -1] : [1]) {
    const model = fuseGun(applyMods(HELD[weapon](), equipped));
    const item = new THREE.Group();
    const spin = new THREE.Group();
    const [px, py] = model.userData.pivot ?? [0, 0];
    spin.position.set(px, py, 0);
    model.position.set(-px, -py, 0);
    spin.add(model);
    item.add(spin);
    item.userData = { ...model.userData, model, spin, side };
    // 손잡이가 원점(손 자리)에 오게
    const grip = model.userData.grip ?? { x: 0, y: 0 };
    spin.position.x -= grip.x; spin.position.y -= grip.y;
    if (model.userData.warhead) model.userData.warhead.visible = true;
    root.add(item);
    items.push(item);
  }
  root.userData.items = items;
  root.userData.weapon = weapon;
  return root;
}
/** 3인칭 총의 장전 동작·탄두/화살 보이기. p: 그 플레이어(장전 중이면 p.reload) */
export function poseHeldGun(root, p, parry = 0) {
  const weapon = root.userData.weapon;
  const rl = p.reload && p.reload.weapon === weapon ? clamp01(1 - p.reload.t / p.reload.total) : null;
  const e = rl === null ? 0 : ease(rl / 0.15) * (1 - ease((rl - 0.85) / 0.15));
  const anim = reloadPose(weapon, rl, e);
  for (const item of root.userData.items) {
    const side = item.userData.side;
    item.position.set(0, anim.y * 0.6, side * (PAIRED.has(weapon) ? 9 : 0));
    item.userData.poseY = anim.y * 0.6;
    item.rotation.set(anim.roll * side + (HELD_ROLL[weapon] ?? 0) + (weapon === 'spray' ? 0.8 * e : 0), 0, anim.pitch * 1.4 + (rl !== null && !PAIRED.has(weapon) && weapon !== 'rpg' ? -0.35 * e : 0));
    // 카타나 반사: 칼을 몸 앞에 세우고, 탄을 튕길 때 좌우로 휙(parry -1~1)
    if (weapon === 'katana' && p.reflect > 0) { item.rotation.z += 1.1 - Math.abs(parry) * 0.5; item.rotation.x += parry * 1.2; item.rotation.y += parry * 0.9; }
    if (weapon === 'bayonet' && (p.blade || p.lunge)) item.position.x = p.lunge ? 14 : 5;
    applyReload(item, weapon, rl, p);
    // 장전하는 동안 왼손이 쥘 탄창 자리(figures.js가 팔을 뻗는다)
    const { mag } = item.userData;
    item.userData.helperPoint = rl !== null && rl > 0.08 && rl < 0.92 && mag && !PAIRED.has(weapon)
      ? new THREE.Vector3(mag.base[0] + mag.obj.position.x, mag.base[1] + mag.obj.position.y, 0) : null;
  }
}

const tmpHand = new THREE.Vector3();
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { const q = clamp01(v); return q * q * (3 - 2 * q); };
/** 0→1 구간 [a, b]에서의 부드러운 진행도 */
const span = (k, a, b) => ease((k - a) / (b - a));

/** 장전 때 권총을 돌리는 바퀴 수(쌍권총 종류) */
// 투척용 쌍수단검: 두 개 다 던지면 새 단검을 손가락에 걸고 뱅글뱅글 빠르게 세 바퀴 돌리며 다시 채운다
// 쌍 카타나: 칼을 손 안에서 한 바퀴 휙 돌려 칼집에 '철컥' 끼웠다 뽑는다
// 쌍권총 종류(쌍권총·에너지 쌍권총·백야)는 장전 시간은 그대로 두고 2배 빠르게 돌린다(바퀴 수 2배)
const SPIN_TURNS = { dual: 4, dualrpg: 2, energydual: 8, throwknives: 3, twinkatana: 1, baekya: 4 };
/** 장전할 때 총 전체의 움직임(카메라 기준 cm·라디안). 탄창 총은 기울여 탄창 구멍을 보이고, RPG는 총구를 내리고, 석궁은 내린다 */
function reloadPose(weapon, rl, e) {
  const out = { x: 0, y: 0, z: 0, pitch: 0, roll: 0 };
  if (rl === null) return out;
  if (weapon === 'dual' || weapon === 'dualrpg' || weapon === 'energydual' || weapon === 'throwknives' || weapon === 'twinkatana' || weapon === 'baekya') {
    out.y = 2.2 * e; out.roll = -0.25 * e; // 쌍권총: 조금 들어 올려 바깥으로 기울이고 돌린다
  } else if (weapon === 'rpg') {
    out.y = -2.5 * e; out.pitch = -0.16 * e; out.x = -2 * e;
  } else if (weapon === 'pumpshotgun') {
    // 총신을 밀고, 오른쪽이 보이게 눕혀 한 발, 왼쪽이 보이게 뒤집어 세 발
    const right = span(rl, 0.1, 0.18) * (1 - span(rl, 0.36, 0.42)), left = span(rl, 0.36, 0.44) * (1 - span(rl, 0.86, 0.93));
    out.y = 6 * e; out.x = -4 * e; out.z = -8 * e; out.pitch = 0.22 * e; out.roll = -0.75 * right + 0.35 * left;
  } else if (weapon === 'wildcat') {
    out.y = 9 * e; out.x = -3 * e; out.z = -12 * e; out.roll = 0.5 * e; out.pitch = 0.3 * e; // 긴 탄창이 다 보이게 높이 든다
  } else if (weapon === 'crossbow') {
    out.y = -5 * e; out.pitch = 0.35 * e; out.z = 2 * e;
  } else {
    // 탄창 총: 화면 가운데 쪽으로 들어 올리고 기울여 탄창 구멍이 보이게
    const pistol = ['pistol', 'revolver', 'machinepistol', 'uzi', 'spray'].includes(weapon);
    out.y = (pistol ? 4.5 : 4.5) * e; out.x = (pistol ? -2 : -3) * e; out.z = (pistol ? -2 : -6) * e; out.roll = 0.6 * e; out.pitch = 0.18 * e;
    if (weapon === 'spray') out.roll = 1.3 * e; // 눕혀 든 총을 세워 탄창을 간다
    if (weapon === 'revolver') { out.roll = 0.9 * e; out.pitch = 0.45 * e; } // 실린더 뒤가 보이게 총구를 들고 기울인다
  }
  return out;
}

/** 장전 중 부품 움직임: 탄창 빼고 끼우기(받치는 손이 새 탄창을 가져옴), RPG 새 로켓, 쌍권총 돌리기, 석궁 화살 다시 걸기 */
function applyReload(item, weapon, rl, p) {
  const u = item.userData;
  const ammo = Math.min(WEAPON_MAG(weapon), p.ammo?.[weapon] ?? Infinity);
  // 탄창
  const spinning = SPIN_TURNS[weapon] !== undefined; // 쌍권총은 탄창을 갈지 않고 돌린다
  if (u.mag) {
    let d = 0, visible = true;
    if (rl !== null && !spinning) {
      if (rl < 0.38) d = span(rl, 0.1, 0.36) * 26; // 빈 탄창이 빠져 떨어짐
      else if (rl < 0.45) visible = false;
      else d = (1 - span(rl, 0.45, 0.75)) * 16; // 새 탄창이 올라와 끼워짐
    }
    u.mag.obj.visible = visible;
    u.mag.obj.position.set(u.mag.dir[0] * d, u.mag.dir[1] * d, 0);
  }
  // 받치는 손: 새 탄창(로켓)을 가지러 내려갔다 끼우고 돌아온다
  if (u.helper) {
    const h = u.helper;
    h.obj.position.copy(h.home);
    if (rl !== null && !spinning && (u.mag || u.warhead)) {
      const w = span(rl, 0.3, 0.45) * (1 - span(rl, 0.78, 0.95));
      let tx, ty;
      if (u.mag) {
        const d = rl < 0.45 ? 16 : (1 - span(rl, 0.45, 0.75)) * 16;
        tx = u.mag.base[0] + u.mag.dir[0] * d; ty = u.mag.base[1] + u.mag.dir[1] * d - 1.5;
      } else {
        tx = u.warhead.position.x + 52; ty = u.warhead.position.y - 4.5;
      }
      h.obj.position.x += (tx - h.home.x) * w;
      h.obj.position.y += (ty - h.home.y) * w;
    }
  }
  // RPG 로켓: 아래 앞에서 올라와 발사관 앞에 끼워진다
  if (u.warhead) {
    if (rl === null) {
      u.warhead.visible = ammo > 0;
      u.warhead.position.set(0, 0, 0);
    } else {
      u.warhead.visible = rl > 0.18;
      const k = span(rl, 0.18, 0.75);
      u.warhead.position.set((1 - k) * 10, -(1 - k) * 34, (1 - k) * -6);
      u.warhead.rotation.z = (1 - k) * 0.5;
    }
  }
  // 석궁 화살: 뒤에서 미끄러져 걸린다
  if (u.arrow) {
    if (rl === null) { u.arrow.visible = ammo > 0 && p.cooldown <= 0; u.arrow.position.x = 0; } else {
      u.arrow.visible = rl > 0.5;
      u.arrow.position.x = -(1 - span(rl, 0.5, 0.85)) * 14;
    }
  }
  // 리볼버: 장전하는 동안 실린더가 돈다
  if (u.cylinder) {
    let turn = p.ammo?.revolver ?? 0, out = 0; // 쏠 때마다 한 칸씩 돈다
    if (rl !== null) {
      // 실린더가 옆으로 열리고, 총알을 하나씩 넣을 때마다 한 칸 돈 뒤 닫힌다
      out = span(rl, 0.04, 0.16) * (1 - span(rl, ROUND_END + 0.01, 0.97));
      const each = (ROUND_END - ROUND_START) / 6, k = (rl - ROUND_START) / each;
      const n = Math.max(0, Math.min(5.999, k)), step = Math.floor(n), part = n - step;
      turn = step + ease((part - 0.7) / 0.3);
      if (u.round) {
        const on = k >= 0 && k < 6;
        u.round.visible = on && part < 0.72;
        const push = 1 - ease(part / 0.62); // 뒤에서 앞으로 밀어 넣는다
        u.round.position.set(-5.2 - push * 7, 0.7 + 1.15 - push * 3, 3.6);
        if (u.helper) {
          const h = u.helper.obj, w = on ? Math.min(1, k * 3) : 0;
          h.position.x += (-12 - push * 6 - u.helper.home.x) * w * 0.55;
          h.position.y += push * -5 * w;
        }
      }
    } else if (u.round) u.round.visible = false;
    u.cylinder.position.z = out * 3.6;
    u.cylinder.rotation.x = (turn / 6) * Math.PI * 2;
  }
  // 산탄총: 총신을 앞으로 밀고(철컥), 오른쪽 덮개를 열어 1발, 왼쪽 약실에 3발을 차례로 넣고, 총신을 당긴다
  if (u.shells) {
    const have = Number.isFinite(ammo) ? ammo : 4, load = p.reload?.weapon === weapon ? p.reload.load ?? 4 : 4, done = rl === null ? 0 : p.reload?.n ?? 0, start = have - done;
    u.shells.forEach((m, i) => { m.visible = have > i + 1; });
    let slide = 0, open = 0;
    u.round.visible = false;
    if (rl !== null) {
      slide = span(rl, 0.03, 0.13) * (1 - span(rl, 0.89, 0.97));
      const k = ((rl - ROUND_START) / (ROUND_END - ROUND_START)) * load, slot = start + Math.min(load - 1, Math.max(0, Math.floor(k))), part = clamp01(k - Math.floor(Math.max(0, k)));
      open = start === 0 ? span(rl, 0.12, 0.2) * (1 - span(rl, ROUND_START + 0.98 * (ROUND_END - ROUND_START) / load, 0.42 + 0.1 / load)) : 0;
      if (k >= -0.35 && k < load) {
        const push = k < 0 ? 1 : 1 - ease(part / 0.8);
        u.round.visible = true;
        if (slot === 0) { u.round.rotation.set(0, 0, Math.PI / 2); u.round.position.set(-1.4, 0.4 - push * 5, 2.6 + push * 9); } else { u.round.rotation.set(slot === 3 ? Math.PI : 0, 0, 0); u.round.position.set(1.4 - (slot - 1) * 3.3, -0.4 + push * 6, -3.5 - push * 8); }
        if (u.helper) { const h = u.helper.obj; h.position.lerp(tmpHand.set(u.round.position.x - 1, u.round.position.y - 3, u.round.position.z < 0 ? -3 : 3), clamp01(1.4 - Math.abs(k < 0 ? k * 3 : 0))); }
      }
    }
    u.barrel.position.x = slide * 5 - (p.cooldown > 0.2 && rl === null ? 3.2 * Math.sin(Math.PI * clamp01((p.cooldown - 0.2) / 0.45)) : 0); // 쏜 뒤에는 앞손잡이를 뒤로 당겼다 민다
    if (u.helper && rl === null) u.helper.obj.position.x = u.helper.home.x + u.barrel.position.x;
    u.hatch.rotation.x = -open * 1.9;
  }
  // 그래플러: 갈고리는 쏘고 나면 다시 쓸 수 있을 때까지 비어 있고, 끌려가는 동안 줄감개가 빠르게 돈다
  if (u.hook) u.hook.visible = !p.grapple && !((p.cooldowns?.grappler ?? 0) > 0.6);
  if (u.reel) u.reel.rotation.z = p.grapple ? -(p.grapple.t ?? 0) * 40 : 0;
  // 쌍권총: 방아쇠울에 건 손가락으로 권총을 휙휙 돌린다(그동안 탄이 채워짐). 에너지 쌍권총은 더 빠르게 네 바퀴
  if (u.spin) u.spin.rotation.z = rl !== null && spinning && weapon !== 'throwknives' ? span(rl, 0.05, 0.95) * Math.PI * 2 * SPIN_TURNS[weapon] : 0;
}

/**
 * 뷰모델 그리기. world3d가 한 사람 화면(1인칭)을 그린 다음 render()를 불러 그 위에 손과 총을 덧그린다.
 * 사람마다 반동·불꽃 상태를 따로 갖는다(화면 나누기에서 둘이 같은 무기를 들어도 된다).
 */
export function createViewmodel() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(VM_FOV, 1.6, 1, 600);
  const hemi = new THREE.HemisphereLight('#D6DFFF', '#4A4650', 1.8);
  const key = new THREE.DirectionalLight('#FFF4E4', 3.2);
  key.position.set(-30, 60, 40);
  const rim = new THREE.DirectionalLight('#9FB8FF', 1.6);
  rim.position.set(40, 10, -60);
  const flashLight = new THREE.PointLight('#FFB050', 0, 90, 1.6); // 늘 장면에 두고 세기만 바꾼다(빛 개수가 바뀌면 다시 컴파일됨)
  scene.add(hemi, key, rim, flashLight);
  const models = new Map();
  const flashes = [];
  let envReady = false;
  /** 금속이 실제처럼 비치도록 하늘빛·바닥빛·조명판이 있는 주변 환경 맵(한 번만 만든다) */
  function makeEnvironment(renderer) {
    scene.environment = environmentMap(renderer);
    scene.environmentIntensity = 0.9;
    envReady = true;
  }
  const state = {}; // 사람별: { weapon, swap, kick: [오른, 왼], flash: [..], shot, sway }
  /** 무기 + 장착한 개조 파츠가 같으면 같은 모델. 바뀌면(작업실에서 장착) 새로 만들고 예전 것은 버린다 */
  const modelOf = (weapon) => {
    const store = modStore();
    const key = `${weapon}|${store.signature(weapon)}`;
    if (!models.has(key)) {
      for (const [k, m] of models) if (k.startsWith(`${weapon}|`)) { scene.remove(m); models.delete(k); }
      const m = build(weapon, store.equipped(weapon));
      m.visible = false;
      scene.add(m);
      models.set(key, m);
    }
    return models.get(key);
  };
  const flashOf = (i) => {
    while (flashes.length <= i) { const f = makeFlash(); scene.add(f); flashes.push(f); }
    return flashes[i];
  };
  const tmpV = new THREE.Vector3();

  return {
    /** 'fire' 이벤트: 반동과 불꽃 시작. 쌍권총은 오른손·왼손을 번갈아 쏜다 */
    fire(playerId, weapon, hit = false) {
      const s = state[playerId] ??= { weapon, swap: 0, kick: [0, 0], flash: [0, 0], shot: 0, roll: [0, 0], smoke: [] };
      if (weapon === 'grenade' || weapon === 'missile' || weapon === 'overcool' || weapon === 'frostbeam') return;
      // 카타나: 가로로 휘두르기, 방패·화염폭탄: 반동·불꽃 없이 살짝 내밀기
      if (weapon === 'katana') { s.slash = 1; return; }
      if (weapon === 'spear') { s.thrust = 1; return; }
      if (weapon === 'spearthrow') { s.hurl = 1; return; }
      if (weapon === 'turret' || weapon === 'smokebomb') { s.kick = [0.8, 0]; return; }
      if (weapon === 'throwknives') s.trick = 0;
      // 총검: 칼날로 빠르게 휘둘러 베기(불꽃 없음)
      if (weapon === 'bayonet-slash') { s.stab = 1; s.stabSide = (s.stabSide ?? 1) * -1; return; }
      // 그래플러·얼음광선: 불꽃 없이 짧은 반동
      if (weapon === 'grappler') { s.kick = [0.6, 0]; return; }
      s.slide = 1; // 권총 윗부분(슬라이드)이 뒤로 밀린다
      // 쌍 카타나: 오른손·왼손이 번갈아 가로로 베며 검기를 날린다
      if (weapon === 'twinkatana') { s.slashes = s.slashes ?? [0, 0]; s.slashes[s.shot++ % 2] = 1; return; }
      if (weapon === 'riotshield' || weapon === 'firebomb' || weapon === 'medkit' || weapon === 'warpstone') { s.kick = [0.8, 0]; return; }
      if (weapon === 'crossbow') { s.kick = [0.8, 0]; return; } // 석궁은 불꽃이 없다
      // 쌍권총·레이저 캐논은 번갈아 쏜다
      const two = ['dual', 'dualrpg', 'laser', 'energydual', 'throwknives', 'baekya'].includes(weapon);
      const hand = two ? s.shot++ % 2 : 0;
      s.kick[hand] = Math.min(1.2, s.kick[hand] + (weapon === 'rpg' || weapon === 'grenadelauncher' || weapon === 'shotgun' || weapon === 'sniper' ? 1
        : weapon === 'smg' || weapon === 'energydual' ? 0.35 : weapon === 'flamethrower' ? 0.12 : 0.7));
      if (weapon === 'dagger' || weapon === 'rdash') return;
      if (weapon === 'throwknives' || weapon === 'rknife') { s.thrown = s.thrown ?? [0, 0]; s.thrown[hand] = weapon === 'rknife' ? 0.5 : 0.12; return; } // 칼은 불꽃 없이 던지는 손이 잠깐 빈다
      if (weapon === 'gatling') s.spin = 1;
      s.flash[hand] = weapon === 'shotgun' || weapon === 'rpg' ? 0.07 : 0.05;
      s.roll[hand] = Math.random() * Math.PI * 2;
      s.smoke.push(hand);
    },
    /** 카타나로 탄을 튕긴 순간 */
    parry(playerId) { if (state[playerId]) state[playerId].parry = 1; },
    reset() { for (const id of Object.keys(state)) delete state[id]; },
    /**
     * p의 손·총을 지금 화면 칸에 그린다. 화면 칸 크기·종횡비는 world3d가 renderer에 맞춰 둔다.
     * 돌려주는 값: 이번에 불꽃이 난 총구들의 카메라 기준 위치(world3d가 그 자리에 연기를 띄운다).
     */
    render(renderer, p, aspect, { time, dt, moving, reducedMotion, paused, lights }) {
      if (!envReady) makeEnvironment(renderer);
      const weapon = p.weapon;
      const s = state[p.id] ??= { weapon: null, swap: 0, kick: [0, 0], flash: [0, 0], shot: 0, roll: [0, 0], smoke: [] };
      if (s.weapon !== weapon) { if (s.weapon) s.swap = 1; s.weapon = weapon; s.trick = 1; s.kick = [0, 0]; s.flash = [0, 0]; s.smoke = []; }
      if (!paused) {
        s.swap = Math.max(0, s.swap - dt * 3.2);
        s.slash = Math.max(0, (s.slash ?? 0) - dt * 3.2);
        s.thrust = Math.max(0, (s.thrust ?? 0) - dt * 8.5);
        s.hurl = Math.max(0, (s.hurl ?? 0) - dt * 2.2);
        s.trick = Math.max(0, (s.trick ?? 0) - dt * 1.1);
        s.slide = Math.max(0, (s.slide ?? 0) - dt * 9); // 0.11초 만에 뒤로 갔다 돌아온다
        s.ads = (s.ads ?? 0) + (((p.ads && !p.reload && !s.swap) ? 1 : 0) - (s.ads ?? 0)) * Math.min(1, dt * 16);
        s.guard = (s.guard ?? 0) + ((p.reflect > 0 ? 1 : 0) - (s.guard ?? 0)) * Math.min(1, dt * 18);
        s.parry = Math.max(0, (s.parry ?? 0) - dt * 6);
        s.blade = (s.blade ?? 0) + ((p.blade ? 1 : 0) - (s.blade ?? 0)) * Math.min(1, dt * 12);
        s.lunge = (s.lunge ?? 0) + ((p.lunge ? 1 : 0) - (s.lunge ?? 0)) * Math.min(1, dt * 20);
        if (s.slashes) for (let i = 0; i < 2; i++) s.slashes[i] = Math.max(0, s.slashes[i] - dt * 4.5);
        if (s.thrown) for (let i = 0; i < 2; i++) s.thrown[i] = Math.max(0, s.thrown[i] - dt);
        s.spin = Math.max(0, (s.spin ?? 0) - dt * 2.5);
        // 개틀링 충전: 누르고 있는 동안 총열이 점점 빨리 돈다
        if (p.charge > 0 && WEAPONS[weapon]?.charge) s.spin = Math.max(s.spin, Math.min(1, p.charge / WEAPONS[weapon].charge.max));
        s.stab = Math.max(0, (s.stab ?? 0) - dt * 9);
        s.barrel = (s.barrel ?? 0) + dt * 30 * (s.spin ?? 0);
        for (let i = 0; i < 2; i++) { s.kick[i] = Math.max(0, s.kick[i] - dt * (weapon === 'smg' || weapon === 'energydual' ? 9 : 6)); s.flash[i] = Math.max(0, s.flash[i] - dt); }
      }
      if (lights) {
        hemi.color.copy(lights.hemi.color); hemi.groundColor.copy(lights.hemi.groundColor);
        hemi.intensity = 0.6 + lights.hemi.intensity * 0.9;
        key.color.copy(lights.sun.color);
        key.intensity = 0.8 + lights.sun.intensity * 0.7;
      }
      for (const m of models.values()) m.visible = false;
      for (const f of flashes) f.visible = false;
      const root = modelOf(weapon);
      root.visible = true;
      const bob = reducedMotion ? 0 : moving ? Math.sin(time * 11) : 0;
      const breathe = reducedMotion ? 0 : Math.sin(time * 1.8);
      const lower = s.swap * s.swap * 14; // 무기를 바꾸면 내렸다 올린다
      const rl = p.reload && p.reload.weapon === weapon ? clamp01(1 - p.reload.t / p.reload.total) : null; // 장전 진행도
      flashLight.intensity = 0;
      const muzzles = [];
      root.userData.items.forEach((item, i) => {
        const pose = item.userData.pose;
        const hand = i % 2;
        const k = weapon === 'laser' ? Math.max(s.kick[0], s.kick[1]) : s.kick[hand];
        const mirror = pose.mirror ? -1 : 1;
        const far = pose.k ?? 1; // 같은 화면 자리에서 멀리(작게) 보이게 하는 배율
        item.position.set(
          (pose.x + bob * 0.7 * mirror) * far,
          (pose.y + Math.abs(bob) * -0.6 + breathe * 0.12 - lower) * far,
          pose.z * far + k * (weapon === 'rpg' ? 3 : 2.4),
        );
        // 장전 동작(rl: 0→1). 기울임 정도 e는 처음·끝에 부드럽게 들어갔다 나온다
        const e = rl === null ? 0 : ease(rl / 0.15) * (1 - ease((rl - 0.85) / 0.15));
        const anim = reloadPose(weapon, rl, e);
        item.position.y += anim.y * far;
        item.position.z += anim.z * far;
        item.position.x += anim.x * mirror * far;
        // 조준(줌인): 총을 눈앞 가운데로 올려 가늠쇠 너머로 본다. 양손 총은 가운데로 조금 모은다
        const aim = weapon === 'katana' || weapon === 'spear' ? 0 : (s.ads ?? 0), hip = weapon === 'spray' ? 1 : 1 - aim;
        if (aim > 0.001) {
          const sight = (item.userData.mods?.scope?.[1] ?? 2.6) + 2.6, pair = root.userData.items.length > 1;
          item.position.x += ((pair ? 6 * mirror * far : 0) - item.position.x) * aim;
          item.position.y += (-(weapon === 'spray' ? 4.5 : sight) * (pair ? 1.5 : 1) - item.position.y) * aim;
        }
        item.rotation.set(0, 0, 0);
        item.rotateY(Math.PI / 2 + (pose.yaw ?? 0) * (1 - aim)); // 총구(+X)가 화면 앞(-Z)으로
        item.rotateZ((pose.pitch ?? 0) * (1 - aim) + k * (weapon === 'rpg' ? 0.05 : 0.12) + s.swap * 0.6 + anim.pitch);
        item.rotateX((pose.roll ?? 0) * hip + anim.roll * mirror);
        item.scale.set(1, 1, mirror);
        applyReload(item, weapon, rl, p);
        if (item.userData.slide) item.userData.slide.position.x = -3.6 * Math.sin(Math.PI * Math.min(1, (hand === 0 ? s.slide ?? 0 : 0)));
        // 카타나 반사: 칼을 몸 앞에 세워 막고, 탄을 튕길 때마다 번갈아 휙 친다
        if (weapon === 'katana' && (s.guard ?? 0) > 0.01) {
          const q = s.guard, side = p.reflects % 2 ? 1 : -1, hit = Math.sin(Math.PI * (s.parry ?? 0));
          item.position.x += (-9 + side * hit * 9) * q * far; item.position.y += (5 + hit * 3) * q * far; item.position.z -= 5 * hit * q * far;
          item.rotateY(0.9 * q); item.rotateZ((0.55 + side * hit * 0.9) * q); item.rotateX(side * hit * 0.8 * q);
        }
        // 총검 칼 모드: 총을 낮춰 칼끝을 앞으로 겨눈다. 돌진 중에는 앞으로 뻗는다
        if (weapon === 'bayonet') {
          item.position.y += (s.blade ?? 0) * 2.4 * far; item.position.z -= ((s.blade ?? 0) * 4 + (s.lunge ?? 0) * 12) * far;
          item.rotateX(0.4 * (s.blade ?? 0)); // 넓은 칼날이 보이게 눕힌다
        }
        // 단검 돌진: 앞으로 찌른다
        if ((weapon === 'dagger' || weapon === 'rdash') && p.dash) item.position.z -= 8;
        // 투척용 쌍수단검: 던진 손은 잠깐 앞으로 내뻗고 칼이 손을 떠나 보이지 않는다
        if (weapon === 'throwknives' || weapon === 'rknife') {
          const t = s.thrown?.[hand] ?? 0;
          item.position.z -= t * 60 * far;
          (item.userData.model ?? item).visible = t <= 0;
        }
        // 쌍단검 재주: 꺼낼 때와 던진 뒤 새 칼을 채울 때, 오른손 칼은 손가락에 걸어 돌리고 왼손 칼은 위로 던졌다가 역수로 다시 잡는다
        if (weapon === 'throwknives' && item.userData.spin) {
          const q = rl !== null ? clamp01(rl * 1.02) : s.trick > 0 && !s.swap ? 1 - s.trick : 0, sp = item.userData.spin, [px, py] = item.userData.pivot ?? [0, 0];
          const on = q > 0 && q < 1;
          sp.rotation.z = on ? ease(q) * Math.PI * (hand ? 4 : 8) : 0;
          sp.position.set(px, py, 0);
          if (on && hand) { const up = Math.sin(Math.PI * q); sp.position.x += 10 * up; sp.position.y += 15 * up; }
        }
        // 창: 찌르면 길게 내뻗고, 조준하면 어깨 위로 들어 던질 자세를 잡는다. 던진 뒤에는 새 창을 뒤에서 가져오고, 주운 창은 빠르게 돌린다
        if (weapon === 'spear') {
          const st = Math.sin(Math.PI * clamp01(s.thrust ?? 0)), ready = s.ads ?? 0, hu = s.hurl ?? 0;
          item.position.z -= st * 34 * far; item.position.x -= st * 7 * far; item.position.y += st * 2 * far;
          item.position.y += ready * 11 * far; item.position.z += ready * 16 * far; item.rotateZ(ready * 0.06);
          if (hu > 0) { item.position.z += (hu > 0.75 ? -(1 - hu) * 160 : hu * 60) * far; item.position.y -= hu > 0.75 ? 0 : hu * 26 * far; }
          if (item.userData.spin) item.userData.spin.rotation.z = p.spearSpin > 0 ? (0.6 - p.spearSpin) / 0.6 * Math.PI * 6 : 0;
        }
        // 구급상자: 쓰는 동안(p.healing) 왼팔이 올라오고 붕대 두루마리가 팔을 돌며 감긴 자리가 하나씩 늘어난다. 오른손 상자는 내린다
        const band = item.userData.bandage;
        if (band) {
          const h = p.healing;
          item.visible = !!h;
          if (h) {
            const k2 = clamp01(1 - h.t / h.total);
            band.wraps.forEach((w, j) => { w.visible = j < Math.ceil(k2 * band.wraps.length); });
            const at = 3.8 - k2 * 1.9 * band.wraps.length;
            const a = time * 18;
            band.roll.position.set(at, Math.cos(a) * 3.3, Math.sin(a) * 3.3);
            band.roll.rotation.x = a;
            item.position.y += (1 - ease(k2 / 0.12)) * -10 * far;
          }
        } else if (weapon === 'medkit' && p.healing) item.position.y -= 7 * far;
        // 워프스톤: 수정이 천천히 돌며 빛난다
        if (item.userData.crystal) item.userData.crystal.rotation.y = time * 1.5;
        // 개틀링: 쏘는 동안 총열 묶음이 돈다
        if (item.userData.barrels) item.userData.barrels.rotation.x = s.barrel ?? 0;
        // 총검: 앞으로 찌르며 좌우로 번갈아 빠르게 휘두른다(s.stab 1 → 0)
        if (weapon === 'bayonet' && (s.stab ?? 0) > 0) {
          const k2 = Math.sin(Math.PI * (1 - s.stab));
          item.position.z -= 9 * k2 * far;
          item.position.x += (s.stabSide ?? 1) * 7 * (s.stab - 0.5) * far;
          item.rotateY((s.stabSide ?? 1) * 0.5 * (s.stab - 0.5));
        }
        // 카타나: 오른쪽에서 왼쪽으로 가로 베기(s.slash 1 → 0)
        if (weapon === 'katana' && (s.slash ?? 0) > 0) {
          const k2 = 1 - s.slash;
          item.position.x += (14 - k2 * 40) * far;
          item.position.y += 6 * Math.sin(Math.PI * k2) * far;
          item.rotateX(-1.1 * Math.sin(Math.PI * k2));
          item.rotateZ(-0.9 + k2 * 0.4);
        }
        // 쌍 카타나: 오른손은 오른쪽→왼쪽, 왼손은 왼쪽→오른쪽으로 크게 가로 베기
        if (weapon === 'twinkatana' && (s.slashes?.[hand] ?? 0) > 0) {
          const k2 = 1 - s.slashes[hand];
          item.position.x += (14 - k2 * 36) * mirror * far;
          item.position.y += 6 * Math.sin(Math.PI * k2) * far;
          item.position.z -= 4 * Math.sin(Math.PI * k2) * far;
          item.rotateX(-1.1 * Math.sin(Math.PI * k2));
          item.rotateZ(-0.9 + k2 * 0.4);
        }
        // 총구 불꽃
        const list = item.userData.muzzles ?? (item.userData.muzzle ? [item.userData.muzzle] : []);
        list.forEach((mz, j) => {
          const h = list.length > 1 ? j : hand; // 레이저 캐논은 포신 둘을 번갈아
          const flashOn = s.flash[h] > 0;
          item.updateMatrixWorld(true);
          const mw = (item.userData.model ?? item).matrixWorld;
          tmpV.set(mz[0], mz[1], mz[2]).applyMatrix4(mw);
          if (flashOn) {
            const f = flashOf(muzzles.length);
            f.visible = true;
            f.position.copy(tmpV);
            f.quaternion.copy(item.quaternion);
            f.rotateX(s.roll[h]);
            const big = (weapon === 'shotgun' || weapon === 'rpg' ? 1.8 : weapon === 'sniper' ? 1.5 : weapon === 'smg' ? 0.8 : 1) * (item.userData.flashScale ?? 1); // 소음기면 작게
            const fl = Math.min(1.4, s.flash[h] / 0.05);
            f.scale.setScalar((6 + 4 * fl) * big);
            const color = FLASH_COLOR[weapon] ?? '#FFFFFF';
            for (const c of f.children) c.material.color.set(color);
            flashLight.position.copy(tmpV);
            flashLight.color.set(FLASH_COLOR[weapon] ?? '#FFB050');
            flashLight.intensity = 380 * fl * big;
          }
          muzzles.push({ pos: tmpV.clone(), hand: h });
          // RPG는 뒤 나팔관으로도 후폭풍 불꽃
          if (flashOn && weapon === 'rpg' && item.userData.back) {
            const b = item.userData.back;
            const f = flashOf(muzzles.length + 4);
            f.visible = true;
            f.position.copy(new THREE.Vector3(b[0], b[1], b[2]).applyMatrix4(mw));
            f.quaternion.copy(item.quaternion);
            f.rotateY(Math.PI);
            f.scale.setScalar(16);
          }
        });
      });
      camera.aspect = aspect;
      camera.fov = vmFov(aspect);
      camera.updateProjectionMatrix();
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = auto;
      // 이번 프레임에 새로 쏜 총구(연기를 띄울 자리)
      const smoke = [];
      for (const hand of s.smoke) {
        const m = muzzles.find((q) => q.hand === hand) ?? muzzles[0];
        if (m) smoke.push(m.pos);
      }
      s.smoke = [];
      return smoke;
    },
  };
}
/** 뷰모델 카메라의 시야각(도) */
export const VM_FOV = 54;
/**
 * 화면 칸 종횡비에 맞춘 뷰모델 세로 시야각: 좁은 칸(화면 나누기)에서도 가로로 보이는 범위를 넓은 화면과 같게 해
 * 총이 화면을 가득 덮지 않게 한다. world3d가 총구 연기 위치를 1인칭 카메라 기준으로 옮길 때도 쓴다.
 */
export function vmFov(aspect) {
  if (aspect >= 1.6) return VM_FOV;
  return (2 * Math.atan(Math.tan((VM_FOV / 2) * Math.PI / 180) * 1.6 / aspect) * 180) / Math.PI;
}

// ── 실제 총알 모양의 탄 ──
const BULLET_LEN = 22; // 날아가는 탄이 잘 보이도록 실제보다 크게(경기장 1단위 ≈ 1.3cm)
let bulletParts = null;
function parts() {
  if (bulletParts) return bulletParts;
  const r = 2.8;
  // 탄두(구리): 둥근 뾰족 끝
  const tip = new THREE.LatheGeometry([[0, 0], [r, 0], [r, 7], [r * 0.92, 10], [r * 0.7, 13.5], [r * 0.38, 16], [0.3, 17.4], [0, 17.6]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  tip.rotateZ(-Math.PI / 2);
  tip.translate(BULLET_LEN - 17.6, 0, 0);
  // 놋쇠 몸통(뒤쪽, 홈 하나)
  const body = new THREE.LatheGeometry([[0, 0], [r * 1.02, 0], [r * 1.02, 1.2], [r * 0.8, 1.6], [r * 0.8, 2.4], [r * 1.02, 2.8], [r * 1.02, BULLET_LEN - 16.8], [0, BULLET_LEN - 16.8]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  body.rotateZ(-Math.PI / 2);
  const trail = new THREE.CylinderGeometry(1.6, 0.2, 1, 8, 1, true);
  trail.rotateZ(Math.PI / 2); // 위(굵은 쪽)가 -X(탄 바로 뒤)… 아래 위치에서 맞춘다
  trail.translate(-0.5, 0, 0);
  bulletParts = {
    tip, body, trail,
    pellet: new THREE.SphereGeometry(2.6, 12, 10),
    copper: new THREE.MeshStandardMaterial({ color: '#D07A42', metalness: 1, roughness: 0.28, emissive: '#5A2A10', emissiveIntensity: 0.6 }),
    brass: new THREE.MeshStandardMaterial({ color: '#D6B055', metalness: 1, roughness: 0.25, emissive: '#4A3810', emissiveIntensity: 0.6 }),
    lead: new THREE.MeshStandardMaterial({ color: '#8A8E96', metalness: 0.8, roughness: 0.4, emissive: '#2A2C30', emissiveIntensity: 0.6 }),
    trails: new Map(),
  };
  for (const m of [bulletParts.copper, bulletParts.brass, bulletParts.lead]) m.userData.shared = true;
  return bulletParts;
}
function trailMat(color) {
  const P = parts();
  if (!P.trails.has(color)) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    m.userData.shared = true;
    P.trails.set(color, m);
  }
  return P.trails.get(color);
}
/** 함께 쓰는 탄 도형(효과를 버릴 때 지우지 않게) */
export function sharedShotGeometries() {
  const P = parts();
  return [P.tip, P.body, P.trail, P.pellet];
}
/**
 * 총알 하나(앞이 +X): 구리 탄두 + 놋쇠 몸통 + 뒤로 옅게 남는 빛줄기(팀 색). kind: 'bullet' | 'pellet'.
 * scale은 크기 배율(저격총 탄은 길게, 전투기 기관포는 크게).
 */
export function makeBullet({ trail = '#FFD27A', kind = 'bullet', scale = 1, trailLen = 55 } = {}) {
  const P = parts();
  const g = new THREE.Group();
  if (kind === 'pellet') {
    g.add(new THREE.Mesh(P.pellet, P.lead));
  } else {
    g.add(new THREE.Mesh(P.tip, P.copper), new THREE.Mesh(P.body, P.brass));
  }
  const t = new THREE.Mesh(P.trail, trailMat(trail));
  t.scale.set(trailLen, 1, 1);
  t.position.x = kind === 'pellet' ? -1 : 0;
  g.add(t);
  g.scale.setScalar(scale);
  return g;
}
/** 던지거나 박힌 창(경기장 크기). 창끝이 원점, 자루가 -X로 뻗는다 */
export function makeSpear() {
  const g = new THREE.Group(), m = fuseGun(spearModel());
  m.scale.setScalar(1.6); m.position.x = -77 * 1.6 + 22;
  g.add(m);
  return g;
}
/** 던진 쌍단검(손에 든 것과 같은 모양) */
export function makeKnifeShot() { const g = fuseGun(throwKnifeModel()); g.scale.setScalar(1.3); return g; }

/** 석궁 화살(앞이 +X): 나무 자루·쇠 촉·붉은 깃 */
export function makeArrow() {
  const g = new THREE.Group();
  g.add(tube(0.9, 0.9, -40, 8, mat('#6A4A2A', { rough: 0.7 }), { seg: 8 }));
  g.add(lathe([[8, 1.8], [16, 0]], mat('#B9BDC4', { metal: 1, rough: 0.3 }), 10));
  for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
    const v = box(10, 0.2, 3.2, mat('#D9443A', { rough: 0.8 }), -35, Math.cos(a) * 1.6, Math.sin(a) * 1.6);
    v.rotation.x = a;
    g.add(v);
  }
  return g;
}

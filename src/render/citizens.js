import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { fuse, solidMaterial } from './assets3d.js';
import { box, cyl, ball, cone, at } from './skins.js';

/**
 * 도시와 로비를 돌아다니는 AI 플레이어(citizen:번호)와 좀비(zombie:번호). 번호마다 얼굴·머리·모자·옷·소품이 달라
 * 같은 사람이 거의 나오지 않는다. figures.js의 Figure와 같은 방법(update·visible·top·dispose)으로 쓴다.
 * 앞은 +X, 오른쪽은 +Z, 발바닥이 원점이다.
 */
const SKIN = ['#F6D3B3', '#EBBE94', '#C98F62', '#8E5B3A', '#5E3A26', '#FBE3CF'];
const HAIR = ['#1F1A18', '#4A2E1C', '#8C5A2E', '#D9A441', '#B5402A', '#6C6F78', '#E8E4DC', '#3A6FB4', '#C9507E', '#3E8A5A', '#7A4BB0'];
const CLOTH = ['#E8503A', '#2F6FB4', '#F2C23A', '#3E8A4A', '#8A5CC0', '#F28CB0', '#2C2E36', '#F4F4F0', '#E08A2E', '#2FA6A0', '#7A2E3E', '#5E6B3A', '#9FC4E8', '#B0763E'];
const PANTS = ['#2B3A5C', '#3A3C44', '#6B5A42', '#22252B', '#7A8CA6', '#4A3A5C', '#8C2F2F', '#C9BFA8'];
const pick = (list, r) => list[Math.floor(r() * list.length) % list.length];
const rngOf = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const cache = new Map();
/** 몸 부위별 도형(번호마다 한 번만 만든다): 몸통·머리는 붙박이, 팔·다리는 어깨·골반이 원점 */
function partsOf(kind, seed) {
  const key = `${kind}|${seed}`;
  if (cache.has(key)) return cache.get(key);
  const r = rngOf(seed + (kind === 'zombie' ? 5000 : 1)), undead = kind === 'zombie';
  const m = (c, o) => mat(c, { rough: 0.85, metal: 0.02, ...o });
  const skin = m(undead ? pick(['#7FA066', '#8FAE7A', '#6E8F78', '#A3A888'], r) : pick(SKIN, r)), hair = m(pick(HAIR, r)), top = m(undead ? pick(['#5A5148', '#4A5A66', '#6B3E36', '#6E6A4A', '#3E4A3A'], r) : pick(CLOTH, r));
  const accent = m(pick(CLOTH, r)), pants = m(undead ? pick(['#3A3A3E', '#4A4030', '#2E3A4A'], r) : pick(PANTS, r)), shoe = m(pick(['#F2F2EE', '#26282E', '#B5402A', '#3A6FB4'], r)), dark = m('#1C1A1E'), white = m('#FBFBF8'), blood = m('#7A1414');
  const body = new THREE.Group(), head = new THREE.Group(), arm = [new THREE.Group(), new THREE.Group()], leg = [new THREE.Group(), new THREE.Group()];
  const fat = 0.88 + r() * 0.34, outfit = Math.floor(r() * 7);
  // 몸통: 티셔츠·후드티·정장·원피스·조끼·줄무늬·멜빵
  body.add(at(cyl(15 * fat, 18 * fat, 42, top, 14), 0, 69, 0), at(ball(15 * fat, top, 14, 10), 0, 88, 0));
  if (undead) { body.add(at(box(6, 20, 9, blood), 14 * fat, 70, -5), at(box(3, 11, 16, skin), 15.5 * fat, 78, 6)); } else if (outfit === 1) body.add(at(new THREE.Mesh(new THREE.TorusGeometry(12, 5, 8, 16), top), -3, 92, 0, { rx: Math.PI / 2 }), at(box(3, 13, 20, accent), 17 * fat, 60, 0));
  else if (outfit === 2) body.add(at(box(3, 34, 12, white), 14.6 * fat, 74, 0), at(box(4, 26, 4.5, accent), 15.6 * fat, 73, 0));
  else if (outfit === 3) body.add(at(cone(29 * fat, 34, top, 16), 0, 50, 0), at(cyl(17.5 * fat, 18 * fat, 5, accent, 14), 0, 62, 0));
  else if (outfit === 4) for (const s of [-1, 1]) body.add(at(box(4, 34, 11, accent), 14 * fat, 72, s * 9.5));
  else if (outfit === 5) for (let y = 54; y < 88; y += 10) body.add(at(cyl(17.8 * fat, 18.2 * fat, 4, accent, 14), 0, y, 0));
  else if (outfit === 6) { body.add(at(box(4, 26, 24, pants), 15 * fat, 64, 0)); for (const s of [-1, 1]) body.add(at(box(3, 26, 4, pants), 14 * fat, 86, s * 9)); }
  if (!undead) {
    const extra = Math.floor(r() * 6);
    if (extra === 0) body.add(at(box(15, 32, 27, accent), -21 * fat, 74, 0), at(box(6, 14, 20, pants), -30 * fat, 68, 0));
    if (extra === 1) body.add(at(new THREE.Mesh(new THREE.TorusGeometry(11, 5, 8, 14), accent), 0, 92, 0, { rx: Math.PI / 2 }), at(box(5, 26, 8, accent), 13, 78, 8));
    if (extra === 2) body.add(at(box(9, 17, 17, accent), 4, 56, 22 * fat), at(box(2, 48, 3, dark), 12 * fat, 76, 2, { rx: 0.6 }));
    if (extra === 3) body.add(at(cone(26, 62, accent, 10), -10, 62, 0, { rz: -0.16 }));
  }
  // 머리: 크고 동그란 얼굴
  const R = 27;
  head.add(at(ball(R, skin, 20, 16), 0, 0, 0), at(cyl(7, 8, 12, skin, 10), 0, -27, 0));
  for (const s of [-1, 1]) {
    head.add(at(ball(5, skin, 8, 6), 0, -2, s * R * 0.98));
    if (undead) head.add(at(ball(5.6, m('#F4F0C8', { emissive: '#8A7A20' }), 10, 8), R * 0.86, 1, s * 9.5), at(ball(2.2, blood, 6, 5), R * 1.05, 1, s * 9.5));
    else head.add(at(ball(5.2, white, 10, 8), R * 0.86, 1, s * 9.5), at(ball(3.4, dark, 8, 6), R * 0.99, 0.6, s * 9.8), at(box(2.4, 2.2, 8.5, hair), R * 0.93, 9.4, s * 9.8, { rx: s * 0.1 }));
  }
  if (undead) head.add(at(box(4, 7, 15, dark), R * 0.87, -13, 0), at(box(5, 2.4, 3, white), R * 0.9, -10.6, 3), at(box(5, 2.4, 3, white), R * 0.9, -15, -4), at(box(9, 3, 12, blood), R * 0.72, 17, -7, { rx: 0.4 }));
  else head.add(at(ball(2.6, m('#E9A98C'), 8, 6), R * 1.02, -5, 0), at(box(2, 2, r() < 0.5 ? 10 : 6, m('#A3402E')), R * 0.9, -13, 0));
  // 머리 모양과 모자
  const style = undead ? Math.floor(r() * 3) : Math.floor(r() * 11);
  const cap = (k = 1.08, cut = 0.52) => { const h = new THREE.Mesh(new THREE.SphereGeometry(R * k, 18, 12, 0, Math.PI * 2, 0, Math.PI * cut), hair); h.rotation.z = 0.34; return h; };
  if (style !== 1) head.add(cap());
  if (style === 0) for (let i = 0; i < 7; i++) head.add(at(cone(8, 21, hair, 6), Math.cos(i * 0.9) * 13 - 4, 25, Math.sin(i * 0.9) * 13, { rz: -Math.cos(i * 0.9) * 0.6, rx: Math.sin(i * 0.9) * 0.6 }));
  if (style === 2) head.add(at(ball(13, hair, 10, 8), -6, 34, 0));
  if (style === 3) head.add(at(new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 16, 12, Math.PI * 0.5, Math.PI, 0, Math.PI * 0.8), hair), -2, -2, 0, { ry: Math.PI / 2 }), at(box(18, 42, 46, hair), -18, -22, 0));
  if (style === 4) for (const s of [-1, 1]) head.add(at(ball(11, hair, 10, 8), -8, 12, s * 30), at(cone(9, 36, hair, 8), -10, -10, s * 34, { rx: Math.PI + s * 0.2 }));
  if (style === 5) head.add(at(cyl(28.5, 29, 15, accent, 18), -1, 17, 0), at(box(24, 3, 34, accent), 27, 12, 0));
  if (style === 6) head.add(at(cyl(44, 44, 3, accent, 22), 0, 15, 0), at(cyl(20, 26, 24, accent, 16), 0, 28, 0), at(cyl(26.5, 26.5, 6, dark, 16), 0, 19, 0));
  if (style === 7) head.add(at(new THREE.Mesh(new THREE.SphereGeometry(R * 1.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), accent), 0, 6, 0), at(ball(8, white, 8, 6), -4, 40, 0));
  if (style === 8) head.add(at(new THREE.Mesh(new THREE.TorusGeometry(R * 1.1, 3.6, 8, 22, Math.PI), dark), 0, 4, 0, { ry: Math.PI / 2 }), at(cyl(9, 9, 9, accent, 12), 0, -2, 30, { rx: Math.PI / 2 }), at(cyl(9, 9, 9, accent, 12), 0, -2, -30, { rx: Math.PI / 2 }));
  if (style === 9) for (const s of [-1, 1]) head.add(at(cone(9, 26, accent, 5), -2, 34, s * 15, { rx: s * 0.24 }));
  if (style === 10) for (let i = 0; i < 6; i++) head.add(at(box(9, 15, 5, accent), 13 - i * 7, 33 - Math.abs(i - 1.5) * 4, 0));
  if (!undead) {
    const face = Math.floor(r() * 7);
    if (face === 0) head.add(at(box(3, 9, 41, dark), R * 0.98, 1, 0), at(box(26, 2, 2, dark), 13, 3, 27), at(box(26, 2, 2, dark), 13, 3, -27));
    if (face === 1) for (const s of [-1, 1]) head.add(at(new THREE.Mesh(new THREE.TorusGeometry(8, 1.4, 6, 16), dark), R * 1.03, 0.5, s * 9.6, { ry: Math.PI / 2 }));
    if (face === 2) head.add(at(box(7, 5, 21, hair), R * 0.88, -9.6, 0));
    if (face === 3) head.add(at(box(12, 13, 34, white), R * 0.7, -13, 0));
  }
  // 팔: 어깨에서 아래로, 다리: 골반에서 아래로
  arm.forEach((g, i) => {
    g.add(at(cyl(6.4, 5.6, 21, top, 8), 0, -9, 0), at(cyl(5, 4.4, 19, outfit % 2 || undead ? skin : top, 8), 0, -27, 0), at(ball(6.4, skin, 8, 6), 0, -39, 0));
    if (undead && i === 0) g.add(at(box(8, 7, 8, blood), 0, -20, 0));
  });
  leg.forEach((g) => { g.add(at(cyl(8, 6.6, 42, outfit === 3 && !undead ? skin : pants, 9), 0, -19, 0), at(box(23, 9, 13, shoe), 4, -43.5, 0)); });
  const out = [body, head, ...arm, ...leg].map((g) => { fuse(g); return g.children[0].geometry; });
  cache.set(key, out);
  return out;
}

const HEAD_Y = 120, SHOULDER = 87, HIP = 48;
export class CitizenFigure {
  constructor(id, scene) {
    this.id = id;
    const [kind, seed] = id.split(':');
    this.kind = kind;
    this.seed = Number(seed) || 0;
    this.material = solidMaterial({ rim: 0.55 });
    this.root = new THREE.Group();
    const meshes = partsOf(kind, this.seed).map((g) => { const m = new THREE.Mesh(g, this.material); m.castShadow = m.receiveShadow = true; return m; });
    [this.body, this.head, this.armL, this.armR, this.legL, this.legR] = meshes;
    this.torso = new THREE.Group(); // 골반 위 전체가 함께 기운다
    this.torso.position.y = HIP;
    this.body.position.y = -HIP;
    this.head.position.y = HEAD_Y - HIP;
    this.armL.position.set(0, SHOULDER - HIP, -21); this.armR.position.set(0, SHOULDER - HIP, 21);
    this.legL.position.set(0, HIP, -9); this.legR.position.set(0, HIP, 9);
    this.torso.add(this.body, this.head, this.armL, this.armR);
    this.root.add(this.torso, this.legL, this.legR);
    this.phase = this.seed * 1.7;
    this.speed = 0;
    this.fall = 0;
    this.fig = { top: 158 };
    scene.add(this.root);
  }

  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; }
  dispose(scene) { scene.remove(this.root); this.material.dispose(); }
  get top() { return this.root.position.y + this.fig.top * this.root.scale.y; }

  update(pose, time, dt) {
    const { root, torso, head, armL, armR, legL, legR, material: m } = this, s = pose.scale ?? 1, undead = this.kind === 'zombie';
    if (dt > 0 && this.last) {
      const v = Math.hypot(pose.x - this.last.x, pose.y - this.last.y) / dt;
      if (v < 4000) this.speed += (v - this.speed) * (1 - Math.exp(-dt * 10));
    }
    this.last = { x: pose.x, y: pose.y };
    this.phase += dt * Math.min(17, this.speed / 26 + 0.001);
    const run = Math.min(1, this.speed / 260), swing = Math.sin(this.phase) * (0.25 + run * 0.75) * Math.min(1, this.speed / 60), t = time + this.seed;
    this.fall += ((pose.lying ? 1 : 0) - this.fall) * (dt > 0 ? 1 - Math.exp(-dt * 9) : 0);
    root.position.set(pose.x, (pose.h ?? 0) + Math.abs(Math.cos(this.phase)) * 4 * run + (pose.sit ? -HIP * 0.6 : 0) + this.fall * 14, pose.y);
    root.scale.setScalar(s);
    root.rotation.set(0, -(pose.aim ?? 0), this.fall * 1.5, 'YXZ');
    legL.rotation.z = pose.sit ? 1.5 : swing * 0.95; legR.rotation.z = pose.sit ? 1.5 : -swing * 0.95;
    torso.rotation.set(0, swing * 0.12, -(run * 0.13) - (undead ? 0.16 : 0));
    head.rotation.set(undead ? Math.sin(t * 1.7) * 0.22 : Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.5) * (run > 0.2 ? 0.05 : 0.28), (pose.pitch ?? 0) * 0.6);
    const held = pose.held?.visible ? pose.held : null;
    if (undead) { // 두 팔을 앞으로 뻗고 허우적댄다. 할퀼 때(pose.swipe 1→0) 크게 휘두른다
      const k = pose.swipe ?? 0;
      armL.rotation.set(0.12, 0, 1.35 + Math.sin(t * 5) * 0.14 + k * 1.3); armR.rotation.set(-0.12, 0, 1.2 + Math.sin(t * 5 + 2) * 0.16 - k * 0.9);
    } else if (held) { const up = 1.38 + (pose.pitch ?? 0); armR.rotation.set(-0.36, 0, up); armL.rotation.set(0.62, 0, up); } else if (pose.wave) { armR.rotation.set(-0.3, 0, 2.7 + Math.sin(t * 9) * 0.3); armL.rotation.set(0.1, 0, 0); } else if (pose.carry) { armL.rotation.set(0.2, 0, 1.1); armR.rotation.set(-0.2, 0, 1.1); } else { armL.rotation.set(0.1, 0, pose.sit ? 0.9 : -swing); armR.rotation.set(-0.1, 0, pose.sit ? 0.9 : swing); }
    m.opacity = pose.alpha ?? 1;
    m.transparent = m.opacity < 0.99;
    m.color.set(pose.shocked ? '#9FF2FF' : pose.lying ? '#B8BCC4' : '#FFFFFF');
    m.emissive.set(pose.hurt ? '#8A1410' : pose.shocked ? '#0E5A70' : '#000000');
    root.visible = m.opacity > 0.02;
    if (!held) return;
    held.scale.setScalar(1.3 * s);
    held.rotation.set(0, -(pose.aim ?? 0), pose.pitch ?? 0, 'YXZ');
    const c = Math.cos(pose.aim ?? 0), q = Math.sin(pose.aim ?? 0), fwd = 38 * s - (pose.kick ?? 0) * 5, side = 6 * s;
    held.position.set(pose.x + c * fwd - q * side, root.position.y + (SHOULDER - 4) * s + (pose.pitch ?? 0) * 30, pose.y + q * fwd + c * side);
    const items = held.userData.items;
    if (items.length > 1) for (const item of items) item.position.z = (item.userData.side * 17 * s) / held.scale.z;
  }
}
export const isCitizen = (id) => /^(citizen|zombie):/.test(id ?? '');

import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { fuse } from './assets3d.js';
import { surface } from './surfaces.js';
import { box, cyl, ball, cone, at } from './skins.js';
import { makePoster, makeSign } from './posters.js';

/**
 * 로비와 도시의 가구·소품(game/plan.js의 props). 앞은 +X, 바닥 가운데가 원점이다.
 * PROPS[kind](g, opts)는 그룹 g에 조각을 더한다.
 */
const rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const torus = (r, t, m, seg = 20, arc = Math.PI * 2) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, seg, arc), m);
const W = (c) => mat(c, { rough: 0.85, metal: 0.02 });
const M = (c, r = 0.35) => mat(c, { rough: r, metal: 0.8 });
const G = (c, e = c) => mat(c, { emissive: e, rough: 0.6 });
const wood = W('#9A6A3E'), darkWood = W('#5E3E26'), steel = M('#B9C0C9'), black = W('#1D1F24'), white = W('#F6F6F2');
const GOODS_COLORS = ['#E8503A', '#2F6FB4', '#F2C23A', '#3E8A4A', '#8A5CC0', '#F28CB0', '#F4F4F0', '#E08A2E', '#2FA6A0'];

export const PROPS = {
  shelf(g, o) { // 두 줄 진열대: 물건이 빼곡하다
    g.add(at(box(300, 10, 66, white), 0, 145, 0), at(box(300, 8, 60, white), 0, 92, 0), at(box(300, 12, 66, white), 0, 38, 0), at(box(292, 100, 5, W('#D9DEE4')), 0, 92, 0));
    for (const s of [-1, 1]) g.add(at(box(8, 146, 66, steel), s * 148, 73, 0));
    for (const [y, h] of [[46, 34], [97, 36]]) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const k = (o.seed ?? 0) * 9 + i + y, c = W(GOODS_COLORS[Math.floor(rnd(k + (s > 0 ? 40 : 0)) * 9)]); g.add(at(i % 3 === 1 ? cyl(9, 9, h * 0.9, c, 10) : box(22, h * (0.6 + rnd(k) * 0.4), 18, c), -128 + i * 32, y + h * 0.42, s * 18)); }
  },
  counter(g, o) {
    const w = o.wide ?? 340;
    g.add(at(box(w, 100, 72, wood), 0, 50, 0), at(box(w + 14, 9, 84, white), 0, 104, 0), at(box(w - 20, 60, 3, W('#C98A52')), 0, 54, 37), at(box(44, 30, 34, black), -w / 2 + 50, 122, 0), at(box(3, 22, 30, G('#9FE4FF', '#2F7A9A')), -w / 2 + 28, 134, 0, { rz: 0.3 }));
  },
  table(g, o) { const h = o.low ? 38 : 72, w = o.big ? 150 : 104, d = o.big ? 220 : 104; g.add(at(o.big ? box(w, 7, d, wood) : cyl(54, 54, 6, wood, 20), 0, h, 0)); if (o.big) for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(9, h, 9, darkWood), x * (w / 2 - 10), h / 2, z * (d / 2 - 10))); else g.add(at(cyl(6, 6, h, steel, 10), 0, h / 2, 0), at(cyl(30, 34, 5, steel, 16), 0, 3, 0)); },
  chair(g, o) { const c = W(o.color ?? (o.big ? '#2C2E36' : '#D98A4A')), k = o.big ? 1.25 : 1; g.add(at(box(52 * k, 9, 52 * k, c), 0, 46, 0), at(box(8, 56 * k, 52 * k, c), -24 * k, 46 + 30 * k, 0, { rz: 0.1 })); if (o.big) { g.add(at(cyl(6, 8, 40, steel, 10), 0, 22, 0), at(cyl(26, 28, 5, steel, 14), 0, 3, 0)); for (const s of [-1, 1]) g.add(at(box(46, 7, 9, black), 0, 72, s * 32)); } else for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(5, 44, 5, steel), x * 21, 22, z * 21)); },
  sofa(g, o) { const c = W(o.color ?? '#3E8A8A'), d = W(new THREE.Color(o.color ?? '#3E8A8A').multiplyScalar(0.8).getStyle()), w = o.wide ?? 220; g.add(at(box(88, 34, w, c), 0, 26, 0), at(box(26, 86, w, d), -40, 48, 0)); for (const s of [-1, 1]) g.add(at(box(90, 58, 22, d), 0, 34, s * (w / 2 - 6))); const n = Math.round(w / 100); for (let i = 0; i < n; i++) g.add(at(box(66, 14, w / n - 16, c), 8, 46, -w / 2 + (i + 0.5) * (w / n))); g.add(at(box(14, 34, 34, W('#F2C23A')), -18, 66, w / 2 - 40, { rz: 0.3 })); },
  tv(g, o) { const w = o.big ? 230 : 130; if (o.big) g.add(at(box(56, 76, 270, darkWood), -20, -52, 0)); g.add(at(box(8, w * 0.58, w, black), 0, w * 0.32, 0)); if (!o.home) g.add(at(box(2, w * 0.52, w * 0.94, G(['#3A8AE0', '#E0703A', '#4AB07A', '#9A5AE0'][Math.floor(rnd(o.seed ?? 1) * 4)])), 5, w * 0.32, 0)); },
  bed(g, o) { const c = W(o.color ?? '#2F6FB4'); g.add(at(box(224, 26, 124, wood), 0, 20, 0), at(box(214, 22, 116, white), 0, 42, 0), at(box(150, 10, 122, c), 30, 54, 0), at(box(12, 90, 128, darkWood), -112, 46, 0), at(box(44, 14, 90, W('#FDFDF8')), -76, 58, 0)); },
  fridge(g) { g.add(at(box(76, 206, 104, M('#DDE2E8')), 0, 103, 0), at(box(3, 2, 100, black), 39, 130, 0), at(box(6, 60, 6, steel), 42, 170, -38), at(box(6, 80, 6, steel), 42, 80, -38)); },
  stove(g) { g.add(at(box(78, 100, 116, M('#C9CED6')), 0, 50, 0), at(box(82, 6, 120, black), 0, 103, 0), at(box(4, 46, 90, black), 40, 46, 0)); for (const x of [-18, 18]) for (const z of [-28, 28]) g.add(at(torus(13, 2.4, G('#FF7A3A', '#A83A10'), 14), x, 107, z, { rx: Math.PI / 2 })); g.add(at(cyl(18, 18, 22, steel, 14), -18, 118, 28), at(box(70, 60, 110, steel), -8, 260, 0)); },
  sink(g) { g.add(at(box(76, 100, 146, white), 0, 50, 0), at(box(82, 7, 152, M('#C9B79A')), 0, 104, 0), at(box(46, 3, 70, black), 4, 108, 0), at(cyl(3, 3, 34, steel, 8), -26, 124, 0), at(box(26, 5, 6, steel), -14, 140, 0), at(box(40, 90, 150, white), -18, 250, 0)); },
  oven(g) { g.add(at(box(84, 168, 126, M('#A9B0BA')), 0, 84, 0)); for (const y of [40, 88, 136]) g.add(at(box(4, 34, 100, G('#FFB05A', '#8A4A10')), 43, y, 0), at(box(7, 5, 104, black), 45, y + 22, 0)); },
  rug(g) { g.add(at(cyl(210, 210, 3, W('#A8485A'), 34), 0, 2, 0), at(cyl(170, 170, 4, W('#F0DDBF'), 34), 0, 2, 0), at(cyl(120, 120, 5, W('#4A6C9C'), 34), 0, 2, 0)); },
  plant(g, o) { const k = o.big ? 1.6 : 1; g.add(at(cyl(26 * k, 19 * k, 44 * k, W('#C9713A'), 14), 0, 22 * k, 0)); for (let i = 0; i < 9; i++) { const a = i * 0.7; g.add(at(cone(9 * k, 78 * k, W(i % 2 ? '#3E8A4A' : '#58A85A'), 5), Math.cos(a) * 16 * k, 78 * k, Math.sin(a) * 16 * k, { rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 })); } },
  lampstand(g) { g.add(at(cyl(24, 26, 5, black, 16), 0, 3, 0), at(cyl(3, 3, 160, steel, 8), 0, 80, 0), at(cyl(20, 34, 40, G('#FFE9B8', '#C99A40'), 16), 0, 176, 0)); },
  rack(g, o) { for (const s of [-1, 1]) g.add(at(box(6, 146, 6, steel), s * 112, 73, 0), at(box(6, 5, 54, steel), s * 112, 3, 0)); g.add(at(box(230, 5, 5, steel), 0, 146, 0)); for (let i = 0; i < 11; i++) { const c = W(GOODS_COLORS[Math.floor(rnd((o.seed ?? 0) * 5 + i) * 9)]); g.add(at(box(9, 60 + rnd(i) * 26, 40, c), -100 + i * 20, 102, 0), at(box(9, 24, 58, c), -100 + i * 20, 126, 0)); } },
  bookcase(g, o) { g.add(at(box(330, 214, 6, darkWood), 0, 107, 0)); for (const s of [-1, 1]) g.add(at(box(8, 214, 58, darkWood), s * 164, 107, 0)); for (let r = 0; r < 5; r++) { g.add(at(box(330, 6, 58, darkWood), 0, 6 + r * 42, 0)); if (r < 5) for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const k = r * 40 + i + (o.seed ?? 0) * 13 + (s > 0 ? 300 : 0); g.add(at(box(10 + rnd(k) * 8, 24 + rnd(k + 5) * 10, 20, W(GOODS_COLORS[Math.floor(rnd(k + 9) * 9)])), -148 + i * 21, 24 + r * 42, s * 15)); } } },
  mirror(g) { g.add(at(box(6, 190, 96, darkWood), 0, 110, 0), at(box(3, 178, 84, mat('#CFE4F0', { rough: 0.05, metal: 0.9 })), 4, 110, 0)); },
  arcade(g, o) { const c = GOODS_COLORS[Math.floor(rnd(o.seed ?? 1) * 6)]; g.add(at(box(70, 180, 84, W(c)), -6, 90, 0), at(box(40, 12, 80, black), 40, 92, 0, { rz: -0.15 }), at(box(5, 56, 68, G(['#58E0FF', '#FF6AC0', '#A8FF6A'][Math.floor(rnd((o.seed ?? 1) + 4) * 3)])), 30, 132, 0, { rz: 0.16 }), at(box(20, 24, 80, G('#FFE27A', '#B88A10')), 26, 176, 0), at(cyl(2.5, 2.5, 18, steel, 6), 42, 106, -18), at(ball(5, W('#E02A2A')), 42, 116, -18)); for (let i = 0; i < 3; i++) g.add(at(cyl(4, 4, 4, W(GOODS_COLORS[i]), 8), 44, 100, 6 + i * 11)); },
  treadmill(g) { g.add(at(box(166, 14, 66, black), 0, 12, 0), at(box(150, 3, 48, W('#3A3E46')), -4, 20, 0), at(box(8, 24, 60, G('#58E0FF', '#1E6A80')), 78, 124, 0, { rz: 0.4 })); for (const s of [-1, 1]) g.add(at(box(8, 112, 8, steel), 72, 66, s * 32), at(box(60, 6, 6, steel), 46, 96, s * 32)); },
  weights(g) { g.add(at(box(130, 16, 40, W('#8A2E2E')), 0, 46, 0), at(cyl(4, 4, 190, steel, 8), -46, 96, 0, { rx: Math.PI / 2 })); for (const s of [-1, 1]) g.add(at(cyl(28, 28, 12, black, 18), -46, 96, s * 80, { rx: Math.PI / 2 }), at(cyl(22, 22, 12, W('#C8453A'), 18), -46, 96, s * 66, { rx: Math.PI / 2 }), at(box(8, 96, 8, steel), -46, 48, s * 46)); },
  vault(g) { g.add(at(box(40, 280, 280, M('#8A93A0')), 0, 140, 0), at(cyl(110, 110, 26, steel, 28), 26, 140, 0, { rz: Math.PI / 2 }), at(torus(40, 6, M('#E0B02E')), 44, 140, 0, { ry: Math.PI / 2 })); for (let i = 0; i < 8; i++) g.add(at(ball(9, black), 40, 140 + Math.sin(i * 0.785) * 92, Math.cos(i * 0.785) * 92)); },
  piano(g) { // 그랜드 피아노
    const s = new THREE.Shape(); s.moveTo(-60, -76); s.lineTo(-60, 76); s.lineTo(20, 76); s.quadraticCurveTo(40, 20, 84, 6); s.quadraticCurveTo(110, -40, 70, -76); s.closePath();
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 26, bevelEnabled: false }), mat('#121216', { rough: 0.12, metal: 0.3 })); g.add(at(b, 0, 96, 0, { rx: Math.PI / 2 }));
    const lid = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }), mat('#121216', { rough: 0.12, metal: 0.3 })); g.add(at(lid, 0, 142, -22, { rx: Math.PI / 2 - 0.55 }));
    g.add(at(box(30, 8, 150, white), -74, 84, 0), at(box(34, 12, 156, black), -74, 76, 0)); for (let i = 0; i < 20; i++) if (i % 7 !== 2 && i % 7 !== 6) g.add(at(box(17, 5, 4, black), -68, 89, -70 + i * 7.3));
    for (const [x, z] of [[-50, -60], [-50, 60], [64, -50]]) g.add(at(cyl(5, 6, 72, black, 8), x, 36, z)); g.add(at(box(40, 12, 80, W('#7A2E3E')), -130, 48, 0), at(box(34, 44, 70, black), -130, 22, 0), at(box(3, 34, 60, white), -40, 122, 0, { rz: 0.25 }));
  },
  screen(g) { g.add(at(box(10, 250, 520, white), 0, 0, 0), at(box(4, 236, 500, G('#8FB4E0', '#3A5C8C')), 6, 0, 0), at(ball(40, G('#FFE27A', '#B88A10')), -20, 30, 90), at(box(5, 60, 500, G('#2F6A3E', '#1A3E22')), 7, -88, 0)); },
  elevator(g) { g.add(at(box(14, 270, 190, M('#C9B27A')), 0, 135, 0)); for (const s of [-1, 1]) g.add(at(box(6, 244, 78, M('#DDE2E8', 0.15)), 8, 124, s * 40)); g.add(at(box(8, 26, 60, G('#FFB05A', '#A85A10')), 8, 284, 0)); },
  flowerpot(g, o) { g.add(at(box(70, 36, 70, wood), 0, 18, 0)); for (let i = 0; i < 9; i++) { const x = -22 + (i % 3) * 22, z = -22 + Math.floor(i / 3) * 22, h = 26 + rnd(i + (o.seed ?? 0)) * 20; g.add(at(cyl(1.4, 1.4, h, W('#3E8A4A'), 5), x, 36 + h / 2, z), at(ball(8, W(['#E8503A', '#F2C23A', '#F28CB0', '#F6F6F2', '#8A5CC0'][Math.floor(rnd((o.seed ?? 0) * 3 + Math.floor(i / 3)) * 5)]), 8, 6), x, 40 + h, z)); } },
  fountain(g, o) { const R = o.big ? 210 : 130, st = surface('concrete', '#E4DED2'), water = mat('#7FD0F0', { rough: 0.1, metal: 0.3, emissive: '#123E50' }); g.add(at(cyl(R, R * 1.05, 50, st, 32), 0, 25, 0), at(cyl(R * 0.9, R * 0.9, 4, water, 32), 0, 51, 0), at(cyl(R * 0.12, R * 0.18, 170, st, 14), 0, 85, 0), at(cyl(R * 0.44, R * 0.2, 24, st, 22), 0, 130, 0), at(cyl(R * 0.4, R * 0.4, 4, water, 22), 0, 143, 0)); for (let i = 0; i < 10; i++) { const a = i * 0.628; g.add(at(cone(4, 86, mat('#DDF4FF', { rough: 0.1, emissive: '#3A6A7A' }), 5), Math.cos(a) * R * 0.42, 100, Math.sin(a) * R * 0.42, { rz: -Math.cos(a) * 0.35, rx: Math.sin(a) * 0.35 })); } g.add(at(ball(R * 0.12, M('#E0B02E')), 0, 186, 0)); },
  bench(g) { for (let i = 0; i < 4; i++) g.add(at(box(11, 6, 168, wood), -20 + i * 14, 45, 0)); for (let i = 0; i < 3; i++) g.add(at(box(6, 11, 168, wood), -30 - i * 3, 60 + i * 15, 0)); for (const s of [-1, 1]) g.add(at(box(52, 6, 7, black), -2, 40, s * 66), at(box(7, 42, 7, black), 18, 20, s * 66), at(box(7, 94, 7, black), -28, 47, s * 66, { rz: 0.1 })); },
  vending(g, o) { const c = (o.seed ?? 1) > 0 ? '#C8302A' : '#2F6FB4'; g.add(at(box(80, 190, 90, W(c)), 0, 95, 0), at(box(3, 104, 62, G('#DDF2FF', '#4A6A80')), 41, 124, -8), at(box(3, 26, 60, black), 41, 34, -8), at(box(4, 40, 10, black), 41, 110, 34)); for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) g.add(at(cyl(4.5, 4.5, 22, W(GOODS_COLORS[(r * 5 + i) % 9]), 8), 44, 92 + r * 32, -32 + i * 12)); },
  hydrant(g) { const c = W('#D42A22'); g.add(at(cyl(14, 16, 54, c, 12), 0, 27, 0), at(ball(14, c), 0, 56, 0), at(cyl(7, 7, 46, c, 10), 0, 38, 0, { rx: Math.PI / 2 }), at(cyl(4, 4, 14, M('#E0B02E')), 0, 70, 0)); },
  trash(g) { g.add(at(cyl(20, 17, 66, W('#3E6A5A'), 14), 0, 33, 0), at(cyl(22, 22, 8, black, 14), 0, 68, 0)); },
  mailbox(g) { g.add(at(box(8, 76, 8, darkWood), 0, 38, 0), at(box(44, 26, 24, W('#C8453A')), 0, 86, 0), at(box(3, 18, 8, W('#F2C23A')), 10, 104, 14)); },
  swing(g) { const c = W('#E8503A'); for (const s of [-1, 1]) for (const k of [-1, 1]) g.add(at(cyl(5, 5, 250, c, 8), k * 44, 116, s * 150, { rz: k * 0.36 })); g.add(at(cyl(6, 6, 310, c, 8), 0, 232, 0, { rx: Math.PI / 2 })); for (const z of [-70, 70]) g.add(at(box(26, 5, 56, wood), 0, 50, z), at(cyl(1.2, 1.2, 180, steel, 5), 0, 140, z - 24), at(cyl(1.2, 1.2, 180, steel, 5), 0, 140, z + 24)); },
  slide(g) { g.add(at(box(200, 8, 66, W('#F2C23A')), 60, 70, 0, { rz: -0.72 }), at(box(60, 8, 70, W('#2F6FB4')), -40, 138, 0)); for (const s of [-1, 1]) g.add(at(box(200, 20, 5, W('#E8503A')), 60, 80, s * 34, { rz: -0.72 }), at(box(7, 170, 7, W('#2F6FB4')), -66, 85, s * 30)); for (let i = 0; i < 6; i++) g.add(at(box(6, 6, 60, steel), -68, 18 + i * 22, 0)); },
  carousel(g) { g.add(at(cyl(210, 220, 26, W('#E8D8B0'), 28), 0, 13, 0), at(cyl(20, 24, 250, W('#F28CB0'), 14), 0, 140, 0), at(cone(236, 110, W('#C8453A'), 12), 0, 312, 0), at(cyl(236, 236, 22, W('#F2C23A'), 28), 0, 250, 0), at(ball(16, M('#E0B02E')), 0, 372, 0)); for (let i = 0; i < 8; i++) { const a = i * 0.785, x = Math.cos(a) * 160, z = Math.sin(a) * 160, y = 80 + (i % 2) * 24, c = W(GOODS_COLORS[i]); g.add(at(cyl(3, 3, 230, M('#E0B02E')), x, 140, z), at(box(70, 26, 24, c), x, y, z, { ry: -a - Math.PI / 2 }), at(box(16, 40, 16, c), x + Math.sin(a) * 36, y + 26, z - Math.cos(a) * 36, { ry: -a - Math.PI / 2 })); } },
  sunbed(g) { g.add(at(box(120, 10, 62, W('#F6F6F2')), 20, 30, 0), at(box(64, 10, 62, W('#5FB6C9')), -60, 48, 0, { rz: -0.6 })); for (const x of [-30, 70]) for (const s of [-1, 1]) g.add(at(box(6, 28, 6, wood), x, 14, s * 26)); },
  parasol(g) { g.add(at(cyl(4, 4, 220, white, 8), 0, 110, 0)); for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(130, 50, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4), mat(i % 2 ? '#E8503A' : '#F6F6F2', { rough: 0.9, side: THREE.DoubleSide })); g.add(at(s, 0, 220, 0)); } },
  divingboard(g) { g.add(at(box(200, 7, 56, W('#5FB6C9')), 40, 62, 0), at(box(60, 58, 50, white), -36, 29, 0)); },
  bell(g) { g.add(at(cone(190, 160, W('#7A2A22'), 4), 0, 330, 0, { ry: Math.PI / 4 }), at(cyl(26, 50, 70, M('#E0B02E'), 16), 0, 130, 0)); for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(22, 250, 22, W('#E08070')), x * 130, 125, z * 130)); },
  pole(g) { g.add(at(cyl(6, 6, 480, M('#E0B02E', 0.15), 12), 0, 240, 0), at(cyl(60, 60, 8, black, 20), 0, 6, 0)); },
  column(g, o) { const H = o.tall ?? 400; g.add(at(cyl(48, 52, H - 60, surface('marble', '#EDE8F4'), 20), 0, H / 2, 0), at(box(118, 34, 118, white), 0, 17, 0), at(box(118, 34, 118, white), 0, H - 17, 0)); },
  gable(g, o) { // 박공지붕
    const s = new THREE.Shape(); s.moveTo(-o.d / 2, 0); s.lineTo(o.d / 2, 0); s.lineTo(0, o.d * 0.36); s.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: o.w, bevelEnabled: false }), W(o.color)); m.geometry.translate(0, 0, -o.w / 2); g.add(at(m, 0, 0, 0, { ry: Math.PI / 2 }));
    for (let i = 1; i < 6; i++) for (const k of [-1, 1]) g.add(at(box(o.w + 6, 4, 7, W(new THREE.Color(o.color).multiplyScalar(0.7).getStyle())), 0, o.d * 0.36 * (i / 6) + 2, k * (o.d / 2) * (1 - i / 6)));
    g.add(at(box(60, 120, 60, W('#A8574A')), o.w * 0.28, o.d * 0.3, o.d * 0.16), at(box(74, 14, 74, white), o.w * 0.28, o.d * 0.3 + 64, o.d * 0.16));
  },
  controltower(g) { g.add(at(cyl(90, 130, 1200, surface('concrete', '#E6EAEE'), 18), 0, 600, 0), at(cyl(210, 120, 90, white, 18), 0, 1240, 0), at(cyl(230, 205, 130, mat('#1A2A3A', { rough: 0.08, metal: 0.6 }), 18), 0, 1350, 0), at(cyl(240, 240, 26, W('#C8453A'), 18), 0, 1428, 0), at(cyl(6, 8, 240, steel, 8), 0, 1560, 0), at(ball(14, G('#FF4038', '#C01810')), 0, 1684, 0)); },
  plane(g, o) { // 여객기: 앞은 +X
    const w = mat('#F6F8FA', { rough: 0.3, metal: 0.2 }), c = mat(o.color, { rough: 0.4 }), glass = mat('#16202C', { rough: 0.1, metal: 0.6 });
    g.add(at(cyl(90, 90, 720, w, 22), 0, 210, 0, { rz: Math.PI / 2 }), at(ball(90, w, 22, 16), 360, 210, 0), at(cone(90, 260, w, 22), -490, 224, 0, { rz: Math.PI / 2 }), at(box(700, 12, 184, c), 0, 196, 0), at(box(40, 22, 120, glass), 424, 236, 0, { rz: -0.5 }));
    for (const s of [-1, 1]) { const wing = box(170, 12, 420, w); g.add(at(wing, -30, 176, s * 270, { ry: s * 0.42 }), at(cyl(36, 32, 120, c, 16), 46, 140, s * 220, { rz: Math.PI / 2 }), at(box(80, 8, 170, w), -540, 240, s * 100, { ry: s * 0.4 }), at(cyl(22, 22, 14, black, 12), -40, 24, s * 80, { rx: Math.PI / 2 }), at(box(8, 90, 8, steel), -40, 80, s * 80)); for (let i = 0; i < 15; i++) g.add(at(box(18, 22, 4, glass), -300 + i * 42, 234, s * 88)); }
    g.add(at(box(130, 190, 12, c), -560, 360, 0, { rz: -0.3 }), at(cyl(18, 18, 14, black, 12), 300, 18, 0, { rx: Math.PI / 2 }), at(box(8, 90, 8, steel), 300, 70, 0));
  },
  statue(g, o) { // 총을 치켜든 석상(받침대 포함)
    const st = surface('stone', '#D8D2C4'), s2 = surface('concrete', '#CFC8B8'), k = o.k ?? 1;
    g.add(at(box(160 * k, 90 * k, 160 * k, st), 0, 45 * k, 0), at(box(184 * k, 14 * k, 184 * k, s2), 0, 92 * k, 0));
    const b = new THREE.Group();
    b.add(at(cyl(34, 40, 96, s2, 14), 0, 172, 0), at(ball(34, s2, 18, 14), 0, 262, 0), at(cyl(48, 48, 6, s2, 20), 0, 282, 0), at(cyl(24, 30, 30, s2, 14), 0, 298, 0), at(cyl(14, 14, 24, s2, 10), 0, 228, 0));
    for (const s of [-1, 1]) b.add(at(cyl(15, 13, 100, s2, 10), s < 0 ? 12 : -8, 80, s * 18, { rz: s * 0.1 }), at(box(44, 16, 24, s2), s < 0 ? 20 : -4, 36, s * 18));
    b.add(at(cyl(12, 10, 86, s2, 10), 30, 228, 30, { rz: -0.9 }), at(cyl(12, 10, 80, s2, 10), 34, 190, -26, { rz: -1.25 }), at(cone(46, 120, s2, 12), -16, 150, 0));
    // 하늘로 겨눈 소총
    const gun = new THREE.Group(); gun.add(at(box(120, 16, 11, s2), 0, 0, 0), at(cyl(4, 4, 90, s2, 8), 96, 3, 0, { rz: Math.PI / 2 }), at(box(13, 40, 9, s2), 8, -24, 0, { rz: 0.2 }), at(box(50, 22, 10, s2), -74, -7, 0), at(box(11, 26, 9, s2), -28, -20, 0, { rz: -0.3 }), at(cyl(6, 6, 40, s2, 8), 6, 16, 0, { rz: Math.PI / 2 }));
    b.add(at(gun, 74, 246, 14, { rz: 0.75 }));
    b.scale.setScalar(k * 1.02); b.position.y = 78 * k; g.add(b);
  },
};

/** 소품 하나 */
export function makeProp(q) { const g = new THREE.Group(); PROPS[q.kind]?.(g, q); g.position.set(q.x, q.z ?? 0, q.y); g.rotation.y = -(q.turn ?? 0); return g; }

/** 손에 들거나 진열하는 물건(game/plan.js ITEMS). 밑면이 원점 */
const ITEM_SHAPES = {
  burger(g) { const bun = W('#D9934A'); g.add(at(cyl(15, 14, 7, bun, 16), 0, 4, 0), at(cyl(17, 17, 3, W('#5AA84A'), 12), 0, 9, 0), at(cyl(15, 15, 6, W('#5E3620'), 16), 0, 13, 0), at(cyl(16, 16, 2, W('#F2C23A'), 4), 0, 17, 0)); const t = ball(16, bun, 16, 8); t.scale.y = 0.7; g.add(at(t, 0, 19, 0)); },
  pizza(g) { g.add(at(cyl(20, 20, 4, W('#D9A05A'), 20), 0, 2, 0), at(cyl(17, 17, 5, W('#F2C95A'), 20), 0, 3, 0)); for (let i = 0; i < 6; i++) g.add(at(cyl(4, 4, 2, W('#C8382A'), 8), Math.cos(i * 1.05) * 10, 6, Math.sin(i * 1.05) * 10)); },
  hotdog(g) { g.add(at(box(36, 9, 16, W('#D9934A')), 0, 5, 0), at(cyl(5, 5, 42, W('#B5402A'), 10), 0, 11, 0, { rz: Math.PI / 2 }), at(box(34, 2, 3, W('#F2C23A')), 0, 16, 0)); },
  sandwich(g) { for (const [y, c, h] of [[3, '#F2E2BC', 6], [8, '#5AA84A', 3], [11, '#F28C7A', 4], [16, '#F2E2BC', 6]]) g.add(at(cyl(19, 19, h, W(c), 3), 0, y, 0)); },
  ramen(g) { g.add(at(cyl(19, 12, 16, W('#C8382A'), 18), 0, 8, 0), at(cyl(17, 17, 2, W('#E8A84A'), 18), 0, 16, 0), at(ball(6, W('#FFF6DC')), 6, 17, 0), at(box(40, 2, 2, wood), 0, 20, 6, { ry: 0.3 }), at(box(40, 2, 2, wood), 0, 20, 10, { ry: 0.3 })); },
  sushi(g) { g.add(at(box(40, 3, 22, darkWood), 0, 2, 0)); for (const [x, c] of [[-13, '#F2805A'], [0, '#E8503A'], [13, '#F2C95A']]) g.add(at(box(9, 7, 16, white), x, 7, 0), at(box(10, 4, 18, W(c)), x, 12, 0)); },
  fish(g) { g.add(at(cyl(24, 22, 3, white, 18), 0, 2, 0)); const b = ball(10, W('#D98A4A'), 14, 8); b.scale.set(1.6, 0.5, 0.8); g.add(at(b, 2, 7, 0), at(cone(8, 12, W('#B5702E'), 4), -17, 7, 0, { rz: -Math.PI / 2 }), at(ball(1.6, black, 6, 4), 12, 9, 4)); for (const x of [-4, 2, 8]) g.add(at(box(1.6, 1, 13, darkWood), x, 12, 0, { ry: 0.4 })); g.add(at(cyl(5, 5, 2, W('#F2DC4A'), 12), 6, 5, 15)); },
  apple(g) { g.add(at(ball(12, W('#D9302A'), 14, 10), 0, 11, 0), at(cyl(1, 1, 8, darkWood, 5), 0, 25, 0), at(ball(4, W('#5AA84A'), 6, 4), 4, 26, 0)); },
  banana(g) { for (const s of [-1, 0, 1]) g.add(at(torus(16, 4, W('#F2CE3A'), 10, 2.2), 0, 18, s * 7, { rz: 3.6 })); },
  bread(g) { const b = cyl(9, 9, 36, W('#C9803A'), 12); g.add(at(b, 0, 9, 0, { rz: Math.PI / 2 })); for (const s of [-1, 1]) g.add(at(ball(9, W('#C9803A')), s * 18, 9, 0)); for (const x of [-10, 0, 10]) g.add(at(box(3, 2, 14, W('#F0D8A8')), x, 18, 0, { ry: 0.4 })); },
  donut(g) { g.add(at(torus(12, 6.5, W('#D9A05A')), 0, 7, 0, { rx: Math.PI / 2 }), at(torus(12, 5.6, W('#F28CB0')), 0, 9.5, 0, { rx: Math.PI / 2 })); },
  cake(g) { g.add(at(cyl(17, 17, 16, W('#FFF4E4'), 20), 0, 8, 0), at(cyl(17.5, 17.5, 4, W('#F28CB0'), 20), 0, 16, 0), at(ball(4.5, W('#D9302A')), 0, 21, 0)); },
  icecream(g) { g.add(at(cone(9, 26, W('#D9A05A'), 10), 0, 13, 0, { rx: Math.PI }), at(ball(11, W('#FFB6CC')), 0, 31, 0), at(ball(8, W('#FFF6E4')), 0, 43, 0)); },
  water(g) { g.add(at(cyl(7, 7, 30, mat('#8FD4F6', { rough: 0.1 }), 12), 0, 15, 0), at(cyl(7.4, 7.4, 10, W('#2F6FB4'), 12), 0, 16, 0), at(cyl(4, 4, 7, white, 10), 0, 34, 0)); },
  cola(g) { g.add(at(cyl(9, 9, 28, W('#D42A22'), 14), 0, 14, 0), at(cyl(9.3, 9.3, 5, white, 14), 0, 15, 0), at(cyl(8, 8, 2, steel, 14), 0, 29, 0)); },
  juice(g) { g.add(at(cyl(9, 7, 28, W('#F29A2E'), 14), 0, 14, 0), at(cyl(1.4, 1.4, 22, W('#5AA84A'), 6), 3, 34, 0, { rz: -0.2 }), at(cyl(8, 8, 3, W('#F2C23A'), 10), 6, 29, 0, { rz: 1.2 })); },
  milk(g) { g.add(at(box(17, 26, 17, white), 0, 13, 0), at(box(17.4, 9, 17.4, W('#5A9AE0')), 0, 11, 0), at(box(17, 8, 5, white), 0, 30, 0)); },
  coffee(g) { g.add(at(cyl(9, 7, 24, white, 14), 0, 12, 0), at(cyl(9.4, 8.4, 11, W('#8A5A36'), 14), 0, 13, 0), at(cyl(9.8, 9.8, 3, darkWood, 14), 0, 25, 0)); },
  bubbletea(g) { g.add(at(cyl(10, 8, 28, W('#D9B08A'), 14), 0, 14, 0), at(cyl(8.6, 8.2, 7, black, 12), 0, 4.5, 0), at(cyl(10.4, 10.4, 2, white, 14), 0, 29, 0), at(cyl(2, 2, 26, W('#F28CB0'), 8), 2, 38, 0)); },
  teddy(g) { const c = W('#B07A46'); g.add(at(ball(13, c), 0, 13, 0), at(ball(10, c), 0, 32, 0), at(ball(4, W('#E8C89A')), 8, 30, 0), at(ball(2, black), 12, 31, 0)); for (const s of [-1, 1]) g.add(at(ball(4, c), 0, 41, s * 7), at(ball(5, c), 6, 18, s * 13), at(ball(6, c), 8, 4, s * 9)); },
  ball(g) { g.add(at(ball(15, white, 18, 14), 0, 15, 0)); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 4.5, r = Math.sqrt(1 - y * y); g.add(at(ball(5, black, 6, 5), Math.cos(a) * r * 11, 15 + y * 11, Math.sin(a) * r * 11)); } },
  flowers(g) { g.add(at(cone(10, 30, W('#F6E6C8'), 10), 0, 15, 0, { rx: Math.PI })); for (let i = 0; i < 7; i++) g.add(at(ball(6, W(['#E8503A', '#F28CB0', '#F2C23A'][i % 3])), Math.cos(i) * 8, 34 + (i % 2) * 5, Math.sin(i) * 8)); },
  book(g) { g.add(at(box(26, 7, 20, W('#2F6FB4')), 0, 4, 0), at(box(24, 5, 21, white), 1, 4, 0), at(box(24, 6, 18, W('#C8453A')), 0, 11, 0, { ry: 0.3 })); },
  balloon(g) { g.add(at(cyl(0.6, 0.6, 44, white, 4), 0, 22, 0), at(ball(14, mat('#E8302A', { rough: 0.2 })), 0, 56, 0), at(ball(11, mat('#2F8FE0', { rough: 0.2 })), 9, 46, 8)); },
  guitar(g) { const c = mat('#C9702A', { rough: 0.3 }); g.add(at(cyl(15, 15, 7, c, 18), 0, 15, 0, { rx: Math.PI / 2 }), at(cyl(11, 11, 7, c, 18), 0, 33, 0, { rx: Math.PI / 2 }), at(box(5, 48, 4, darkWood), 0, 62, 0), at(cyl(5, 5, 8, black, 12), 0, 26, 0, { rx: Math.PI / 2 }), at(box(8, 12, 4, black), 0, 90, 0)); },
  gift(g) { g.add(at(box(28, 24, 28, W('#8A5CC0')), 0, 12, 0), at(box(6, 25, 29, W('#F2C23A')), 0, 12, 0), at(box(29, 25, 6, W('#F2C23A')), 0, 12, 0), at(torus(5, 2, W('#F2C23A'), 10), 5, 28, 0), at(torus(5, 2, W('#F2C23A'), 10), -5, 28, 0)); },
  umbrella(g) { g.add(at(cone(9, 50, W('#2F6FB4'), 10), 0, 34, 0), at(cyl(1.6, 1.6, 70, darkWood, 6), 0, 35, 0)); },
  robot(g) { const c = M('#9AA6B4'); g.add(at(box(20, 20, 16, c), 0, 20, 0), at(box(16, 13, 14, c), 0, 38, 0), at(box(2, 4, 10, G('#58E0FF')), 9, 39, 0), at(cyl(1, 1, 9, steel, 5), 0, 48, 0), at(ball(2.5, G('#FF4038', '#C01810')), 0, 53, 0)); for (const s of [-1, 1]) g.add(at(box(6, 16, 5, W('#E8503A')), 0, 20, s * 12), at(box(8, 11, 6, W('#2F6FB4')), 0, 5, s * 5)); },
  hat(g) { g.add(at(cyl(24, 24, 2, W('#E8CB82'), 20), 0, 2, 0), at(cyl(11, 13, 13, W('#E8CB82'), 16), 0, 8, 0), at(cyl(13.4, 13.4, 4, W('#C8453A'), 16), 0, 5, 0)); },
};
const itemCache = new Map();
/** 물건 하나의 합친 도형(SOLID 재질용) */
export function itemGeometry(id) {
  if (!itemCache.has(id)) { const g = new THREE.Group(); (ITEM_SHAPES[id] ?? ITEM_SHAPES.gift)(g); fuse(g); itemCache.set(id, g.children[0].geometry); }
  return itemCache.get(id);
}
export { makePoster, makeSign };

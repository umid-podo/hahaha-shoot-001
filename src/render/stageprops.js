import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { surface } from './surfaces.js';
import { box, cyl, ball, cone, at } from './skins.js';
import { PROPS } from './props.js';

/** 리조트와 댐의 소품. 쓰는 법은 props.js와 같다(앞은 +X, 바닥 가운데가 원점) */
const rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const W = (c) => mat(c, { rough: 0.85, metal: 0.02 }), M = (c, r = 0.4) => mat(c, { rough: r, metal: 0.7 }), G = (c, e) => mat(c, { emissive: e, rough: 0.6 });
const white = W('#F4F1EA'), black = W('#1D1F24'), steel = M('#AEB6BE'), wood = W('#9A6A3E'), gold = M('#D9A93A', 0.3), yellow = W('#F2BE1E'), thatch = W('#C9A262');
const torus = (r, t, m, seg = 24) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, seg), m);

Object.assign(PROPS, {
  stool(g) { g.add(at(cyl(20, 20, 7, W('#2F8F96'), 14), 0, 56, 0), at(cyl(4, 4, 54, steel, 8), 0, 28, 0), at(cyl(18, 20, 4, steel, 14), 0, 2, 0)); },
  poolbar(g) { // 둥근 바와 짚 지붕
    g.add(at(cyl(150, 142, 96, wood, 24), 0, 48, 0), at(cyl(168, 168, 10, white, 24), 0, 102, 0), at(cyl(26, 26, 300, wood, 10), 0, 150, 0));
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; g.add(at(cyl(8, 8, 260, wood, 8), Math.cos(a) * 176, 130, Math.sin(a) * 176)); }
    for (const [r, y, h] of [[290, 300, 110], [210, 352, 100], [120, 402, 96]]) g.add(at(cone(r, h, thatch, 18), 0, y, 0));
    for (let i = 0; i < 12; i++) { const a = i * 0.52; g.add(at(cyl(6, 6, 26, W(['#E8503A', '#3E8A4A', '#F2C23A', '#5A9AE0'][i % 4]), 8), Math.cos(a) * 62, 122, Math.sin(a) * 62)); } g.add(at(cyl(80, 80, 8, wood, 18), 0, 106, 0));
  },
  slideroof(g, o) { for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(at(cyl(6, 6, 190, white, 8), a * 130, 95, b * 130)); g.add(at(cone(230, 110, W(o.color), 4), 0, 240, 0, { ry: Math.PI / 4 }), at(ball(16, gold), 0, 300, 0)); },
  drape(g, o) { const c = W(o.color); for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(at(cyl(9, 22, 230, c, 8), a * 130, 130, b * 102)); for (const b of [-1, 1]) g.add(at(box(320, 26, 5, c), 0, 246, b * 130)); g.add(at(box(330, 8, 270, W('#FFFFFF')), 0, 289, 0)); },
  chandelier(g) { const bulb = G('#FFE9B8', '#FFC860'); g.add(at(cyl(3, 3, 60, gold, 6), 0, -30, 0)); for (const [r, y, n] of [[120, -80, 14], [74, -56, 9]]) { g.add(at(torus(r, 5, gold), 0, y, 0, { rx: Math.PI / 2 })); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; g.add(at(ball(9, bulb, 8, 6), Math.cos(a) * r, y + 12, Math.sin(a) * r)); } } },
  // ── 댐 ──
  turbine(g) { // 발전기: 둥근 통과 돌아가는 축 덮개
    const c = W('#2F7F8C'); g.add(at(cyl(190, 200, 40, surface('concrete', '#B9BCBC'), 28), 0, 20, 0), at(cyl(160, 160, 130, c, 28), 0, 105, 0), at(cyl(166, 166, 12, yellow, 28), 0, 160, 0), at(cyl(120, 150, 34, M('#8FA0A6'), 28), 0, 186, 0), at(cyl(44, 52, 40, steel, 18), 0, 214, 0), at(ball(20, W('#C8322A')), 0, 236, 0));
    for (let i = 0; i < 10; i++) { const a = i * 0.628; g.add(at(box(14, 110, 34, W('#256873')), Math.cos(a) * 162, 100, Math.sin(a) * 162, { ry: -a })); }
    for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.add(at(cyl(4, 4, 60, yellow, 6), Math.cos(a) * 196, 66, Math.sin(a) * 196)); } g.add(at(torus(196, 4, yellow, 36), 0, 96, 0, { rx: Math.PI / 2 }));
  },
  panelboard(g) { g.add(at(box(44, 196, 176, W('#8FA3A0')), 0, 98, 0), at(box(4, 66, 150, black), 23, 144, 0)); for (let i = 0; i < 15; i++) g.add(at(box(3, 9, 9, G(['#5AF08A', '#FFC24A', '#FF5A4A'][Math.floor(rnd(i) * 3)], ['#1E8A3E', '#A86A10', '#A81E10'][Math.floor(rnd(i) * 3)])), 25, 60 + Math.floor(i / 5) * 18, -56 + (i % 5) * 28)); for (const z of [-40, 40]) g.add(at(torus(20, 3, white, 18), 26, 146, z, { ry: Math.PI / 2 }), at(box(3, 16, 3, W('#FF6A4A')), 27, 150, z, { rx: 0.6 })); },
  penstock(g, o) { // 길이는 X를 따라 놓인 큰 관
    const L = o.long, c = W('#4F7F8E'); g.add(at(cyl(116, 116, L, c, 24), 0, 150, 0, { rz: Math.PI / 2 }));
    for (let x = -L / 2 + 60; x < L / 2; x += 420) g.add(at(cyl(126, 126, 26, W('#3E6673'), 24), x, 150, 0, { rz: Math.PI / 2 }), at(box(70, 70, 230, surface('concrete', '#C2C1B8')), x, 35, 0));
  },
  transformer(g) { const c = W('#7F8F96'); g.add(at(box(230, 26, 170, surface('concrete', '#C2C1B8')), 0, 13, 0), at(box(150, 130, 110, c), 0, 92, 0), at(cyl(20, 20, 130, c, 12), 0, 184, 40, { rz: Math.PI / 2 })); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) g.add(at(box(7, 100, 26, W('#6A7980')), -62 + i * 18, 88, s * 68)); for (const x of [-48, 0, 48]) { g.add(at(cyl(5, 5, 90, W('#7A3A2E'), 8), x, 200, -20)); for (let i = 0; i < 4; i++) g.add(at(cyl(13, 15, 7, W('#9A4A3A'), 12), x, 172 + i * 18, -20)); } g.add(at(box(60, 34, 3, yellow), 30, 110, 57)); },
  pylon(g) { const c = M('#B4BCC2', 0.6); for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(at(box(12, 1500, 12, c), a * 60, 750, b * 60, { rz: a * 0.04, rx: -b * 0.04 })); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const w = 175 - i * 13; g.add(at(box(w, 7, 7, c), 0, 90 + i * 160, s * w / 2), at(box(7, 7, w, c), s * w / 2, 90 + i * 160, 0), at(box(w * 1.25, 6, 6, c), 0, 170 + i * 160, s * w / 2, { rz: s * 0.7 })); } for (const [y, l] of [[1080, 640], [1260, 520], [1430, 380]]) { g.add(at(box(16, 16, l, c), 0, y, 0)); for (const s of [-1, 1]) g.add(at(cyl(6, 9, 70, W('#7A3A2E'), 8), 0, y - 40, s * l * 0.46)); } },
  gantry(g) { // 꼭대기의 문형 기중기
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(at(box(24, 330, 24, yellow), a * 120, 165, b * 110)); for (const b of [-1, 1]) g.add(at(box(300, 30, 26, yellow), 0, 340, b * 110)); for (const a of [-1, 1]) g.add(at(box(26, 26, 250, yellow), a * 120, 340, 0)); g.add(at(box(100, 60, 120, W('#C8453A')), 20, 386, 0), at(cyl(3, 3, 170, black, 6), 20, 270, 0), at(box(30, 26, 20, black), 20, 184, 0));
  },
});

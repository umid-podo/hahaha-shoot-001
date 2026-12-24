import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { surface } from './surfaces.js';
import { box, cyl, ball, cone, at } from './skins.js';
import { PROPS } from './props.js';

/** 도시의 새 명소(항구·수목원·카페·학교·대형 빌딩)에만 쓰는 소품. 쓰는 법은 props.js와 같다(앞은 +X, 바닥 가운데가 원점) */
const rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const W = (c) => mat(c, { rough: 0.85, metal: 0.02 }), M = (c, r = 0.4) => mat(c, { rough: r, metal: 0.7 }), G = (c, e) => mat(c, { emissive: e, rough: 0.6 });
const leaf = (r, c) => new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(c, { rough: 0.95, metal: 0 }));
const white = W('#F6F8FA'), black = W('#1D1F24'), steel = M('#B9C0C9'), red = W('#C8332A'), wood = W('#9A6A3E');
/** 둥근 잎 뭉치 나무 */
function crown(g, s, trunk, colors, { h = 170, r = 62, wide = 58 } = {}) {
  g.add(at(cyl(10, 16, h, trunk, 7), 0, h / 2, 0));
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + s, d = i ? wide : 0; g.add(at(leaf(r + rnd(s + i) * 22, colors[i % colors.length]), Math.cos(a) * d, h + 30 + rnd(s * 3 + i) * 66, Math.sin(a) * d)); }
}
const FLORA = {
  cherry: (g, s) => crown(g, s, W('#5A3A34'), ['#F6B8D0', '#F9CFE0', '#EFA0C0'], { wide: 74 }),
  maple: (g, s) => crown(g, s, W('#5A4026'), ['#C8432A', '#D9702E', '#B5301E']),
  ginkgo: (g, s) => crown(g, s, W('#6A5236'), ['#F0C22E', '#E8B01E', '#F6D45A'], { h: 210, r: 54, wide: 44 }),
  birch(g, s) { crown(g, s, W('#EDEBE2'), ['#A8C85A', '#8FB84A'], { h: 230, r: 48, wide: 40 }); for (let i = 0; i < 5; i++) g.add(at(box(4, 6, 16, black), 13, 34 + i * 38, 0)); },
  pine(g) { g.add(at(cyl(10, 15, 80, W('#4A3420'), 7), 0, 40, 0)); [[96, 150, 130], [76, 140, 220], [52, 130, 308]].forEach(([r, h, y], i) => g.add(at(cone(r, h, W(['#2E5A3A', '#34663F', '#3C7247'][i]), 9), 0, y, 0))); },
  bamboo(g, s) { for (let i = 0; i < 4; i++) { const x = Math.cos(i * 1.7 + s) * 34, z = Math.sin(i * 1.7 + s) * 34, h = 330 + rnd(i + s) * 110; g.add(at(cyl(6, 7, h, W(i % 2 ? '#6FA84A' : '#8ABB52'), 6), x, h / 2, z)); for (let k = 0; k < 3; k++) g.add(at(cone(30, 74, W('#5C9A44'), 4), x + Math.cos(k * 2 + i) * 20, h - 30 - k * 60, z + Math.sin(k * 2 + i) * 20, { rz: 2.2 + k * 0.3, ry: k * 2 })); } },
  palm(g, s) { g.add(at(cyl(11, 17, 330, W('#9A7A50'), 8), 0, 165, 0)); for (let i = 0; i < 8; i++) { const a = i * 0.785 + s; g.add(at(box(170, 5, 40, W(i % 2 ? '#3E8A4A' : '#52A052')), Math.cos(a) * 78, 320 - (i % 2) * 14, Math.sin(a) * 78, { ry: -a, rz: -0.38 })); } for (let i = 0; i < 3; i++) g.add(at(ball(13, W('#6A4A2A'), 8, 6), Math.cos(i * 2) * 18, 306, Math.sin(i * 2) * 18)); },
  banana(g, s) { g.add(at(cyl(14, 20, 190, W('#8FAA5A'), 8), 0, 95, 0)); for (let i = 0; i < 6; i++) { const a = i * 1.05 + s; g.add(at(box(190, 4, 58, W(i % 2 ? '#58A850' : '#6FBE5A')), Math.cos(a) * 70, 240, Math.sin(a) * 70, { ry: -a, rz: 0.42 })); } g.add(at(cone(22, 60, W('#F2CE3A'), 8), 26, 180, 0, { rx: Math.PI })); },
};

Object.assign(PROPS, {
  flora(g, o) { FLORA[o.species](g, rnd(o.x + o.y) * 6); g.scale.setScalar(o.k ?? 1); },
  flowerbed(g, o) { g.add(at(box(230, 24, 120, wood), 0, 12, 0), at(box(216, 6, 106, W('#5A4030')), 0, 24, 0)); const c = ['#E8503A', '#F2C23A', '#F28CB0', '#8A5CC0', '#F6F6F2', '#4F8FE0']; for (let i = 0; i < 28; i++) { const h = 18 + rnd(i + o.seed) * 14; g.add(at(cone(9, h, W('#4E9A44'), 5), -96 + (i % 7) * 32, 26 + h / 2, -40 + Math.floor(i / 7) * 27), at(ball(9, W(c[(o.tone + (i % 7 > 3 ? 1 : 0)) % 6]), 7, 5), -96 + (i % 7) * 32, 30 + h, -40 + Math.floor(i / 7) * 27)); } },
  desk(g, o) { const d = o.office ? 100 : 66, w = o.office ? 66 : 48; g.add(at(box(w, 5, d, wood), 0, 70, 0)); for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(4, 68, 4, steel), x * (w / 2 - 4), 34, z * (d / 2 - 4))); if (o.office) g.add(at(box(4, 34, 56, black), 14, 96, 0), at(box(2, 28, 50, G('#9FD8FF', '#2F6A9A')), 11, 96, 0), at(box(16, 3, 40, white), -14, 74, 0)); else g.add(at(box(18, 3, 24, white), 0, 74, 0)); },
  goal(g) { for (const s of [-1, 1]) g.add(at(cyl(5, 5, 160, white, 8), 0, 80, s * 146), at(cyl(3, 3, 180, white, 6), -40, 78, s * 146, { rz: -0.48 })); g.add(at(cyl(5, 5, 296, white, 8), 0, 158, 0, { rx: Math.PI / 2 })); for (let i = 0; i < 9; i++) g.add(at(box(2, 170, 2, white), -42, 78, -132 + i * 33, { rz: -0.48 })); for (let i = 0; i < 4; i++) g.add(at(box(2, 2, 290, white), -12 - i * 20, 134 - i * 38, 0)); },
  hoop(g) { g.add(at(cyl(8, 10, 300, steel, 10), 0, 150, 0), at(box(60, 8, 8, steel), 26, 290, 0), at(box(6, 90, 130, white), 58, 300, 0), at(box(2, 34, 46, red), 62, 286, 0)); const t = new THREE.Mesh(new THREE.TorusGeometry(23, 2.6, 6, 18), W('#E8703A')); g.add(at(t, 88, 268, 0, { rx: Math.PI / 2 })); g.add(at(cyl(22, 14, 36, mat('#FFFFFF', { rough: 1, transparent: true, opacity: 0.45 }), 10), 88, 250, 0)); },
  flagpole(g) { g.add(at(cyl(5, 8, 620, white, 8), 0, 310, 0), at(ball(12, M('#E0B02E')), 0, 624, 0), at(box(3, 90, 140, white), 0, 560, 74), at(cyl(22, 22, 5, W('#2F6A3E'), 18), 0, 560, 74, { rz: Math.PI / 2 }), at(cyl(40, 46, 30, surface('concrete', '#E4DED2'), 14), 0, 15, 0)); },
  coffeecup(g) { g.add(at(cyl(90, 70, 150, white, 26), 0, 95, 0), at(cyl(84, 84, 4, W('#6B4A36'), 26), 0, 168, 0), at(cyl(120, 110, 18, W('#E8D8C0'), 28), 0, 10, 0)); const t = new THREE.Mesh(new THREE.TorusGeometry(38, 11, 8, 20), white); g.add(at(t, 0, 100, 98, { ry: Math.PI / 2 })); },
  telescope(g) { g.add(at(cyl(7, 12, 100, steel, 10), 0, 50, 0), at(cyl(16, 20, 64, W('#2F5C9C'), 14), 10, 118, 0, { rz: Math.PI / 2 - 0.1 }), at(cyl(10, 10, 14, black, 12), -28, 114, 0, { rz: Math.PI / 2 })); },
  antenna(g) { g.add(at(cyl(10, 26, 700, steel, 8), 0, 350, 0), at(ball(20, G('#FF5A4A', '#D42018')), 0, 706, 0)); for (let i = 1; i < 5; i++) g.add(at(box(90 - i * 14, 8, 8, steel), 0, i * 130, 0), at(box(8, 8, 90 - i * 14, steel), 0, i * 130, 0)); },
  bollard(g) { g.add(at(cyl(16, 20, 36, black, 12), 0, 18, 0), at(cyl(24, 24, 10, black, 12), 0, 40, 0)); },
  bow(g, o) { // 뱃머리: 넓은 쪽이 배에 붙고 뾰족한 끝이 +X
    const s = new THREE.Shape(); s.moveTo(0, -o.wide / 2); s.quadraticCurveTo(300, -o.wide * 0.4, 460, 0); s.quadraticCurveTo(300, o.wide * 0.4, 0, o.wide / 2); s.closePath();
    const hull = (h, c) => new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }), W(c));
    g.add(at(hull(o.tall, '#F2F5F8'), 0, o.tall, 0, { rx: Math.PI / 2 }), at(hull(112, '#2F5C9C'), 1, 112, 0, { rx: Math.PI / 2 }));
  },
  funnel(g) { g.add(at(cyl(56, 66, 260, red, 20), 0, 130, 0), at(cyl(58, 58, 40, white, 20), 0, 170, 0), at(cyl(54, 54, 10, black, 20), 0, 262, 0)); },
  lighthouse(g) { const c = [white, red]; for (let i = 0; i < 5; i++) g.add(at(cyl(104 - i * 9, 113 - i * 9, 150, c[i % 2], 22), 0, 75 + i * 150, 0)); g.add(at(cyl(96, 96, 14, black, 22), 0, 756, 0), at(cyl(46, 46, 90, G('#FFF2B0', '#E8B83A'), 16), 0, 806, 0), at(cone(76, 80, red, 18), 0, 890, 0)); for (let i = 0; i < 10; i++) g.add(at(cyl(2.5, 2.5, 50, black, 5), Math.cos(i * 0.628) * 90, 786, Math.sin(i * 0.628) * 90)); g.add(at(box(8, 110, 60, W('#7A4A36')), 112, 55, 0)); },
  boat(g, o) { // 고깃배
    const s = new THREE.Shape(); s.moveTo(-190, -62); s.lineTo(90, -62); s.quadraticCurveTo(180, -40, 230, 0); s.quadraticCurveTo(180, 40, 90, 62); s.lineTo(-190, 62); s.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 74, bevelEnabled: false }), W(o.color)), deck = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false }), W('#C9A06A'));
    g.add(at(hull, 0, 66, 0, { rx: Math.PI / 2 }), at(deck, 0, 71, 0, { rx: Math.PI / 2 }), at(box(110, 90, 84, white), -70, 114, 0), at(box(114, 30, 88, W('#2A3A50')), -70, 130, 0), at(box(130, 8, 98, W(o.color)), -70, 162, 0), at(cyl(4, 5, 190, steel, 6), 40, 166, 0), at(cyl(3, 3, 150, steel, 6), 90, 200, 0, { rz: -0.9 }));
    for (const z of [-68, 68]) for (const x of [-120, 0, 100]) g.add(at(cyl(14, 14, 10, black, 10), x, 44, z, { rx: Math.PI / 2 }));
  },
  crane(g) { // 부두 크레인: 앞(+X)이 바다 쪽
    const y = W('#E0A02E'); for (const x of [-130, 130]) for (const z of [-130, 130]) g.add(at(box(30, 700, 30, y), x, 350, z)); for (const h of [230, 690]) for (const s of [-1, 1]) g.add(at(box(290, 24, 24, y), 0, h, s * 130), at(box(24, 24, 290, y), s * 130, h, 0));
    g.add(at(box(1150, 44, 60, y), 260, 740, 0), at(box(150, 100, 130, W('#C8453A')), -200, 800, 0), at(box(24, 260, 24, y), 60, 870, 0), at(box(10, 10, 640, steel), 360, 860, 0, { ry: Math.PI / 2, rx: 0 }), at(box(80, 70, 90, white), 420, 690, 0), at(cyl(3, 3, 330, black, 5), 640, 556, 0), at(box(200, 80, 90, W('#2F6FB4')), 640, 360, 0));
  },
  cargoship(g) { // 컨테이너를 가득 실은 화물선
    const s = new THREE.Shape(); s.moveTo(-1200, -230); s.lineTo(850, -230); s.quadraticCurveTo(1120, -170, 1280, 0); s.quadraticCurveTo(1120, 170, 850, 230); s.lineTo(-1200, 230); s.closePath();
    const hull = (h, c) => new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }), W(c));
    g.add(at(hull(300, '#1F3A5C'), 0, 300, 0, { rx: Math.PI / 2 }), at(hull(92, '#A8322A'), 2, 92, 0, { rx: Math.PI / 2 }), at(box(230, 480, 400, white), -1010, 540, 0), at(box(236, 50, 410, W('#2A3A50')), -1010, 690, 0), at(cyl(46, 52, 160, red, 14), -1080, 850, 0));
    const c = ['#C8453A', '#2F6FB4', '#3E8A5A', '#E0A02E', '#8A93A0', '#B0562E', '#7A4BB0'];
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) for (let h = 0; h < 2 + ((i * 3 + k) % 3); h++) g.add(at(box(284, 118, 128, W(c[(i * 5 + k * 3 + h) % 7])), -720 + i * 292, 360 + h * 121, -136 + k * 136));
  },
  planterbox(g, o) { // 짙은 갈색의 긴 화분에 우거진 잎(앞은 짧은 쪽이 아니라 긴 쪽이 +X·-X로 눕는다)
    const L = o.long, c = W('#3A271C'); g.add(at(box(L, 62, 100, c), 0, 31, 0), at(box(L + 8, 8, 108, W('#2A1B13')), 0, 60, 0), at(box(L - 16, 6, 84, W('#4A3626')), 0, 64, 0));
    for (let i = 0; i < L / 26; i++) { const x = -L / 2 + 20 + i * 26, h = 50 + rnd(i + L + o.x) * 70, z = (rnd(i * 3 + 1) - 0.5) * 50; g.add(at(cone(17, h, W(['#3E7A46', '#5A9A4E', '#2F5E3A'][i % 3]), 5), x, 62 + h / 2, z, { rz: (rnd(i + 5) - 0.5) * 0.7, rx: (rnd(i + 9) - 0.5) * 0.7 })); if (i % 3 === 0) g.add(at(leaf(24 + rnd(i) * 14, i % 2 ? '#4C8A48' : '#3A6E40'), x, 84 + rnd(i + 2) * 34, z)); }
  },
  yellowpost(g) { const y = W('#F2C21A'); g.add(at(cyl(9, 9, 92, y, 12), 0, 46, 0), at(ball(9, y, 12, 8), 0, 92, 0), at(cyl(9.6, 9.6, 12, black, 12), 0, 66, 0)); },
  blacklamp(g) { g.add(at(cyl(7, 11, 470, black, 10), 0, 235, 0), at(cyl(18, 22, 24, black, 10), 0, 12, 0), at(box(120, 8, 8, black), 0, 466, 0)); for (const s of [-1, 1]) g.add(at(cyl(16, 26, 26, black, 12), s * 56, 452, 0), at(cyl(20, 20, 4, G('#FFE9C0', '#E8B860'), 12), s * 56, 438, 0)); },
  chainfence(g, o) { // 철망 울타리: 길이는 Z를 따라
    const L = o.long, m = mat('#9AA3AB', { rough: 0.5, metal: 0.6 }); for (let z = -L / 2; z <= L / 2; z += 150) g.add(at(cyl(5, 5, 210, m, 8), 0, 105, z));
    for (const y of [8, 204]) g.add(at(box(5, 5, L, m), 0, y, 0));
    for (let z = -L / 2 + 40; z < L / 2; z += 40) for (const s of [-1, 1]) g.add(at(box(1.6, 270, 1.6, m), 0, 106, z, { rx: s * 0.75 }));
  },
  // ── 우리 집 ──
  aquarium(g, o) { const L = o.long, water = mat('#3FA8D8', { rough: 0.08, emissive: '#1A6A9C' }); g.add(at(box(90, 60, L, W('#22252B')), 0, 30, 0), at(box(78, 130, L - 12, water), 0, 125, 0), at(box(92, 14, L, W('#22252B')), 0, 197, 0)); for (let i = 0; i < 16; i++) { const z = (rnd(i) - 0.5) * (L - 60), y = 80 + rnd(i + 3) * 95, c = ['#F28C2E', '#F6D23A', '#F6F6F2', '#E8503A'][i % 4]; for (const s of [-1, 1]) g.add(at(box(3, 9, 20, W(c)), s * 41, y, z), at(box(3, 11, 6, W(c)), s * 41, y, z - 13)); } for (let i = 0; i < 9; i++) for (const s of [-1, 1]) g.add(at(box(3, 30 + rnd(i) * 40, 5, W('#2F8A4A')), s * 40.5, 80 + rnd(i) * 20, -L / 2 + 30 + i * (L - 60) / 8)); },
  pendant(g) { g.add(at(cyl(1.5, 1.5, 90, black, 6), 0, -45, 0), at(cyl(10, 26, 26, black, 16), 0, -100, 0), at(cyl(22, 22, 3, G('#FFF0CC', '#E8B860'), 16), 0, -114, 0)); },
  fireplace(g) { g.add(at(box(40, 200, 300, surface('stone', '#6A665F')), 0, 100, 0), at(box(6, 70, 200, black), 20, 60, 0), at(box(60, 14, 320, W('#F4F4F0')), 4, 128, 0)); for (let i = 0; i < 9; i++) g.add(at(cone(12, 34 + rnd(i) * 22, G(i % 2 ? '#FFB03A' : '#FF6A1E', i % 2 ? '#E88A10' : '#D8420A'), 6), 26, 46 + rnd(i) * 6, -76 + i * 19)); g.add(at(box(12, 10, 180, W('#4A2E1E')), 26, 30, 0)); },
  bathtub(g) { const w = mat('#FBFBF9', { rough: 0.15 }); g.add(at(box(100, 50, 200, w), 0, 32, 0), at(box(78, 3, 176, mat('#8FE0F0', { rough: 0.05 })), 0, 58, 0), at(cyl(3, 3, 70, steel, 8), -44, 80, 86), at(box(26, 5, 5, steel), -32, 114, 86)); for (let i = 0; i < 12; i++) g.add(at(ball(9 + rnd(i) * 6, w, 8, 6), (rnd(i + 4) - 0.5) * 50, 60, (rnd(i + 8) - 0.5) * 130)); },
  billiard(g) { const f = W('#1F7A4A'); g.add(at(box(260, 16, 150, wood), 0, 78, 0), at(box(236, 4, 126, f), 0, 87, 0)); for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(18, 70, 18, wood), x * 112, 35, z * 58)); for (const s of [-1, 1]) g.add(at(box(260, 10, 12, wood), 0, 91, s * 69), at(box(12, 10, 150, wood), s * 124, 91, 0)); for (let i = 0; i < 10; i++) g.add(at(ball(4.5, W(['#E8503A', '#F2C23A', '#2F6FB4', '#F6F6F2', '#7A4BB0'][i % 5]), 10, 8), 40 + Math.floor(i / 3) * 9, 93, -10 + (i % 3) * 10)); g.add(at(cyl(2, 3, 150, W('#D9B384'), 8), -50, 95, 20, { rz: Math.PI / 2, ry: 0.3 })); },
  jacuzzi(g) { g.add(at(cyl(160, 160, 56, W('#8A5A36'), 24), 0, 28, 0), at(cyl(166, 166, 8, W('#F4F4F0'), 24), 0, 58, 0), at(cyl(136, 136, 4, mat('#4FD0E4', { rough: 0.05, emissive: '#1A7A8C' }), 24), 0, 62, 0)); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 20 + rnd(i) * 100; g.add(at(ball(5 + rnd(i + 2) * 6, white, 7, 5), Math.cos(a) * r, 64, Math.sin(a) * r)); } },
  firepit(g) { g.add(at(cyl(76, 84, 44, surface('concrete', '#8E9094'), 20), 0, 22, 0), at(cyl(60, 60, 4, black, 20), 0, 45, 0)); for (let i = 0; i < 12; i++) { const a = i * 0.9, r = rnd(i) * 40; g.add(at(cone(10, 34 + rnd(i + 5) * 34, G(i % 2 ? '#FFB03A' : '#FF6A1E', i % 2 ? '#E88A10' : '#D8420A'), 6), Math.cos(a) * r, 62, Math.sin(a) * r)); } },
  grill(g) { g.add(at(box(80, 84, 160, W('#2A2D33')), 0, 42, 0), at(box(84, 8, 230, steel), 0, 90, 0), at(cyl(38, 38, 130, W('#3A3E46'), 18, 1, false), 0, 104, 0, { rx: Math.PI / 2 }), at(box(8, 8, 90, steel), 42, 122, 0)); },
  ringstatue(g) { const c = M('#D9B24A', 0.2); g.add(at(box(120, 50, 120, black), 0, 25, 0)); for (const [r, y, a] of [[78, 140, 0.3], [56, 150, 1.4], [34, 158, 2.4]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 9, 10, 36), c); g.add(at(t, 0, y, 0, { ry: a, rz: a * 0.4 })); } },
  helicopter(g, o) { const c = mat(o.color, { rough: 0.25, metal: 0.4 }), dark = mat('#10161E', { rough: 0.08, metal: 0.6 }); const b = ball(96, c, 22, 16); b.scale.set(1.55, 0.95, 0.85); const w = ball(84, dark, 20, 14); w.scale.set(1.2, 0.85, 0.86); g.add(at(b, 0, 130, 0), at(w, 60, 142, 0), at(cyl(16, 34, 300, c, 14), -260, 156, 0, { rz: Math.PI / 2 }), at(box(70, 110, 10, c), -400, 196, 0, { rz: -0.4 }), at(cyl(9, 9, 56, steel, 10), 0, 236, 0), at(box(860, 5, 26, black), 0, 264, 0, { ry: 0.5 }), at(box(860, 5, 26, black), 0, 264, 0, { ry: 0.5 + Math.PI / 2 }), at(box(120, 5, 12, black), -404, 200, 14, { rz: 0.8 })); for (const s of [-1, 1]) g.add(at(cyl(6, 6, 330, steel, 8), 10, 16, s * 78, { rz: Math.PI / 2 }), at(cyl(5, 5, 70, steel, 8), 80, 48, s * 66, { rx: s * -0.3 }), at(cyl(5, 5, 70, steel, 8), -60, 48, s * 66, { rx: s * -0.3 })); g.add(at(box(200, 14, 166, W('#F2C23A')), -30, 100, 0)); },
});

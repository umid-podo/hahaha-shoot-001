import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { fuse } from './assets3d.js';
import { box, cyl, at } from './skins.js';

/**
 * 도시와 고속도로의 자동차. 앞은 +X, 바퀴 바닥이 높이 0. 크기는 VEHICLES(game/vehicles.js)와 같다.
 * makeVehicle(kind, color, { wreck }) → 그룹(userData.wheels: 굴러가는 바퀴). 부서진 차(wreck)는 유리가 깨지고 녹슬어 있다.
 */
const paint = (c, wreck) => mat(c, { rough: wreck ? 0.95 : 0.28, metal: wreck ? 0.1 : 0.45 });
/** 옆모습(x, y 점들)을 폭 d만큼 밀어낸 차체. 모서리를 둥글린다 */
function body(points, d, material, round = 7) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - round * 2, bevelEnabled: true, bevelSize: round, bevelThickness: round, bevelSegments: 2, steps: 1 });
  g.translate(0, 0, -(d - round * 2) / 2);
  return new THREE.Mesh(g, material);
}
const torus = (r) => new THREE.Mesh(new THREE.TorusGeometry(r, 2, 8, 20), mat('#17191D', { rough: 0.9 }));
const scaleX = (pts, k) => pts.map(([x, y]) => [x * k, y]);

export function makeVehicle(kind = 'sedan', color = '#C8453A', { wreck = false } = {}) {
  const out = new THREE.Group(), wheels = [];
  const main = paint(wreck ? '#6B5A50' : color, wreck), glass = wreck ? mat('#15181C', { rough: 0.9 }) : mat('#16202C', { rough: 0.08, metal: 0.6 }), dark = mat('#17191D', { rough: 0.9 }), chrome = mat('#C9CED6', { rough: 0.25, metal: 0.9 }), white = mat('#F3F5F7', { rough: 0.4 });
  const head = wreck ? dark : mat('#FFF6D8', { emissive: '#FFE9A8' }), tail = mat('#D42A22', { emissive: wreck ? '#3A0604' : '#8A1008' });
  const wheel = (x, z, r = 34, w = 26) => {
    const g = new THREE.Group();
    g.add(at(cyl(r, r, w, dark, 16), 0, 0, 0, { rx: Math.PI / 2 }), at(cyl(r * 0.58, r * 0.58, w + 3, wreck ? main : chrome, 8), 0, 0, 0, { rx: Math.PI / 2 }), at(box(r * 1.0, 5, w + 5, dark), 0, 0, 0));
    fuse(g); g.position.set(x, r, z); wheels.push(g); return g;
  };
  const lamps = (x, y, z, w = 34, h = 14) => { for (const s of [-1, 1]) out.add(at(box(6, h, w, head), x, y, s * z), at(box(6, h, w, tail), -x, y, s * z)); };
  const heavy = kind === 'bus' || kind === 'truck' || kind === 'fire' || kind === 'ambulance';
  if (kind === 'cabrio') { // 지붕 없는 4인승: 탄 사람이 다 보인다
    const seat = mat('#E9D8BC', { rough: 0.8 });
    out.add(body([[-200, 34], [200, 34], [206, 62], [188, 78], [84, 88], [80, 60], [-150, 60], [-154, 92], [-204, 84]], 172, main));
    for (const s of [-1, 1]) out.add(at(box(236, 34, 14, main), -36, 74, s * 79), at(box(26, 4, 4, chrome), -4, 82, s * 87), at(box(26, 4, 4, chrome), -96, 82, s * 87), at(box(16, 12, 16, main), 70, 102, s * 94), at(box(330, 5, 3, chrome), 0, 46, s * 86.5), at(box(8, 50, 6, chrome), 62, 110, s * 74, { rz: 0.5 }));
    out.add(at(box(4, 46, 146, mat('#BFE4F4', { transparent: true, opacity: 0.28, rough: 0.05 })), 62, 110, 0, { rz: 0.5 }), at(box(5, 5, 150, chrome), 50, 133, 0), at(box(30, 18, 150, dark), 72, 84, 0));
    for (const x of [-8, -108]) for (const s of [-1, 1]) out.add(at(box(58, 12, 60, seat), x, 60, s * 42), at(box(14, 62, 60, seat), x - 36, 88, s * 42, { rz: 0.16 }), at(box(12, 18, 34, seat), x - 44, 126, s * 42));
    out.add(at(torus(15), 48, 96, -42, { ry: Math.PI / 2 }), at(box(10, 20, 176, dark), 203, 42, 0), at(box(10, 20, 176, dark), -203, 42, 0), at(box(5, 18, 70, chrome), 206, 62, 0), at(box(3, 16, 42, white), -210, 42, 0));
    lamps(201, 68, 64);
    for (const x of [-124, 124]) for (const s of [-1, 1]) out.add(wheel(x, s * 80, 35));
  } else if (!heavy) {
    const suv = kind === 'suv', sport = kind === 'sport', k = sport ? 1.02 : 1, top = suv ? 158 : sport ? 112 : 134;
    out.add(body(scaleX([[-196, 32], [196, 32], [204, 62], [186, sport ? 70 : 82], [78, sport ? 78 : 92], [-150, sport ? 82 : 92], [-200, 84]], k), 168, main));
    out.add(body(suv ? [[96, 88], [52, 146], [-176, 146], [-190, 88]] : sport ? [[70, 74], [8, 108], [-84, 108], [-170, 78]] : [[92, 88], [38, 128], [-92, 128], [-146, 88]], 150, glass, 6));
    out.add(at(box(suv ? 216 : sport ? 84 : 122, 7, 138, main), suv ? -62 : sport ? -38 : -28, top - (suv ? 6 : 2), 0));
    for (const s of [-1, 1]) { // 창틀·문 틈·손잡이·거울
      out.add(at(box(8, top - 90, 6, main), suv ? -40 : -24, (top + 88) / 2 - 2, s * 74), at(box(3, 44, 2, dark), 18, 66, s * 85), at(box(3, 44, 2, dark), -84, 66, s * 85), at(box(22, 4, 4, chrome), -8, 80, s * 86), at(box(16, 12, 16, main), 72, 98, s * 92), at(box(250, 6, 3, dark), 0, 38, s * 84.6));
      if (sport) out.add(at(box(8, 26, 8, dark), -184, 96, s * 56));
    }
    if (sport) out.add(at(box(34, 6, 156, main), -186, 110, 0), at(box(400, 3, 26, white), 0, 92, 0));
    out.add(at(box(10, 20, 172, dark), 200, 42, 0), at(box(10, 20, 172, dark), -200, 42, 0), at(box(5, 16, 60, chrome), 203, 62, 0), at(box(3, 16, 42, white), 206, 42, 0), at(box(3, 16, 42, white), -206, 42, 0));
    lamps(200, 66, 62);
    if (kind === 'taxi') { out.add(at(box(34, 18, 60, mat('#FFE27A', { emissive: '#B88A10' })), -20, top + 10, 0)); for (const s of [-1, 1]) for (let i = 0; i < 16; i++) out.add(at(box(12, 7, 2, i % 2 ? dark : white), -98 + i * 12, 58, s * 85.4), at(box(12, 7, 2, i % 2 ? white : dark), -98 + i * 12, 51, s * 85.4)); }
    if (kind === 'police') { out.add(at(box(26, 12, 104, dark), -20, top + 6, 0), at(box(24, 16, 44, mat('#FF4038', { emissive: '#C01810' })), -20, top + 14, -26), at(box(24, 16, 44, mat('#3A7BFF', { emissive: '#1848D0' })), -20, top + 14, 26)); for (const s of [-1, 1]) out.add(at(box(180, 26, 3, mat('#22428C')), -30, 62, s * 85)); }
    if (suv) for (const s of [-1, 1]) out.add(at(box(200, 6, 6, dark), -60, 164, s * 60));
    for (const x of [-122, 122]) for (const s of [-1, 1]) out.add(wheel(x, s * 78, suv ? 40 : 34));
  } else {
    const L = kind === 'ambulance' ? 520 : kind === 'bus' ? 940 : 820, W = 220, H = kind === 'bus' ? 280 : 250;
    if (kind === 'bus') {
      out.add(at(box(L, H - 50, W, main), 0, 50 + (H - 50) / 2, 0), at(box(L - 60, 84, W + 4, glass), 0, H - 88, 0), at(box(8, 126, W - 26, glass), L / 2, H - 104, 0), at(box(L + 2, 10, W + 6, white), 0, 108, 0), at(box(220, 24, 130, dark), -180, H + 10, 0));
      for (let x = -L / 2 + 90; x < L / 2; x += 130) for (const s of [-1, 1]) out.add(at(box(10, 90, 4, main), x, H - 88, s * (W / 2 + 2)));
      out.add(at(box(8, 24, 150, mat('#FFB84A', { emissive: wreck ? '#1A1004' : '#B86A10' })), L / 2 + 3, H - 18, 0));
    } else {
      const cab = kind === 'fire' ? 240 : 180, cx = L / 2 - cab / 2;
      out.add(at(box(cab, H - 70, W, main), cx, 50 + (H - 70) / 2, 0), at(box(10, 74, W - 24, glass), L / 2, H - 84, 0), at(box(cab * 0.55, 62, W + 4, glass), cx + 14, H - 84, 0), at(box(L, 20, W - 50, dark), 0, 50, 0));
      const bl = L - cab - 12, bx = -L / 2 + bl / 2, load = kind === 'truck' ? mat(wreck ? '#7C7A74' : '#E6E9EC', { rough: 0.6 }) : kind === 'ambulance' ? white : main;
      out.add(at(box(bl, H - 40, W + 8, load), bx, 58 + (H - 40) / 2, 0));
      if (kind === 'truck') for (let x = -bl / 2 + 40; x < bl / 2; x += 60) for (const s of [-1, 1]) out.add(at(box(6, H - 60, 4, chrome), bx + x, 60 + (H - 40) / 2, s * (W / 2 + 5)));
      if (kind === 'fire') { // 사다리·호스함·흰 띠
        out.add(at(box(L * 0.9, 12, 12, chrome), -30, H + 44, -34), at(box(L * 0.9, 12, 12, chrome), -30, H + 44, 34), at(box(80, 40, 90, dark), -L / 2 + 90, H + 26, 0));
        for (let x = -L * 0.44; x < L * 0.42; x += 44) out.add(at(box(8, 8, 68, chrome), x - 30, H + 44, 0));
        for (const s of [-1, 1]) { out.add(at(box(L, 18, 4, white), 0, 100, s * (W / 2 + 6))); for (let i = 0; i < 3; i++) out.add(at(box(120, 74, 4, chrome), bx - 150 + i * 150, 168, s * (W / 2 + 5))); }
      }
      if (kind === 'ambulance') for (const s of [-1, 1]) out.add(at(box(70, 20, 3, mat('#D42A22')), bx, 160, s * (W / 2 + 6)), at(box(20, 70, 3, mat('#D42A22')), bx, 160, s * (W / 2 + 6)), at(box(L, 14, 4, mat('#D42A22')), 0, 104, s * (W / 2 + 5)));
      if (kind !== 'truck') out.add(at(box(26, 18, 70, mat('#FF4038', { emissive: '#C01810' })), cx, H - 8, -44), at(box(26, 18, 70, mat('#3A7BFF', { emissive: '#1848D0' })), cx, H - 8, 44));
    }
    lamps(L / 2 + 2, 78, 78, 36, 18);
    out.add(at(box(12, 26, W, dark), L / 2 + 2, 44, 0), at(box(12, 26, W, dark), -L / 2 - 2, 44, 0));
    for (const x of kind === 'bus' ? [-L * 0.32, L * 0.32] : kind === 'truck' ? [-L * 0.38, -L * 0.24, L * 0.36] : [-L * 0.3, L * 0.34]) for (const s of [-1, 1]) out.add(wheel(x, s * (W / 2 - 14), 46, 32));
  }
  if (wreck) { // 열린 보닛·녹·깨진 유리·바람 빠진 바퀴
    const rust = mat('#8A4A26', { rough: 1 });
    for (let i = 0; i < 7; i++) out.add(at(box(40 + i * 9, 3, 24 + i * 5, rust), -150 + i * 46, 95 - (i % 3) * 30, i % 2 ? 60 : -58, { ry: i }));
    if (!heavy) out.add(at(box(98, 6, 140, main), 122, 128, 0, { rz: -0.75 }), at(box(80, 26, 90, dark), 140, 84, 0));
    fuse(out);
    return out;
  }
  fuse(out, { keep: wheels });
  out.userData.wheels = wheels;
  return out;
}

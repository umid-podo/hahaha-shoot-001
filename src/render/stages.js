import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { box, cyl, ball, cone, at, skin, floor, palm, tree, pine } from './skins.js';

/**
 * 손으로 꾸민 경기장의 무대(바닥·둘레 풍경·하늘에서 내리는 것·불빛). 부딪히는 구조물은 skins.js가 그리고, 여기 것은 모두 장식이다.
 * 각 함수는 (group, match, tools)를 받아 { moving, update(match, time, reducedMotion, dt) }를 돌려준다.
 * tools: world3d.js의 도구 { setFog, makeRain, cloudMaterials, cityBuilding, canvasTexture, put }.
 */
const rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const measure = (match) => { const B = match.bounds; return { B, W: B.maxX - B.minX, D: B.maxY - B.minY, cx: (B.minX + B.maxX) / 2, cz: (B.minY + B.maxY) / 2 }; };
/** 맵 밖 둘레에 n개를 고르게 놓는다. put(x, z, i, 가운데를 보는 각도) */
function ring(match, n, gap, spread, put) {
  const { W, D, cx, cz } = measure(match), P = 2 * (W + D);
  for (let i = 0; i < n; i++) {
    let s = ((i + rnd(i) * 0.6) / n) * P;
    const out = gap + rnd(i + 50) * spread;
    let x, z;
    if (s < W) { x = -W / 2 + s; z = -D / 2 - out; } else if ((s -= W) < D) { x = W / 2 + out; z = -D / 2 + s; } else if ((s -= D) < W) { x = W / 2 - s; z = D / 2 + out; } else { s -= W; x = -W / 2 - out; z = D / 2 - s; }
    put(cx + x, cz + z, i, Math.atan2(-z, -x));
  }
}
/** 충돌 구조물이 없는 빈 바닥인지(장식을 놓을 자리) */
const isFree = (match, x, z, r = 90) => !(match.highs ?? []).some((g) => !g.bridge && Math.abs(x - g.x) < g.w / 2 + r && Math.abs(z - g.y) < g.h / 2 + r)
  && !(match.covers ?? []).some((c) => Math.abs(x - c.x) < c.w / 2 + r && Math.abs(z - c.y) < c.h / 2 + r) && !(match.pads ?? []).some((p) => Math.hypot(x - p.x, z - p.y) < r + 90);
/** 맵 안 빈 바닥에 n개를 흩어 놓는다(시작 자리는 비운다) */
function scatter(match, n, seed, r, put) {
  const { B, W, D } = measure(match);
  let made = 0;
  for (let i = 0; made < n && i < n * 12; i++) {
    const x = B.minX + rnd(i * 3 + seed) * W, z = B.minY + rnd(i * 7 + seed * 5) * D;
    if ((x > -100 && x < 1700 && z > -100 && z < 1100) || !isFree(match, x, z, r)) continue;
    put(x, z, made++);
  }
}
/** 가장자리 울타리(이동 범위 끝): put(가운데 x, z, 길이, 가로인지) */
function border(match, gap, put) {
  const { B, W, D, cx, cz } = measure(match);
  put(cx, B.minY - gap, W + gap * 2, true); put(cx, B.maxY + gap, W + gap * 2, true); put(B.minX - gap, cz, D + gap * 2, false); put(B.maxX + gap, cz, D + gap * 2, false);
}
const ground = (group, name, match, extra, tint, y = 0) => { const { W, D, cx, cz } = measure(match); const m = floor(name, W + extra * 2, D + extra * 2, [cx, y, cz], { tint }); group.add(m); return m; };
/** 불꽃(움직임): 겹친 원뿔 셋이 일렁인다 */
function flames(group, spots) {
  const looks = ['#FF6A1E', '#FFB03A', '#FFF0A0'].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
  const list = spots.map(([x, y, z, k]) => {
    const g = new THREE.Group();
    looks.forEach((m, i) => g.add(at(new THREE.Mesh(new THREE.ConeGeometry(26 - i * 7, 110 - i * 26, 8, 1, true), m), 0, 50 - i * 10, 0)));
    g.position.set(x, y, z); g.scale.setScalar(k); group.add(g);
    return g;
  });
  return { moving: list, update(time, still) { if (!still) list.forEach((g, i) => { g.children.forEach((c, j) => { c.scale.y = 1 + Math.sin(time * (9 + j * 3) + i * 2 + j) * 0.25; c.position.x = Math.sin(time * 7 + i + j * 2) * 4; }); }); } };
}
/** 하늘로 오르는 연기 기둥(그림 여러 장이 천천히 떠오른다) */
function smoke(group, tools, spots, color = '#2A2622') {
  const looks = tools.cloudMaterials(color, '#0E0C0A', 0.5), puffs = [];
  for (const [x, z, k] of spots) for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(looks[i % looks.length]); s.position.set(x, i * 260 * k, z); s.userData = { x, z, k, i }; group.add(s); puffs.push(s); }
  return { moving: puffs, update(time, still) { for (const s of puffs) { const { x, z, k, i } = s.userData, t = ((still ? 0 : time * 0.05) + i / 6) % 1; s.position.set(x + t * 420 * k, 80 + t * 1700 * k, z + Math.sin(i * 2 + t * 4) * 60); s.scale.set((260 + t * 900) * k, (240 + t * 700) * k, 1); } } };
}

/** 성벽: 풀밭과 흙길, 성을 두른 해자, 천막과 깃발, 먼 산과 숲 */
function rampart(group, match, tools) {
  const { W, D, cx, cz } = measure(match);
  tools.setFog(6000, 21000);
  ground(group, 'grass', match, 5000);
  group.add(floor('paving', 5160, 3960, [cx, 1.2, cz], { tint: '#D8CDB4' }), floor('mud', 420, D, [cx, 2, cz], { tint: '#DCC8A4' }), floor('mud', W, 420, [cx, 2.2, cz], { tint: '#DCC8A4' }));
  // 해자: 성문 앞 길에서 끊긴 물길
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    group.add(floor('water', 2700, 170, [cx + e * 1600, 2.6, cz + s * 2370]), floor('water', 170, 2100, [cx + e * 2970, 2.8, cz + s * 1260]));
    for (const q of [-1, 1]) group.add(at(box(2700, 16, 18, mat('#8E8472', { rough: 1 })), cx + e * 1600, 6, cz + s * 2370 + q * 92), at(box(18, 16, 2100, mat('#8E8472', { rough: 1 })), cx + e * 2970 + q * 92, 6, cz + s * 1260));
  }
  // 바깥 진영의 천막과 깃대, 투석기
  scatter(match, 16, 5, 170, (x, z, i) => {
    if (Math.abs(x - cx) < 3000 && Math.abs(z - cz) < 2300) return;
    const cloth = mat(['#B23A32', '#E8DFC8', '#2F5A8C'][i % 3], { rough: 0.95 });
    group.add(at(cone(130, 170, cloth, 8), x, 145, z), at(cyl(112, 122, 62, mat('#EFE6D0', { rough: 1 }), 8), x, 31, z), at(cyl(3, 3, 90, mat('#5A3E22')), x, 260, z), at(box(46, 26, 3, cloth), x + 24, 288, z));
  });
  scatter(match, 46, 91, 100, (x, z, i) => { if (Math.abs(x - cx) > 3050 || Math.abs(z - cz) > 2450) tree(group, x, 0, z, 0.8 + rnd(i) * 0.7, i, ['#4F8A3C', '#6B9A42', '#3E7434'][i % 3]); });
  ring(match, 130, 140, 1400, (x, z, i) => (i % 3 ? tree(group, x, 0, z, 1.2 + rnd(i) * 1.1, i, ['#4A7F38', '#5E8F3E'][i % 2]) : pine(group, x, 0, z, 1.5 + rnd(i))));
  ring(match, 26, 5200, 2600, (x, z, i) => group.add(at(cone(2400 + rnd(i) * 1500, 1700 + rnd(i + 3) * 1900, mat(['#6E8A78', '#7F9688'][i % 2], { rough: 1 }), 7), x, 500, z, { ry: i })));
  // 성벽 위 횃불과 본성의 긴 깃발
  const spots = [];
  for (const s of [-1, 1]) for (const e of [-1, 1]) spots.push([cx + e * 330, 300, cz + s * 1960, 0.7], [cx + e * 2560, 300, cz + s * 330, 0.7], [cx + e * 1280, 330, cz + s * 180, 0.8]);
  for (const [x, y, z] of spots) group.add(at(cyl(7, 4, 60, mat('#3A2A1C')), x, y - 28, z));
  const flags = [];
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const f = box(4, 330, 150, mat(e > 0 ? '#A3242B' : '#24489A', { rough: 0.95 })); at(f, cx + s * 1284, 400, cz + e * 150); group.add(f); flags.push(f); }
  const fire = flames(group, spots);
  return { moving: [...fire.moving, ...flags], update(m, time, still) { fire.update(time, still); if (!still) flags.forEach((f, i) => { f.rotation.z = Math.sin(time * 1.4 + i) * 0.03; }); } };
}

/** 얼음묘지: 눈밭과 철 울타리, 앙상한 나무, 얼음 등불, 오로라와 내리는 눈 */
function icegrave(group, match, tools) {
  const { W, D, cx, cz } = measure(match);
  tools.setFog(1500, 9500);
  ground(group, 'snow', match, 6000);
  group.add(floor('ice', 1500, 1500, [cx, 1, cz], { tint: '#D8F0FF' }), floor('paving', 260, D, [cx, 1.6, cz], { tint: '#B9CFE0' }));
  const iron = mat('#2A3542', { metal: 0.6, rough: 0.5 }), ice = mat('#CFEFFF', { emissive: '#4FB4E8', rough: 0.2 });
  border(match, 70, (x, z, len, flat) => {
    for (const y of [60, 190]) group.add(at(flat ? box(len, 7, 7, iron) : box(7, 7, len, iron), x, y, z));
    for (let k = -len / 2; k <= len / 2; k += 64) group.add(at(cyl(4, 4, 230, iron, 5), flat ? x + k : x, 115, flat ? z : z + k), at(cone(8, 24, iron, 4), flat ? x + k : x, 240, flat ? z : z + k));
    for (let k = -len / 2; k <= len / 2; k += 640) group.add(at(skin('stone', 80, 290, 80, { tint: '#9FB6C8' }), flat ? x + k : x, 145, flat ? z : z + k), at(ball(30, ice), flat ? x + k : x, 320, flat ? z : z + k));
  });
  // 앙상한 나무(가지만)와 등불
  const bark = mat('#26303A', { rough: 1 });
  scatter(match, 34, 17, 80, (x, z, i) => {
    group.add(at(cyl(9, 17, 230, bark, 7), x, 115, z, { rz: (rnd(i) - 0.5) * 0.2 }));
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + i, L = 90 + rnd(k + i) * 70; group.add(at(cyl(2, 6, L, bark, 5), x + Math.cos(a) * L * 0.35, 190 + k * 14, z + Math.sin(a) * L * 0.35, { rz: -Math.cos(a) * 0.9, rx: Math.sin(a) * 0.9 })); }
  });
  scatter(match, 26, 61, 60, (x, z) => group.add(at(cyl(5, 7, 150, iron, 6), x, 75, z), at(box(34, 40, 34, ice), x, 166, z), at(cone(30, 24, iron, 4), x, 198, z, { ry: 0.78 })));
  ring(match, 120, 160, 1500, (x, z, i) => pine(group, x, 0, z, 1.2 + rnd(i) * 1.3, true));
  ring(match, 22, 4600, 2600, (x, z, i) => group.add(at(cone(2100 + rnd(i) * 1300, 1900 + rnd(i + 9) * 2400, mat('#9DBAD0', { rough: 0.9 }), 6), x, 500, z, { ry: i })));
  // 오로라: 하늘에 드리운 초록·보라 띠
  const veils = [];
  for (let i = 0; i < 4; i++) {
    const tex = tools.canvasTexture(512, 128, (g, w, h) => { for (let x = 0; x < w; x += 3) { const k = Math.sin((x / w) * Math.PI) ** 2 * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.021 + i) * Math.sin(x * 0.007 + i * 2))); const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.25, `rgba(${i % 2 ? '150,110,255' : '90,255,180'},${0.55 * k})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x, 0, 3, h); } });
    const v = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, 3200), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    v.position.set(cx, 4600 + i * 300, cz + (i - 1.5) * D * 0.8); v.rotation.x = 0.25; group.add(v); veils.push(v);
  }
  const snow = tools.makeRain(group, 1100, { color: '#FFFFFF', speed: 110, snow: true, top: 800 });
  return { moving: veils, update(m, time, still, dt) { snow.update(time, still, dt); if (!still) veils.forEach((v, i) => { v.position.x = cx + Math.sin(time * 0.05 + i) * 700; v.material.opacity = 0.65 + Math.sin(time * 0.4 + i * 2) * 0.3; }); } };
}

/** 전쟁터: 포탄 구덩이와 철조망, 불타는 잔해와 연기, 먼 도시의 폐허와 섬광 */
function battlefield(group, match, tools) {
  tools.setFog(2200, 13000);
  ground(group, 'mud', match, 7000);
  // 포탄 구덩이: 어두운 웅덩이와 둘레 흙
  const rim = mat('#4A3B2B', { rough: 1 }), pool = mat('#2B2A26', { rough: 0.2, metal: 0.3 });
  scatter(match, 46, 23, 130, (x, z, i) => { const r = 60 + rnd(i) * 90, t = new THREE.Mesh(new THREE.TorusGeometry(r, 15, 6, 18), rim); t.scale.z = 0.7; group.add(at(t, x, 0, z, { rx: Math.PI / 2 }), at(cyl(r, r, 2, i % 3 ? rim : pool, 18), x, 1, z)); });
  // 철조망과 대전차 장애물
  const wire = mat('#6B625A', { metal: 0.7, rough: 0.5 });
  scatter(match, 26, 71, 150, (x, z, i) => {
    const flat = i % 2, L = 330;
    for (let k = 0; k < 9; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(34, 1.6, 4, 12), wire); at(t, flat ? x - L / 2 + k * 41 : x, 34, flat ? z : z - L / 2 + k * 41, { ry: flat ? 1.2 : 0.35 }); group.add(t); }
    for (const s of [-1, 0, 1]) for (const q of [-1, 1]) group.add(at(box(6, 96, 6, wire), flat ? x + s * L / 2 : x, 40, flat ? z : z + s * L / 2, { rz: flat ? 0 : q * 0.6, rx: flat ? q * 0.6 : 0 }));
  });
  const beam = mat('#5A5048', { metal: 0.6, rough: 0.6 });
  scatter(match, 24, 131, 90, (x, z, i) => { for (const [rx, rz] of [[0.78, 0], [-0.78, 0], [0, 0.95]]) group.add(at(box(13, 150, 13, beam), x, 48, z, { rx, rz, ry: i })); });
  scatter(match, 30, 211, 70, (x, z, i) => group.add(at(cyl(8, 15, 110 + rnd(i) * 130, mat('#2A231C', { rough: 1 }), 6), x, 60, z, { rz: (rnd(i + 2) - 0.5) * 0.4 })));
  // 먼 폐허
  ring(match, 70, 1500, 3400, (x, z, i, turn) => {
    const w = 380 + rnd(i) * 420, h = 420 + rnd(i + 8) * 1200;
    group.add(at(skin('ruin', w, h, 340, { tint: '#8A7C70' }), x, h / 2 - 30, z, { ry: turn }));
    for (let k = 0; k < 4; k++) group.add(at(skin('ruin', w * 0.22, 160 + rnd(i + k) * 260, 320, { tint: '#8A7C70' }), x + Math.cos(turn) * (k - 1.5) * w * 0.25, h, z - Math.sin(turn) * (k - 1.5) * w * 0.25, { ry: turn }));
  });
  const wrecks = (match.highs ?? []).filter((g) => g.skin === 'wreck');
  const fire = flames(group, wrecks.map((g, i) => [g.x - 40, g.height - 14, g.y, 0.7 + (i % 3) * 0.3]));
  const fumes = smoke(group, tools, [...wrecks.filter((_, i) => i % 2 === 0).map((g) => [g.x, g.y, 0.8]), [-6500, -4500, 3], [7600, 5200, 3.4], [6800, -5400, 2.8], [-6200, 5600, 3]]);
  // 먼 포격의 섬광과 하늘을 훑는 탐조등
  const flash = new THREE.PointLight('#FFB060', 0, 30000, 0.6); flash.position.set(-7000, 900, -6000); group.add(flash);
  const beams = [-1, 1].map((s) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(260, 26, 7000, 14, 1, true), new THREE.MeshBasicMaterial({ color: '#FFF1CC', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); b.geometry.translate(0, 3500, 0); b.position.set(800 + s * 6200, 0, 500 - s * 5200); group.add(b); return b; });
  return { moving: [...fire.moving, ...fumes.moving, ...beams, flash], update(m, time, still) {
    fire.update(time, still); fumes.update(time, still);
    if (still) return;
    beams.forEach((b, i) => { b.rotation.set(Math.sin(time * 0.25 + i * 2) * 0.5, 0, Math.cos(time * 0.2 + i) * 0.5); });
    const k = (time * 0.37) % 1; flash.intensity = k < 0.06 ? 5 * rnd(Math.floor(time * 20)) : 0;
  } };
}

/** 쇄빙선: 얼어붙은 바다, 배 둘레의 갈라진 검은 물, 멀리 하얀 안개 속 빙산 */
function icebreaker(group, match, tools) {
  // 먼 곳은 하얀 안개에 가려 흐릿하다(글에 적힌 대로): 가까운 배와 기지는 보이고 끝은 뿌옇다
  tools.setFog(1300, 7200);
  ground(group, 'seaice', match, 9000);
  const SX = 800 - 2500, BX = 800 + 2500, cz = 500;
  // 배가 깨고 온 물길(검은 물)과 떠 있는 얼음 조각
  const shard = mat('#F2F8FC', { rough: 0.6 });
  group.add(floor('water', 1000, 9000, [SX, 1.4, cz + 5900], { tint: '#6F93A8' }), floor('water', 940, 4300, [SX, 1.2, cz], { tint: '#6F93A8' }));
  for (let i = 0; i < 130; i++) { const z = cz + 2100 + rnd(i) * 6500, x = SX + (rnd(i + 200) - 0.5) * 920; group.add(at(cyl(24 + rnd(i + 5) * 60, 30 + rnd(i + 5) * 60, 14, shard, 5 + (i % 3)), x, 5, z, { ry: i })); }
  for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1; group.add(at(box(60 + rnd(i) * 90, 40 + rnd(i + 3) * 50, 50 + rnd(i + 7) * 60, shard), SX + s * (470 + rnd(i + 11) * 60), 18, cz - 2100 + i * 70, { rx: rnd(i) - 0.5, ry: i, rz: rnd(i + 1) - 0.5 })); }
  // 먼 빙산
  ring(match, 44, 700, 4200, (x, z, i) => { const r = 380 + rnd(i) * 700, h = 420 + rnd(i + 4) * 1300; for (let k = 0; k < 3; k++) group.add(at(cone(r * (1 - k * 0.25), h * (1 - k * 0.22), mat(k % 2 ? '#DDEEF8' : '#F1F8FC', { rough: 0.5 }), 5 + (i % 3)), x + (rnd(i + k) - 0.5) * r, h * 0.42, z + (rnd(i * 2 + k) - 0.5) * r, { ry: i + k })); });
  // 기지 둘레: 깃대, 설상차, 드럼통, 눈썰매, 활주로 불빛
  const red = mat('#D8402E', { rough: 0.7 }), dark = mat('#20242B', { rough: 0.7 }), white = mat('#F4F6F8', { rough: 0.6 }), amber = mat('#FFC45A', { emissive: '#FF9A1E' });
  for (const s of [-1, 1]) {
    group.add(at(box(230, 80, 120, red), BX - 900, 78, cz + s * 2000), at(box(110, 60, 112, white), BX - 860, 146, cz + s * 2000), at(box(250, 40, 34, dark), BX - 900, 22, cz + s * 2000 + 50), at(box(250, 40, 34, dark), BX - 900, 22, cz + s * 2000 - 50));
    for (let i = 0; i < 7; i++) group.add(at(cyl(26, 26, 74, i % 3 ? mat('#2F6FB4', { metal: 0.4 }) : red, 14), BX - 420 + (i % 4) * 58, 37, cz + s * (2230 + Math.floor(i / 4) * 60)));
    for (let i = 0; i < 9; i++) group.add(at(cyl(5, 5, 40, dark, 6), BX - 1250, 20, cz + s * (450 + i * 210)), at(ball(9, amber, 8, 6), BX - 1250, 44, cz + s * (450 + i * 210)));
    ['#D8402E', '#2F6FB4', '#F2C23A', '#3E8A4A', '#F4F6F8'].forEach((c, i) => group.add(at(cyl(4, 4, 280, white, 6), BX - 620, 140, cz + s * (150 + i * 70)), at(box(3, 40, 64, mat(c, { rough: 0.9 })), BX - 620, 252, cz + s * (150 + i * 70) + 34)));
  }
  const lamp = ball(15, mat('#FF4A34', { emissive: '#FF2A1A' })); at(lamp, BX + 120, 420 + 420 + 40, cz); group.add(lamp);
  const snow = tools.makeRain(group, 900, { color: '#FFFFFF', speed: 170, snow: true, top: 800 });
  return { moving: [lamp], update(m, time, still, dt) { snow.update(time, still, dt); lamp.visible = still || Math.sin(time * 3) > -0.2; } };
}

/** 대형쇼핑몰: 대리석 바닥, 유리 천장으로 드는 햇빛, 늘어진 현수막과 등, 층마다 화분 */
function mall(group, match, tools) {
  const { B, W, D, cx, cz } = measure(match), H = match.ceiling;
  tools.setFog(3800, 15000);
  group.add(floor('marble', W + 200, D + 200, [cx, 0, cz]));
  const steel = mat('#D9DEE4', { metal: 0.7, rough: 0.3 }), gold = mat('#D9B25A', { metal: 0.7, rough: 0.3 }), glow = mat('#FFF1CC', { emissive: '#FFE1A0' });
  // 바닥 무늬(둥근 별)와 양탄자
  for (const [r, c] of [[620, '#B98A4A'], [580, '#F0E9DC'], [430, '#8C5A3A'], [400, '#E4D8C4']]) group.add(at(cyl(r, r, 1.4, mat(c, { rough: 0.25 }), 48), cx, 1 + (620 - r) * 0.004, cz));
  for (let i = 0; i < 8; i++) group.add(at(box(700, 1.5, 60, mat(i % 2 ? '#B98A4A' : '#8C5A3A', { rough: 0.3 })), cx, 3.2, cz, { ry: (i * Math.PI) / 8 }));
  // 유리 지붕의 뼈대와 하늘빛 판
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(W + 300, D + 300), new THREE.MeshBasicMaterial({ color: '#CFE8F8', side: THREE.DoubleSide, fog: false }));
  group.add(at(sky, cx, H + 30, cz, { rx: Math.PI / 2 }));
  for (let x = B.minX; x <= B.maxX; x += 290) group.add(at(box(18, 46, D, steel), x, H + 4, cz));
  for (let z = B.minY; z <= B.maxY; z += 290) group.add(at(box(W, 30, 14, steel), cx, H + 6, z));
  // 현수막·매단 등
  const signs = ['BIG SALE', 'NEW OPEN', '50% OFF', 'WEEKEND'], banners = [];
  for (let i = 0; i < 8; i++) {
    const tex = tools.canvasTexture(256, 640, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); const c = [['#E8503A', '#8E1F2F'], ['#2F6FB4', '#16305E'], ['#E0A22A', '#A3541E'], ['#54B06A', '#1E5A46']][i % 4]; q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#FFF6DC'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; signs[i % 4].split(' ').forEach((t, k) => g.fillText(t, w / 2, 250 + k * 74)); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40); });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(190, 470), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
    const a = (i / 8) * Math.PI * 2 + 0.39; at(b, cx + Math.cos(a) * 1250, H - 320, cz + Math.sin(a) * 880, { ry: -a + Math.PI / 2 }); group.add(b); banners.push(b);
  }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, x = cx + Math.cos(a) * 1500, z = cz + Math.sin(a) * 1050; group.add(at(cyl(2, 2, 260, steel, 5), x, H - 130, z), at(ball(42, glow), x, H - 290, z)); }
  for (const [r, y] of [[300, H - 260], [220, H - 330], [130, H - 390]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 9, 8, 48), gold); group.add(at(t, cx, y, cz, { rx: Math.PI / 2 })); for (let i = 0; i < r / 12; i++) { const a = (i / (r / 12)) * Math.PI * 2; group.add(at(ball(10, glow, 8, 6), cx + Math.cos(a) * r, y - 18, cz + Math.sin(a) * r)); } }
  // 1층 화분 야자수
  for (const [x, z] of [[-1300, -1050], [1300, 1050], [-1300, 1050], [1300, -1050], [-900, 0], [900, 0]]) { const px = cx + x * 1.05, pz = cz + z; if (!isFree(match, px, pz, 60)) continue; group.add(at(cyl(54, 42, 60, mat('#EDE7DB', { rough: 0.4 }), 18), px, 30, pz)); palm(group, px, 50, pz, 1.1, x); }
  return { moving: banners, update(m, time, still) { if (!still) banners.forEach((b, i) => { b.userData.z ??= b.rotation.z; b.rotation.z = b.userData.z + Math.sin(time * 0.8 + i) * 0.02; }); } };
}

/** 마리나 베이 샌즈: 만의 물, 불 켜진 도시, 대관람차와 유람선, 레이저 빛기둥 */
function sands(group, match, tools) {
  const { B, W, D, cx, cz } = measure(match);
  tools.setFog(6000, 26000);
  group.add(floor('paving', W + 500, D + 500, [cx, 0, cz], { tint: '#C9C6C0' }));
  const sea = floor('water', 60000, 60000, [cx, -60, cz], { tint: '#5E86A0' }); group.add(sea);
  // 물가 난간과 불빛
  const rail = mat('#C9D0D8', { metal: 0.7, rough: 0.3 }), glow = mat('#FFE2A8', { emissive: '#FFB84A' });
  border(match, 90, (x, z, len, flat) => { for (const y of [34, 62]) group.add(at(flat ? box(len, 6, 6, rail) : box(6, 6, len, rail), x, y, z)); for (let k = -len / 2; k <= len / 2; k += 260) group.add(at(cyl(5, 6, 180, rail, 6), flat ? x + k : x, 90, flat ? z : z + k), at(ball(17, glow, 10, 8), flat ? x + k : x, 190, flat ? z : z + k)); });
  group.add(floor('grass', 2300, D - 200, [cx - 2700, 1, cz], { tint: '#B8D8A0' }), floor('planks', 700, D - 200, [cx + 1500, 1.4, cz], { tint: '#D8BE98' }));
  scatter(match, 60, 37, 70, (x, z, i) => (x < cx - 1300 ? tree(group, x, 0, z, 0.8 + rnd(i) * 0.5, i, ['#3F7F3A', '#C7638F', '#5E9A46'][i % 3]) : palm(group, x, 0, z, 1 + rnd(i) * 0.5, i)));
  // 도시 스카이라인(물 건너)
  ring(match, 74, 2600, 3200, (x, z, i, turn) => { const h = 1100 + rnd(i) * 3600, b = tools.cityBuilding(420 + rnd(i + 5) * 420, h, 420, i); b.position.set(x, -60, z); b.rotation.y = turn; group.add(b); });
  // 대관람차
  const wheel = new THREE.Group(), R = 900, white = mat('#F2F6FA', { metal: 0.4, rough: 0.3 });
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R, 16, 8, 72), white), new THREE.Mesh(new THREE.TorusGeometry(R * 0.94, 8, 6, 72), mat('#8DF3FF', { emissive: '#27C6E8' })));
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; wheel.add(at(box(R * 1.9, 4, 4, white), 0, 0, 0, { rz: a / 2 }), at(box(70, 60, 60, glow), Math.cos(a) * R * 1.04, Math.sin(a) * R * 1.04, 0)); }
  const spin = new THREE.Group(); spin.add(wheel); spin.position.set(cx + 700, R + 60, B.minY - 1500); group.add(spin);
  for (const s of [-1, 1]) group.add(at(box(40, R * 1.2, 40, white), cx + 700 + s * 260, R / 2, B.minY - 1500 + 60, { rz: s * 0.28 }));
  // 유람선 둘
  const boats = [0, 1].map((i) => { const b = new THREE.Group(); b.add(at(box(420, 60, 120, white), 0, 10, 0), at(box(300, 60, 96, mat('#B5382E')), -10, 66, 0), at(box(240, 8, 90, glow), -10, 100, 0)); b.position.set(cx, -40, i ? B.maxY + 800 : B.minY - 600); group.add(b); return b; });
  // 호텔 지붕에서 쏘는 레이저
  const lasers = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(26, 6, 9000, 8, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? '#7FE7FF' : '#C79BFF', transparent: true, opacity: 0.16, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.geometry.translate(0, 4500, 0); m.position.set(cx + 2700, 1600, cz + (i - 2.5) * 700); group.add(m); return m; });
  return { moving: [spin, ...boats, ...lasers, sea], update(m, time, still) {
    if (still) return;
    wheel.rotation.z = time * 0.03;
    boats.forEach((b, i) => { b.position.x = cx + Math.sin(time * 0.03 + i * 2) * 3600; b.rotation.y = Math.cos(time * 0.03 + i * 2) > 0 ? 0 : Math.PI; b.position.y = -40 + Math.sin(time + i) * 5; });
    lasers.forEach((l, i) => { l.rotation.set(Math.sin(time * 0.35 + i) * 0.6, 0, Math.cos(time * 0.28 + i * 1.7) * 0.6 + 0.35); });
    sea.position.x = cx + Math.sin(time * 0.05) * 60;
  } };
}

/** 미로: 자갈길과 화단, 조각상과 새, 둘레의 큰 정원 숲과 먼 저택 */
function maze(group, match, tools) {
  const { B, cx, cz } = measure(match);
  tools.setFog(6000, 20000);
  ground(group, 'grass', match, 5000);
  ground(group, 'paving', match, 0, '#E8DCC0', 1);
  group.add(at(cyl(420, 420, 2, mat('#C9B48A', { rough: 0.9 }), 40), cx, 1.6, cz), at(cyl(300, 300, 2, mat('#9AB86A', { rough: 1 }), 40), cx, 2.4, cz));
  border(match, 65, (x, z, len, flat) => group.add(at(skin('hedge', flat ? len : 130, 620, flat ? 130 : len), x, 310, z)));
  // 이정표와 석상, 등불
  const stone = mat('#D9D6CC', { rough: 0.8 }), iron = mat('#2C2E33', { metal: 0.6, rough: 0.5 }), glow = mat('#FFE9B0', { emissive: '#FFC04A' });
  scatter(match, 34, 43, 60, (x, z, i) => {
    if (i % 3 === 0) group.add(at(box(70, 90, 70, stone), x, 45, z), at(cyl(20, 30, 90, stone, 10), x, 135, z), at(ball(26, stone), x, 200, z), at(box(90, 14, 14, stone), x, 160, z, { ry: i }));
    else group.add(at(cyl(5, 8, 190, iron, 6), x, 95, z), at(box(34, 44, 34, glow), x, 208, z), at(cone(32, 22, iron, 4), x, 240, z, { ry: 0.78 }));
  });
  ring(match, 120, 260, 1700, (x, z, i) => tree(group, x, 0, z, 2 + rnd(i) * 1.4, i, ['#4F8A3C', '#5E9A46', '#3E7434'][i % 3]));
  // 먼 저택
  const wall = '#EFE3CC';
  group.add(at(skin('siding', 3000, 1100, 700, { tint: wall }), cx, 550, B.minY - 2600), at(box(3100, 60, 800, mat('#5A6A78')), cx, 1120, B.minY - 2600));
  for (const s of [-1, 0, 1]) group.add(at(cyl(260, 260, 1700, mat(wall, { rough: 0.8 }), 18), cx + s * 1400, 850, B.minY - 2400), at(cone(330, 560, mat('#5A6A78', { rough: 0.8 }), 18), cx + s * 1400, 1960, B.minY - 2400));
  const looks = tools.cloudMaterials('#FFFFFF', '#C9DAEC', 0.85), birds = [];
  for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(looks[i % 3]); const a = i * 0.39, r = 9000 + rnd(i) * 5000; s.position.set(cx + Math.cos(a) * r, 3200 + rnd(i + 4) * 2200, cz + Math.sin(a) * r); s.scale.set(3600, 1500, 1); group.add(s); birds.push(s); }
  return { moving: birds, update(m, time, still, dt) { if (!still) for (const s of birds) s.position.x += 10 * dt; } };
}

/** 좀비 모드: 밤의 고속도로. 가로등 불빛 웅덩이, 광고판, 버려진 차, 중앙분리대, 먼 도시 불빛 */
const ADS = [
  ['HAHAHA COLA', '시원하게 한 캔!', '#C9242B', '#FFF3D8'], ['좀비 보험', '물려도 안심', '#1F6B45', '#F2FFE8'], ['총 게임', '지금 바로 대결!', '#16305E', '#FFD34D'], ['우주 피자', '30분 안에 배달', '#D9731E', '#FFF6DC'],
  ['달빛 호텔', '다음 출구 2km', '#3E2A6B', '#E8DCFF'], ['빠른 정비소', '타이어 · 오일', '#2C2E33', '#F2C23A'], ['행복 병원', '24시간 응급실', '#EEF6FA', '#C9242B'], ['미로 정원', '길을 잃어 보세요', '#2C5224', '#E9FFD8'],
];
function highway(group, match, tools) {
  const { B, W, cx, cz } = measure(match);
  tools.setFog(900, 6800);
  group.add(floor('grass', W + 9000, 9000, [cx, -6, cz], { tint: '#6E7A64' }), floor('asphalt', W + 9000, B.maxY - B.minY + 160, [cx, 0, cz], { tint: '#A9ACB4' }));
  const white = mat('#D8DADF', { rough: 0.8 }), yellow = mat('#E8B23A', { rough: 0.8 }), steel = mat('#8A93A0', { metal: 0.7, rough: 0.4 });
  const L = W + 8000, lane = (B.maxY - B.minY) / 8;
  for (let i = 1; i < 8; i++) { if (i === 4) continue; for (let x = cx - L / 2; x < cx + L / 2; x += 260) group.add(at(box(130, 1, 9, white), x, 0.8, B.minY + lane * i)); }
  for (const s of [-1, 1]) {
    group.add(at(box(L, 1, 12, yellow), cx, 0.8, cz + s * 46), at(box(L, 1, 12, white), cx, 0.8, cz + s * (lane * 4 - 30)));
    // 가드레일
    group.add(at(box(L, 34, 8, steel), cx, 62, cz + s * (lane * 4 + 52)));
    for (let x = cx - L / 2; x < cx + L / 2; x += 200) group.add(at(box(10, 74, 14, steel), x, 37, cz + s * (lane * 4 + 58)));
  }
  // 가로등: 기둥과 불빛, 바닥의 불빛 웅덩이
  const lampGlow = mat('#FFE2A0', { emissive: '#FFCB62' }), poolTex = tools.canvasTexture(256, 256, (g) => { const q = g.createRadialGradient(128, 128, 4, 128, 128, 126); q.addColorStop(0, 'rgba(255,205,120,.75)'); q.addColorStop(0.5, 'rgba(255,180,90,.26)'); q.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
  const pool = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });
  const cones = new THREE.MeshBasicMaterial({ color: '#FFCF80', transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const lights = [], flicker = [];
  let n = 0;
  for (let x = cx - L / 2; x <= cx + L / 2; x += 900) for (const s of [-1, 1]) {
    const px = x + (s > 0 ? 450 : 0), z = cz + s * (lane * 4 + 90), dir = -s;
    group.add(at(cyl(9, 15, 560, steel, 8), px, 280, z), at(box(9, 9, 260, steel), px, 556, z + dir * 122), at(box(40, 14, 96, steel), px, 552, z + dir * 250), at(box(30, 6, 80, lampGlow), px, 543, z + dir * 250));
    if (px < B.minX - 1500 || px > B.maxX + 1500) continue;
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), pool.clone()); at(spot, px, 1.6, z + dir * 270, { rx: -Math.PI / 2 }); group.add(spot);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(30, 330, 540, 18, 1, true), cones); at(c, px, 270, z + dir * 250); group.add(c);
    if (n++ % 5 === 3) flicker.push(spot, c);
  }
  // 광고판
  const boards = [];
  ADS.forEach(([title, sub, dark, light], i) => {
    const s = i % 2 ? 1 : -1, x = B.minX + 300 + (i / ADS.length) * (W + 200), z = cz + s * (lane * 4 + 420);
    const tex = tools.canvasTexture(1024, 460, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, dark); q.addColorStop(1, dark === '#EEF6FA' ? '#CFE4EE' : '#0E1018'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = light; for (let k = 0; k < 9; k++) { g.globalAlpha = 0.1; g.beginPath(); g.arc(780 + rnd(i + k) * 200, rnd(i * 3 + k) * h, 30 + rnd(k) * 90, 0, 7); g.fill(); } g.globalAlpha = 1; g.font = 'bold 132px sans-serif'; g.textBaseline = 'middle'; g.fillText(title, 56, 180, 900); g.font = '64px sans-serif'; g.fillText(sub, 60, 330, 880); g.strokeStyle = light; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28); });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1060, 476), new THREE.MeshStandardMaterial({ map: tex, emissive: '#FFFFFF', emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.8 }));
    const turn = s > 0 ? Math.PI : 0;
    group.add(at(face, x, 640, z - s * 14, { ry: turn }), at(box(1090, 506, 20, steel), x, 640, z), at(cyl(26, 30, 420, steel, 10), x - 300, 200, z), at(cyl(26, 30, 420, steel, 10), x + 300, 200, z));
    for (const k of [-360, 0, 360]) group.add(at(box(8, 8, 130, steel), x + k, 372, z - s * 70), at(box(50, 14, 24, lampGlow), x + k, 380, z - s * 132));
    if (i % 3 === 1) boards.push(face);
  });
  // 버려진 차의 비상등과 연기, 갓길 나무, 먼 도시
  const smokes = smoke(group, tools, (match.highs ?? []).filter((g) => g.smoke).map((g) => [g.x, g.y, 0.35]), '#5A5A60');
  for (let i = 0; i < 90; i++) { const s = i % 2 ? 1 : -1, x = cx - L / 2 + rnd(i) * L, z = cz + s * (lane * 4 + 700 + rnd(i + 30) * 1900); if (i % 3) pine(group, x, -6, z, 1.6 + rnd(i) * 1.2); else tree(group, x, -6, z, 1.6 + rnd(i), i, '#2C4A2C'); }
  for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1, h = 800 + rnd(i) * 2200, b = tools.cityBuilding(420, h, 420, i + 3); b.position.set(cx - L / 2 + (i / 44) * L, -20, cz + s * (4200 + rnd(i + 8) * 1500)); group.add(b); }
  for (const x of [B.minX - 700, B.maxX + 700]) { // 초록 도로 표지판
    const tex = tools.canvasTexture(1024, 300, (g, w, h) => { g.fillStyle = '#0F6B3E'; g.fillRect(0, 0, w, h); g.strokeStyle = '#FFFFFF'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = '#FFFFFF'; g.font = 'bold 92px sans-serif'; g.fillText('↑ 도심   ↗ 공항', 70, 130); g.font = '62px sans-serif'; g.fillText('안전지대 0km · 출구 없음', 70, 236); });
    group.add(at(new THREE.Mesh(new THREE.PlaneGeometry(1300, 380), new THREE.MeshStandardMaterial({ map: tex, emissive: '#FFFFFF', emissiveMap: tex, emissiveIntensity: 0.35, side: THREE.DoubleSide })), x + (x < cx ? 16 : -16), 700, cz - lane * 2, { ry: x < cx ? Math.PI / 2 : -Math.PI / 2 }), at(box(20, 26, lane * 8 + 200, steel), x, 900, cz), at(box(26, 900, 26, steel), x, 450, cz - lane * 4 - 90), at(box(26, 900, 26, steel), x, 450, cz + lane * 4 + 90));
  }
  return { moving: [...smokes.moving, ...flicker, ...boards], update(m, time, still) {
    smokes.update(time, still);
    if (still) return;
    // 접촉이 나쁜 가로등 몇 개와 광고판이 깜빡인다
    flicker.forEach((f, i) => { f.visible = rnd(Math.floor(time * 9) + Math.floor(i / 2) * 31) > 0.22; });
    boards.forEach((b, i) => { b.material.emissiveIntensity = rnd(Math.floor(time * 7) + i * 17) > 0.12 ? 0.55 : 0.15; });
  } };
}

export const STAGE_BUILDERS = { rampart, icegrave, battlefield, icebreaker, mall, sands, maze, highway };

/** 무대마다 하늘과 빛(sky.js SKIES와 같은 꼴) */
const moon = (yaw, pitch, size = 18) => ({ yaw, pitch, color: '#BFD2FF', disc: '#F4F7FF', size });
export const STAGE_SKIES = {
  rampart: {
    sky: { stops: [[0, '#2F6FC4'], [0.55, '#7FB2E4'], [0.86, '#F2D8AE'], [1, '#F8C98A']], ground: '#7C8A5A', light: { yaw: -0.8, pitch: 0.36, color: '#FFE2A8', disc: '#FFF6DC', size: 30 }, clouds: { color: '#FFF3DE', shade: '#C9A98C', count: 34, from: 0.24, to: 0.46, size: 56, opacity: 0.8 } },
    sun: { color: '#FFDFAE', intensity: 3.1, dir: [0.62, 0.6, 0.5] }, hemi: ['#CFE2F8', '#8A8460', 1], env: 0.55, fog: '#D8CDB4',
  },
  icegrave: {
    sky: { stops: [[0, '#050B22'], [0.5, '#11284C'], [0.85, '#33628A'], [1, '#7FB4CC']], ground: '#8FB2C8', light: moon(0.6, 0.5, 26), stars: 900 },
    sun: { color: '#BFDCFF', intensity: 2, dir: [-0.42, 0.7, -0.5] }, hemi: ['#9CC4EC', '#7F9DB8', 1.35], env: 0.8, fog: '#7FA6BE',
  },
  battlefield: {
    sky: { stops: [[0, '#3A2E2A'], [0.5, '#7A5640'], [0.82, '#C9824A'], [1, '#F0A85A']], ground: '#3A2C20', light: { yaw: 2.4, pitch: 0.1, color: '#FF9A4A', disc: '#FFD9A0', size: 40 }, clouds: { color: '#8A6652', shade: '#2A1E1A', count: 70, from: 0.12, to: 0.47, size: 90, opacity: 0.8 } },
    sun: { color: '#FFB878', intensity: 2.7, dir: [-0.72, 0.5, 0.38] }, hemi: ['#D8B090', '#5A4636', 1.15], env: 0.55, fog: '#8E6A4C',
  },
  icebreaker: {
    sky: { stops: [[0, '#A9C6DC'], [0.55, '#D2E2EC'], [0.85, '#EEF4F8'], [1, '#F6FAFC']], ground: '#EAF1F5', light: { yaw: 0.4, pitch: 0.42, color: '#FFFFFF', size: 34 }, clouds: { color: '#FFFFFF', shade: '#C9D8E4', count: 40, from: 0.2, to: 0.48, size: 90, opacity: 0.7 } },
    sun: { color: '#FFF6E8', intensity: 2.2, dir: [0.5, 0.66, 0.45] }, hemi: ['#E8F2FA', '#BFD0DE', 1.1], env: 0.6, fog: '#EDF3F7',
  },
  mall: {
    sky: { stops: [[0, '#FFFFFF'], [0.6, '#E8EEF2'], [1, '#CFC8BC']], ground: '#B8AE9C', light: { yaw: 0.6, pitch: 1.3, color: '#FFFFFF', size: 90 } },
    sun: { color: '#FFF6E4', intensity: 2.3, dir: [0.3, 1, 0.24] }, hemi: ['#FFFFFF', '#C2B49C', 1.7], env: 0.8, fog: '#E4DED2',
  },
  sands: {
    sky: { stops: [[0, '#0A1030'], [0.5, '#2A2A66'], [0.8, '#7A4A8C'], [0.94, '#E07A7A'], [1, '#FFB48A']], ground: '#1E2440', light: moon(2.2, 0.55), stars: 500, clouds: { color: '#C98AB0', shade: '#3A2A5C', count: 30, from: 0.32, to: 0.47, size: 50, opacity: 0.5 }, city: '#FFB070' },
    sun: { color: '#E6C8FF', intensity: 2.2, dir: [-0.55, 0.7, 0.4] }, hemi: ['#B4B8F0', '#6A5A6E', 1.6], env: 0.75, fog: '#4A3E6E',
  },
  maze: {
    sky: { stops: [[0, '#2C74D0'], [0.6, '#86BEF0'], [1, '#E2F2FC']], ground: '#8AA86A', light: { yaw: 0.9, pitch: 0.8, color: '#FFFFFF', size: 26 }, clouds: { color: '#FFFFFF', shade: '#B8CCE0', count: 26, from: 0.26, to: 0.47, size: 54, opacity: 0.9 } },
    sun: { color: '#FFF3D8', intensity: 3.3, dir: [0.46, 0.82, 0.36] }, hemi: ['#D8EAFF', '#7F9A5E', 1.1], env: 0.55, fog: '#D6E8F2',
  },
  highway: {
    sky: { stops: [[0, '#03050E'], [0.6, '#0A1024'], [0.9, '#1E2440'], [1, '#3A3248']], ground: '#0C0E16', light: moon(-0.9, 0.46, 22), stars: 700, clouds: { color: '#39435E', shade: '#0A0E1C', count: 30, from: 0.24, to: 0.48, size: 74, opacity: 0.55 }, city: '#E08A50' },
    sun: { color: '#9FB6EA', intensity: 1.25, dir: [-0.4, 0.75, 0.42] }, hemi: ['#6F82B4', '#3E3A40', 1.05], env: 0.55, fog: '#10131F',
  },
};

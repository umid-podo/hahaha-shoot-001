import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { fuse, SOLID } from './assets3d.js';
import { tiledFloor, surface } from './surfaces.js';
import { box, cyl, cone, at, tree } from './skins.js';
import { itemGeometry } from './props.js';
import { glowSigns } from './posters.js';
import { makeVehicle } from './vehicles.js';
import { construct, addGlass, addPools, scatter, merged } from './hubstage.js';
import './stageprops.js';
import { stagePlan } from '../game/arenas.js';
import { MALL } from '../game/mall.js';
import { DAM } from '../game/resortdam.js';

/** 설계도로 지은 맵(대형쇼핑몰·고급 리조트·거대한 댐)의 3D 모습과 둘레 풍경 */
const rnd = (n) => { const v = Math.sin(n * 78.233 + 4.1) * 43758.5453; return v - Math.floor(v); };
const measure = (match) => { const B = match.bounds; return { B, W: B.maxX - B.minX, D: B.maxY - B.minY, cx: (B.minX + B.maxX) / 2, cy: (B.minY + B.maxY) / 2 }; };

/** 건물·가구·물건을 짓는다. 가구는 사람 가까이 있는 것만 그린다 */
function build(group, id, { extra = () => {}, lights = [] }) {
  const plan = stagePlan(id), shell = new THREE.Group(), detail = new THREE.Group();
  extra(shell);
  const glass = construct(plan, shell, detail);
  for (const c of plan.parked) { const v = makeVehicle(c.kind, c.color); v.position.set(c.x, 0, c.y); v.rotation.y = -c.turn; shell.add(v); }
  fuse(shell, { cell: 3000 }); fuse(detail, { cell: 1800, cast: false });
  addGlass(shell, glass, 3600); addPools(detail, plan.pools, 1800);
  const byItem = new Map(); for (const s of plan.spots) if (s.kind === 'item') { if (!byItem.has(s.item)) byItem.set(s.item, []); byItem.get(s.item).push([s.x, s.z, s.y, rnd(s.x) * 6, 1.25]); }
  group.add(shell, detail, ...[...byItem].map(([k, list]) => scatter(itemGeometry(k), SOLID, list, false)));
  for (const [x, h, y, k, r, c = '#FFD2A0'] of lights) { const l = new THREE.PointLight(c, k * 420000, r, 2); l.position.set(x, h, y); group.add(l); }
  return { plan, near(m) {
    const eyes = m.players.filter((p) => !p.ai && !p.zombie);
    for (const q of detail.children) { q.geometry.boundingSphere ?? q.geometry.computeBoundingSphere(); const b = q.geometry.boundingSphere; q.visible = !eyes.length || Math.min(...eyes.map((p) => Math.hypot(p.x - b.center.x, p.y - b.center.z))) - b.radius < 2600; }
  } };
}

/** 대형쇼핑몰: 도시의 중앙 쇼핑몰과 같은 건물, 길 건너 저녁 도시 */
function mall(group, match, tools) {
  const { B, W, cx, cy } = measure(match), x = cx, y = B.minY + MALL.back + MALL.h / 2;
  tools.setFog(4200, 17000);
  const s = build(group, 'mall', {
    extra(g) {
      g.add(tiledFloor('asphalt', 26000, 22000, [cx, 0, cy], { tint: '#A4A7AD' }), tiledFloor('paving', MALL.w + 700, MALL.h + 700, [x, 1, y], { tint: '#C9C6BE' }));
      for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r = 1 + rnd(i) * 0.25, h = 1300 + rnd(i + 7) * 2600, b = tools.cityBuilding(900 + rnd(i + 3) * 500, h, 900 + rnd(i + 5) * 500, i); b.position.set(cx + Math.cos(a) * 8600 * r, 0, cy + Math.sin(a) * 7200 * r); g.add(b); }
    },
    lights: [[x, 640, y, 1.1, 3000], [x - 2900, 560, y, 0.9, 2700], [x + 2900, 560, y, 0.9, 2700], [x + MALL.tower.x, 700, y + MALL.h / 2 + 420, 0.8, 2200]],
  });
  const wood = []; for (let i = 0; i < 22; i++) wood.push([cx + (Math.floor(i / 2) / 10 - 0.5) * W, 0, i % 2 ? B.maxY + 260 : B.minY - 260, i, 1.1]);
  group.add(scatter(merged((g) => tree(g, 0, 0, 0, 1.5, 3, '#4F7A3C')), SOLID, wood));
  glowSigns(0.6);
  return { moving: [...group.children], update: (m) => s.near(m) };
}

/** 리조트: 양옆의 모래밭과 바다, 뒤편의 푸른 산과 야자 숲, 떠다니는 요트 */
function resort(group, match, tools) {
  const { B, W, D, cx, cy } = measure(match);
  tools.setFog(7000, 30000);
  const s = build(group, 'resort', { extra(g) {
    g.add(tiledFloor('paving', W + 200, D + 1600, [cx, -1, cy], { tint: '#EFE2CA' }));
    for (const e of [-1, 1]) {
      g.add(at(box(1500, 40, D + 6000, mat('#F0DDB2', { rough: 1, metal: 0 })), cx + e * (W / 2 + 830), -24, cy));
      for (const q of [-1, 1]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(W + 3100, 30, 5200), surface('grass', '#A9C97E')), cx, -14, cy + q * (D / 2 + 3300)));
      for (let i = 0; i < 9; i++) { const h = 1400 + rnd(i + e * 5 + 9) * 2400; g.add(at(cone(1900 + rnd(i + 3) * 900, h, mat(i % 2 ? '#4F7F4A' : '#5F8F58', { rough: 1, metal: 0 }), 8), cx - 7000 + i * 1750, h / 2 - 100, cy + e * (D / 2 + 6200 + rnd(i) * 1200), { ry: i })); }
      for (let i = 0; i < 12; i++) { const px = cx + e * (W / 2 + 330 + rnd(i) * 200), pz = cy - D / 2 + (i + 0.5) * (D / 12); g.add(at(cyl(5, 5, 230, mat('#F4F1EA')), px, 115, pz), at(cone(140, 60, mat(['#E8503A', '#F2C23A', '#3AA6E8'][i % 3], { rough: 0.9 }), 10), px, 240, pz), at(box(150, 10, 62, mat('#FFFFFF')), px + 120, 30, pz + 60)); }
    }
  } });
  surface('hotel', '#F6EAD8').emissiveIntensity = 0.12; // 낮이라 객실 불빛은 약하게
  const sea = tiledFloor('water', 70000, 60000, [cx, -46, cy], { tint: '#4FC3DA' }); group.add(sea);
  const wood = []; for (let i = 0; i < 70; i++) { const q = i % 2 ? 1 : -1; wood.push([cx - W / 2 - 400 + rnd(i) * (W + 800), 0, cy + q * (D / 2 + 700 + rnd(i + 40) * 1500), i, 0.9 + rnd(i + 8) * 0.7]); }
  group.add(scatter(merged((g) => { g.add(at(cyl(11, 17, 330, mat('#9A7A50', { rough: 1, metal: 0 }), 7), 0, 165, 0)); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.add(at(box(180, 5, 40, mat(i % 2 ? '#3E8A4A' : '#58AA54', { rough: 1, metal: 0 })), Math.cos(a) * 82, 320 - (i % 2) * 14, Math.sin(a) * 82, { ry: -a, rz: -0.3 })); } }), SOLID, wood));
  const sail = merged((g) => { g.add(at(box(520, 70, 150, mat('#FFFFFF')), 0, 20, 0), at(cone(75, 200, mat('#FFFFFF'), 4), 350, 20, 0, { rz: -Math.PI / 2 }), at(cyl(7, 9, 800, mat('#C9B08A'), 6), 0, 420, 0), at(box(6, 640, 10, mat('#F4F6F8')), 10, 470, 0), at(cone(210, 660, mat('#F9FBFC', { rough: 1 }), 3), 90, 430, 0, { ry: 0.5 })); });
  const yachts = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(sail, SOLID); m.position.set(cx + (i % 2 ? 1 : -1) * (W / 2 + 3200 + i * 500), -30, cy - 2000 + i * 1300); group.add(m); return m; });
  return { moving: [...group.children], update(m, time, still) { s.near(m); if (still) return; sea.position.x = cx + Math.sin(time * 0.12) * 40; yachts.forEach((b, i) => { b.position.z = cy + Math.sin(time * 0.02 + i * 1.7) * 3000; b.rotation.y = Math.cos(time * 0.02 + i * 1.7) > 0 ? -Math.PI / 2 : Math.PI / 2; b.rotation.z = Math.sin(time * 0.8 + i) * 0.04; }); } };
}

/** 댐: 벽 뒤의 넓은 호수, 양옆의 바위 골짜기, 수문에서 쏟아지는 물과 물안개 */
function dam(group, match, tools) {
  const { B, W, D, cx, cy } = measure(match), H = DAM.crest, wallX = cx - DAM.wall;
  tools.setFog(6500, 27000);
  const s = build(group, 'dam', { extra(g) {
    const rock = ['#8E8674', '#7A7566', '#9C937E'].map((c) => mat(c, { rough: 1, metal: 0 })), green = mat('#5F7F4C', { rough: 1, metal: 0 });
    g.add(tiledFloor('mud', 9000, D + 9000, [cx + W / 2 + 4300, -4, cy], { tint: '#B8B08E' }), tiledFloor('water', 9000, 520, [cx + W / 2 + 4300, 2, cy], { tint: '#8FCBDC' }));
    for (const e of [-1, 1]) {
      g.add(tiledFloor('stone', W + 9000, 3000, [cx, -3, cy + e * (D / 2 + 1480)], { tint: '#A9A290' }));
      for (let i = 0; i < 26; i++) { const x = cx - W / 2 - 2600 + i * 520, k = Math.max(0.35, 1.25 - Math.max(0, x - wallX) / 9000), h = (1500 + rnd(i + e * 7 + 9) * 900) * k; g.add(at(cone(780 + rnd(i) * 380, h, rock[i % 3], 6), x, h / 2 - 60, cy + e * (D / 2 + 620 + rnd(i + 30) * 260), { ry: i * 1.3 }), at(cone(1300 + rnd(i + 4) * 500, h * 1.5, i % 2 ? green : rock[1], 7), x + 200, h * 0.75 - 80, cy + e * (D / 2 + 2000 + rnd(i + 60) * 600), { ry: i })); }
    }
    for (let i = 0; i < 12; i++) { const a = Math.PI / 2 + (i / 11) * Math.PI, h = 2600 + rnd(i + 2) * 2600; g.add(at(cone(2600 + rnd(i) * 1200, h, i % 3 ? green : rock[2], 7), wallX + Math.cos(a) * 11000, h / 2, cy + Math.sin(a) * 9000, { ry: i })); }
  }, lights: [-1, 1].map((e) => [cx + 1500, 480, cy + e * 2050, 0.9, 2200, '#FFE6C0']) });
  const lake = tiledFloor('water', 16000, 17000, [wallX - 8180, H - 90, cy], { tint: '#6FB4D0' }); group.add(lake);
  // 쏟아지는 물: 줄무늬 그림이 아래로 흐른다
  const tex = tools.canvasTexture(256, 512, (g, w, h) => { g.fillStyle = 'rgba(214,240,250,.9)'; g.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { const x = rnd(i) * w, y = rnd(i + 300) * h, l = 40 + rnd(i + 90) * 160; g.fillStyle = `rgba(${rnd(i + 5) < 0.5 ? '255,255,255' : '140,196,220'},${0.25 + rnd(i + 7) * 0.5})`; for (const d of [0, -h]) g.fillRect(x, y + d, 2 + rnd(i + 11) * 6, l); } });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 2);
  const wet = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.93, roughness: 0.35, side: THREE.DoubleSide });
  const mist = tools.cloudMaterials('#FFFFFF', '#CFE6F0', 0.55), puffs = [];
  for (const f of s.plan.falls) {
    const pts = []; for (let i = 0; i <= 14; i++) { const k = i / 14; pts.push([f.x + 60 + Math.sqrt(k) * 210, f.top * (1 - k * k * 0.99) + 4]); }
    const geo = new THREE.PlaneGeometry(f.w, 1, 1, 14), pos = geo.attributes.position;
    for (let i = 0; i <= 14; i++) for (const q of [0, 1]) pos.setXYZ(i * 2 + q, pts[i][0], pts[i][1], f.y + (q ? 1 : -1) * (f.w / 2) * (1 + (i / 14) * 0.12));
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, wet); m.frustumCulled = false; group.add(m);
    for (let i = 0; i < 7; i++) { const q = new THREE.Sprite(mist[i % 3]); q.userData = { x: f.x + 300, y: f.y, i }; group.add(q); puffs.push(q); }
  }
  return { moving: [...group.children], update(m, time, still) {
    s.near(m);
    const t = still ? 0 : time; tex.offset.y = (t * 0.9) % 1;
    for (const q of puffs) { const { x, y, i } = q.userData, k = (t * 0.16 + i / 7) % 1; q.position.set(x + k * 420, 60 + k * 320, y + Math.sin(i * 2.3) * 230); q.scale.set(360 + k * 520, 260 + k * 380, 1); }
    if (!still) lake.position.y = H - 90 + Math.sin(time * 0.6) * 4;
  } };
}

export const PLAN_STAGES = { mall, resort, dam };
export const PLAN_SKIES = {
  mall: { // 해 질 녘의 쇼핑몰: 안은 약간 어둡고 등불이 은은하다
    sky: { stops: [[0, '#1B2A5A'], [0.55, '#5A5E96'], [0.84, '#D98A72'], [1, '#FFC08A']], ground: '#3A3A44', light: { yaw: 2.2, pitch: 0.12, color: '#FFB27A', disc: '#FFE3C2', size: 30 }, clouds: { color: '#F2B49A', shade: '#4A4470', count: 34, from: 0.28, to: 0.47, size: 56, opacity: 0.7 }, city: '#FFB070' },
    sun: { color: '#FFC496', intensity: 1.1, dir: [-0.5, 0.55, 0.66] }, hemi: ['#F4E2CC', '#9A8874', 1.2], env: 0.26, fog: '#6A5A6E',
  },
  resort: {
    sky: { stops: [[0, '#1E78D8'], [0.55, '#6FB9F2'], [0.86, '#CDEBFA'], [1, '#F4FBFF']], ground: '#4FC3DA', light: { yaw: 0.8, pitch: 0.8, color: '#FFFFFF', size: 26 }, clouds: { color: '#FFFFFF', shade: '#B8D4E8', count: 30, from: 0.28, to: 0.47, size: 60, opacity: 0.9 } },
    sun: { color: '#FFF4DC', intensity: 3.3, dir: [0.5, 0.8, 0.3] }, hemi: ['#D8EEFF', '#D9C8A4', 1.15], env: 0.55, fog: '#CDE8F6',
  },
  dam: {
    sky: { stops: [[0, '#5A84B4'], [0.55, '#9DBBD6'], [0.86, '#D9E2E6'], [1, '#EFEDE4']], ground: '#8E8A78', light: { yaw: -0.7, pitch: 0.55, color: '#FFF3DC', size: 30 }, clouds: { color: '#FFFFFF', shade: '#8FA2B4', count: 60, from: 0.14, to: 0.47, size: 80, opacity: 0.8 } },
    sun: { color: '#FFF0D4', intensity: 2.8, dir: [0.55, 0.72, 0.36] }, hemi: ['#D2E2F0', '#98907C', 1.1], env: 0.5, fog: '#C3D0D6',
  },
};

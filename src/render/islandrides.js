import * as THREE from '../vendor/three.module.min.js';
import { mat } from './models.js';
import { fuse, SOLID } from './assets3d.js';
import { surface } from './surfaces.js';
import { box, cyl, ball, cone, at } from './skins.js';
import { makeSign } from './posters.js';
import { ISLE } from '../game/city.js';
import { ISLAND, RIDE, TRACK, TRAIN, CIRCUIT, KART, BARRIERS, trainAt, dropHeight, swingOf } from '../game/island.js';

/** 화산 섬의 3D 모습: 화산(용암·연기), 놀이기구 다섯 가지, 경주장, 그리고 보트와 카트. 움직임은 game/island.js의 함수를 그대로 따른다 */
const TAU = Math.PI * 2, rnd = (n) => { const v = Math.sin(n * 91.3 + 7.7) * 43758.5453; return v - Math.floor(v); };
const W = (c) => mat(c, { rough: 0.6, metal: 0.05 }), M = (c, r = 0.4) => mat(c, { rough: r, metal: 0.65 }), G = (c, e) => mat(c, { emissive: e, rough: 0.5 });
const white = W('#F6F4EE'), black = W('#1C1E23'), gold = M('#E0B02E', 0.3), steel = M('#B9C2CC'), bulb = G('#FFF0B8', '#FFC23A');
const PARTY = ['#E8443A', '#F2B72E', '#2F8FE0', '#3EA85A', '#8A5CC0', '#F07AA8'];
const merged = (build) => { const g = new THREE.Group(); build(g); fuse(g); return g.children[0].geometry; };
const o = new THREE.Object3D(), m4 = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
/** 게임의 [x, y, 높이] → three의 (x, 높이, y) */
const to = (a, v) => v.set(a[0], a[2], a[1]);
/** 앞(f)과 위(u)를 향해 선 자세 */
const stand = (q, m = m4) => { const f = to(q.f, v1), u = to(q.u, v2); v3.crossVectors(f, u); m.makeBasis(f, u, v3); m.setPosition(q.at[0], q.at[2], q.at[1]); return m; };
const beam = (g, a, b, r, m, seg = 8) => { const d = v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), c = cyl(r, r, L, m, seg); c.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(c); };
const crowd = (geometry, n, material = SOLID) => { const m = new THREE.InstancedMesh(geometry, material, n); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };

/** 멀리 항구에서도 안개 너머로 흐릿하게 보인다 */
const hazy = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(0.8, smoothstep(fogNear, fogFar, vFogDepth)));\n#endif'); }; return m; };

// ── 화산 ──
const { r: VR, h: VH, mouth: VM } = ISLAND.volcano;
/** 화산 비탈의 반지름: 아래는 완만하고 위로 갈수록 가파르다 */
const slope = (k, a) => VM + (VR - VM) * (1 - k) ** 1.5 + (Math.sin(a * 7 + k * 3) * 0.5 + Math.sin(a * 13 - k * 5) * 0.3 + Math.sin(a * 23) * 0.2) * 130 * (1 - k * 0.7) * Math.min(1, 0.3 + (1 - k));
function volcano(tools) {
  const g = new THREE.Group(), seg = 72, rows = 26, pos = [], col = [], idx = [], c = new THREE.Color(), low = new THREE.Color('#5E6E44'), rock = new THREE.Color('#5A4A42'), ash = new THREE.Color('#2E2628'), hot = new THREE.Color('#8A3A22');
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const k = j / rows, a = (i / seg) * TAU, r = slope(k, a), n = rnd(i % seg + j * 91) - 0.5;
    pos.push(Math.cos(a) * (r + n * 46), k * VH + n * 60 * (j && j < rows ? 1 : 0), Math.sin(a) * (r + n * 46));
    c.copy(k < 0.3 ? low : rock).lerp(k < 0.3 ? rock : ash, k < 0.3 ? k / 0.3 : (k - 0.3) / 0.7).lerp(hot, Math.max(0, k - 0.86) * 5).multiplyScalar(0.85 + rnd(i * 3 % seg + j) * 0.3);
    col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo = geo.toNonIndexed(); geo.computeVertexNormals();
  const cone3 = new THREE.Mesh(geo, hazy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }))); cone3.castShadow = true; g.add(cone3);
  // 용암: 분화구의 못과 비탈을 흘러내리는 줄기(무늬가 아래로 흐른다)
  const tex = tools.canvasTexture(128, 256, (q) => { q.fillStyle = '#FF7A1E'; q.fillRect(0, 0, 128, 256); for (let i = 0; i < 90; i++) { q.fillStyle = ['#FFD24A', '#FFF0A0', '#D93A12', '#A8220E'][i % 4]; q.globalAlpha = 0.55; q.beginPath(); q.ellipse(rnd(i) * 128, rnd(i + 50) * 256, 5 + rnd(i + 9) * 14, 14 + rnd(i + 5) * 40, 0, 0, TAU); q.fill(); } });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const lava = hazy(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })), pool = new THREE.Mesh(new THREE.CircleGeometry(VM * 0.98, 36), lava); g.add(at(pool, 0, VH - 70, 0, { rx: -Math.PI / 2 }));
  for (const [a0, len, wide] of [[0.5, 0.72, 150], [2.0, 0.55, 120], [3.4, 0.8, 170], [4.55, 0.66, 150], [5.6, 0.45, 110]]) {
    const p = [], uv = [], ix = [], n = 26;
    for (let i = 0; i <= n; i++) { const t = i / n, k = 1 - t * len, a = a0 + Math.sin(t * 7 + a0) * 0.09 * t, r = slope(k, a) + 34, hw = (wide * (0.65 + 0.5 * Math.sin(t * 9 + a0) ** 2) * (t > 0.9 ? (1 - t) * 10 : 1)) / 2; for (const s of [-1, 1]) { p.push(Math.cos(a) * r - Math.sin(a) * hw * s, k * VH + 26, Math.sin(a) * r + Math.cos(a) * hw * s); uv.push(s > 0 ? 1 : 0, t * 9); } if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); g.add(new THREE.Mesh(q, lava));
  }
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), hazy(new THREE.MeshLambertMaterial({ color: '#8C8688', transparent: true, opacity: 0.42, depthWrite: false })), 22); smoke.frustumCulled = false; g.add(smoke);
  const sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#FFB03A' }), 26); sparks.frustumCulled = false; g.add(sparks);
  return { g, update(t) {
    tex.offset.y = -(t * 0.045) % 1;
    for (let i = 0; i < 22; i++) { const k = (t * 0.05 + i / 22) % 1, s = 170 + k * 620; o.position.set(Math.sin(i * 2.4) * 150 + k * 900, VH - 40 + k * 2300, Math.cos(i * 1.7) * 150 + Math.sin(k * 4 + i) * 120); o.rotation.set(i, k * 2, 0); o.scale.setScalar(k < 0.12 ? s * (k / 0.12) : s * Math.min(1, (1 - k) * 4)); o.updateMatrix(); smoke.setMatrixAt(i, o.matrix); }
    for (let i = 0; i < 26; i++) { const f = t * 0.35 + rnd(i) * 9, k = f % 1, n = Math.floor(f) + i * 7, a = rnd(n) * TAU, v = 500 + rnd(n + 3) * 700; o.position.set(Math.cos(a) * v * k, VH - 30 + (1500 + rnd(n + 1) * 1300) * k - 2600 * k * k, Math.sin(a) * v * k); o.rotation.set(0, 0, 0); o.scale.setScalar(26 * (1 - k) + 6); o.updateMatrix(); sparks.setMatrixAt(i, o.matrix); }
    smoke.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true;
  } };
}

// ── 롤러코스터 ──
function coaster(fixed, group) {
  const { points, tangent, up, N } = TRACK, red = W('#E0382E'), side = (i) => { const f = tangent[i], u = up[i]; return [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; };
  const tube = (off, down, r, m) => { const list = []; for (let i = 0; i < N; i += 3) { const s = side(i), u = up[i], p = points[i]; list.push(new THREE.Vector3(p[0] + s[0] * off - u[0] * down, p[2] + s[2] * off - u[2] * down, p[1] + s[1] * off - u[1] * down)); } fixed.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(list, true), 420, r, 6, true), m)); };
  tube(-46, 4, 7, red); tube(46, 4, 7, red); tube(0, 44, 15, W('#B5241C'));
  const ties = crowd(merged((g) => { g.add(box(8, 8, 100, white)); for (const s of [-1, 1]) beam(g, [0, -4, s * 44], [0, -42, 0], 4, white, 5); }), Math.floor(N / 3));
  for (let i = 0; i < ties.count; i++) { const n = i * 3; ties.setMatrixAt(i, stand({ at: points[n].map((v, q) => v - up[n][q] * 6), f: tangent[n], u: up[n] })); }
  ties.castShadow = false; group.add(ties);
  for (let i = 0; i < N; i += 20) { const p = points[i], u = up[i]; if (u[2] < 0.55 || p[2] < 100) continue; const x = p[0] - u[0] * 50, y = p[1] - u[1] * 50, z = p[2] - u[2] * 50, a = Math.atan2(y, x); beam(fixed, [x, 0, y], [x, z, y], 15, white, 8); if (z > 420) beam(fixed, [x + Math.cos(a) * z * 0.2, 0, y + Math.sin(a) * z * 0.2], [x, z * 0.93, y], 11, white, 7); fixed.add(at(cyl(34, 40, 16, W('#8A8F94'), 10), x, 8, y)); }
  // 고리를 받치는 두 기둥
  const n = points.reduce((b, p, i) => (up[i][2] < -0.9 && p[2] > points[b][2] * (up[b][2] < -0.9 ? 1 : 0) ? i : b), 0), q = points[n], a = Math.atan2(q[1], q[0]);
  for (const s of [-1, 1]) beam(fixed, [q[0] + Math.cos(a) * s * 330, 0, q[1] + Math.sin(a) * s * 330], [q[0] + Math.cos(a) * s * 60, q[2] + 40, q[1] + Math.sin(a) * s * 60], 18, white);
  beam(fixed, [q[0] - Math.cos(a) * 64, q[2] + 40, q[1] - Math.sin(a) * 64], [q[0] + Math.cos(a) * 64, q[2] + 40, q[1] + Math.sin(a) * 64], 16, white);
  // 정거장
  fixed.add(at(box(1100, 56, 170, W('#8A6A4E')), 0, 28, 2860), at(box(1100, 6, 170, W('#C9A272')), 0, 59, 2860), at(box(1240, 26, 620, W('#5A2A7E')), 0, 430, 2760), at(box(1260, 30, 20, gold), 0, 430, 3074));
  for (const [x, z] of [[-560, 2500], [0, 2500], [560, 2500], [-560, 3040], [560, 3040]]) fixed.add(at(cyl(17, 17, 420, white, 10), x, 210, z));
  for (let i = 0; i < 16; i++) fixed.add(at(ball(13, bulb, 8, 6), -600 + i * 80, 410, 3080));
  const cars = [], build = (front) => merged((g) => {
    g.add(at(box(150, 34, 96, W(front ? '#E8443A' : '#2F8FE0')), 0, 22, 0), at(box(150, 6, 100, gold), 0, 40, 0), at(box(12, 58, 92, black), -58, 66, 0)); for (const s of [-1, 1]) g.add(at(box(150, 24, 8, W(front ? '#E8443A' : '#2F8FE0')), 0, 48, s * 48), at(cyl(5, 5, 44, black, 8), 34, 62, s * 24, { rz: 0.4 }));
    if (front) g.add(at(cone(52, 90, W('#E8443A'), 14), 112, 28, 0, { rz: -Math.PI / 2 }), at(ball(9, bulb, 8, 6), 118, 40, 26), at(ball(9, bulb, 8, 6), 118, 40, -26));
  });
  const head = build(true), tail = build(false);
  for (let k = 0; k < TRAIN.cars; k++) { const m = new THREE.Mesh(k ? tail : head, SOLID); m.matrixAutoUpdate = false; m.castShadow = true; m.frustumCulled = false; group.add(m); cars.push(m); }
  return (t) => cars.forEach((m, k) => { stand(trainAt(t, k), m.matrix); m.matrixWorldNeedsUpdate = true; });
}

// ── 바이킹 ──
function viking(fixed, group) {
  const { x, y, hub, arm, T } = RIDE.viking, ship = new THREE.Group(), wood = W('#8A4A26'), trim = gold;
  const s = new THREE.Shape(); s.moveTo(-620, 210); s.quadraticCurveTo(-560, -40, -330, -90); s.lineTo(330, -90); s.quadraticCurveTo(560, -40, 620, 210); s.quadraticCurveTo(480, 60, 330, 40); s.lineTo(-330, 40); s.quadraticCurveTo(-480, 60, -620, 210); s.closePath();
  ship.add(at(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 230, bevelEnabled: false, curveSegments: 14 }), wood), 0, -arm, -115), at(box(760, 14, 236, trim), 0, -arm + 34, 0), at(box(740, 5, 200, W('#C99A66')), 0, -arm + 44, 0));
  for (const e of [-1, 1]) { ship.add(at(ball(44, G('#3EA85A', '#0E4A22'), 14, 10), e * 640, -arm + 240, 0), at(cone(26, 80, trim, 10), e * 690, -arm + 236, 0, { rz: -e * Math.PI / 2 }), at(cone(14, 50, trim, 8), e * 630, -arm + 298, 0)); for (let i = 0; i < 4; i++) ship.add(at(box(16, 56, 190, W(PARTY[i])), e * (232 + i * 85), -arm + 74, 0), at(box(50, 10, 190, W(PARTY[i])), e * (205 + i * 85), -arm + 60, 0)); for (let i = -3; i <= 3; i++) ship.add(at(cyl(34, 34, 10, W(PARTY[(i + 3) % 6]), 16), i * 96, -arm - 20, e * 120, { rx: Math.PI / 2 }), at(ball(9, trim, 8, 6), i * 96, -arm - 20, e * 126)); }
  for (const z of [-126, 126]) for (const e of [-1, 1]) beam(ship, [0, 0, z], [e * 330, -arm + 40, z], 13, steel);
  ship.add(at(cyl(5, 5, 330, wood, 8), 0, -arm + 200, 0), at(box(6, 150, 190, W('#F6F2E8')), 0, -arm + 280, 0), at(box(8, 30, 192, W('#E8443A')), 0, -arm + 280, 0));
  fuse(ship); ship.position.set(x, hub, y); group.add(ship);
  for (const z of [-230, 230]) { for (const e of [-1, 1]) beam(fixed, [x + e * 560, 0, y + z], [x, hub + 20, y + z], 26, W('#5A2A7E')); fixed.add(at(box(660, 24, 24, W('#5A2A7E')), x, hub * 0.42, y + z)); }
  fixed.add(at(cyl(24, 24, 520, steel, 14), x, hub, y, { rx: Math.PI / 2 }), at(box(2300, 20, 500, W('#C9A272')), x, 6, y)); for (const e of [-1, 1]) fixed.add(at(cyl(70, 70, 20, bulb, 22), x, hub, y + e * 262, { rx: Math.PI / 2 }), at(cyl(46, 46, 26, W('#E8443A'), 22), x, hub, y + e * 262, { rx: Math.PI / 2 }));
  return (t) => { ship.rotation.z = swingOf(t, T); };
}

// ── 자이로드롭 ──
function drop(fixed, group) {
  const { x, y } = RIDE.drop, H = 2720, tower = W('#F6F4EE');
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; fixed.add(at(cyl(17, 17, H, W('#E8443A'), 8), x + Math.cos(a) * 88, H / 2, y + Math.sin(a) * 88)); }
  fixed.add(at(cyl(66, 66, H, tower, 14), x, H / 2, y));
  for (let z = 120; z < H; z += 170) { const r = new THREE.Mesh(new THREE.TorusGeometry(96, 7, 6, 20), (z / 170 | 0) % 3 ? W('#E8443A') : bulb); fixed.add(at(r, x, z, y, { rx: Math.PI / 2 })); }
  fixed.add(at(cyl(150, 110, 60, W('#5A2A7E'), 20), x, H, y), at(cone(130, 200, W('#E8443A'), 20), x, H + 130, y), at(ball(26, bulb, 12, 8), x, H + 240, y), at(cyl(330, 340, 40, W('#8A8F94'), 28), x, 20, y));
  const cabin = new THREE.Group();
  const ring = (r, w, h, m) => at(new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 36), m), 0, h, 0, { rx: Math.PI / 2 });
  cabin.add(at(cyl(150, 150, 90, W('#2F8FE0'), 24, true), 0, 60, 0), ring(150, 14, 110, gold), ring(150, 14, 10, gold), ring(152, 8, 60, bulb));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); cabin.add(at(box(52, 12, 60, W(PARTY[i % 6])), c * 186, 32, s * 186, { ry: -a }), at(box(12, 92, 60, W(PARTY[i % 6])), c * 164, 80, s * 164, { ry: -a }), at(box(8, 8, 56, black), c * 212, 62, s * 212, { ry: -a })); }
  fuse(cabin); cabin.position.set(x, 0, y); group.add(cabin);
  return (t) => { cabin.position.y = dropHeight(t); };
}

// ── 대관람차 ──
function wheel(fixed, group) {
  const { x, y, r, hub, T } = RIDE.wheel, spin = new THREE.Group(), n = 16;
  for (const e of [-1, 1]) { // 바퀴는 남북으로 선다(축이 X)
    for (const [q, w, m] of [[r, 12, white], [r * 0.82, 8, W('#2F8FE0')], [70, 26, gold]]) spin.add(at(new THREE.Mesh(new THREE.TorusGeometry(q, w, 7, 72), m), e * 74, 0, 0, { ry: Math.PI / 2 }));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; beam(spin, [e * 74, 0, 0], [e * 74, -Math.cos(a) * r, Math.sin(a) * r], 6, white, 6); beam(spin, [e * 74, -Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82], [e * 74, -Math.cos(b) * r, Math.sin(b) * r], 4, W('#2F8FE0'), 5); }
    for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; spin.add(at(ball(13, G(PARTY[i % 6], PARTY[i % 6]), 7, 5), e * 88, -Math.cos(a) * r, Math.sin(a) * r)); }
    for (const s of [-1, 1]) beam(fixed, [x + e * 150, 0, y + s * 620], [x + e * 120, hub, y], 30, W('#5A2A7E'), 10);
    fixed.add(at(box(40, 40, 700, W('#5A2A7E')), x + e * 137, hub * 0.44, y), at(cyl(84, 84, 16, bulb, 24), x + e * 146, hub, y, { rz: Math.PI / 2 }));
  }
  spin.add(at(cyl(34, 34, 300, steel, 16), 0, 0, 0, { rz: Math.PI / 2 }));
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; spin.add(at(cyl(5, 5, 150, steel, 6), 0, -Math.cos(a) * r, Math.sin(a) * r, { rz: Math.PI / 2 })); }
  fuse(spin); spin.position.set(x, hub, y); group.add(spin);
  fixed.add(at(box(560, 46, 420, W('#C9A272')), x, 23, y));
  const cars = crowd(merged((g) => { g.add(at(cone(84, 40, white, 14), 0, 26, 0), at(cyl(80, 80, 10, white, 14), 0, 4, 0), at(cyl(70, 60, 56, white, 14, true), 0, -72, 0), at(cyl(62, 62, 6, W('#D8CDB8'), 14), 0, -100, 0)); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; g.add(at(cyl(4, 4, 60, white, 6), Math.cos(a) * 70, -20, Math.sin(a) * 70)); } g.add(at(new THREE.Mesh(new THREE.TorusGeometry(70, 5, 6, 18), gold), 0, -44, 0, { rx: Math.PI / 2 })); }), n);
  cars.material = SOLID; const c = new THREE.Color(); for (let i = 0; i < n; i++) cars.setColorAt(i, c.set(PARTY[i % 6])); group.add(cars);
  return (t) => { const a = (t / T) * TAU; spin.rotation.x = -a; for (let i = 0; i < n; i++) { const b = (i / n) * TAU + a; m4.makeRotationY(0).setPosition(x, hub - Math.cos(b) * r, y + Math.sin(b) * r); cars.setMatrixAt(i, m4); } cars.instanceMatrix.needsUpdate = true; };
}

// ── 회전목마 ──
function carousel(fixed, group) {
  const { x, y, T, rounds, seats } = RIDE.carousel, spin = new THREE.Group(), R = 580, H = 330;
  spin.add(at(cyl(R, R, 26, W('#D9B98A'), 40), 0, 48, 0), at(cyl(R + 8, R + 8, 12, gold, 40), 0, 40, 0), at(cyl(130, 130, H, W('#F6E8F0'), 16), 0, 60 + H / 2, 0), at(cyl(138, 138, 20, gold, 16), 0, 190, 0), at(cyl(R + 20, R + 20, 60, W('#C8453A'), 32), 0, H + 90, 0), at(cyl(R + 26, R + 26, 10, gold, 32), 0, H + 122, 0), at(cyl(R + 26, R + 26, 10, gold, 32), 0, H + 60, 0));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, s = new THREE.Mesh(new THREE.ConeGeometry(R + 10, 210, 2, 1, true, a, TAU / 16), i % 2 ? W('#F6F2E8') : W('#E0554A')); spin.add(at(s, 0, H + 230, 0)); for (const k of [0, 1]) spin.add(at(ball(12, bulb, 8, 6), Math.cos(a + k * 0.196) * (R + 28), H + 90, Math.sin(a + k * 0.196) * (R + 28))); if (i % 2) spin.add(at(box(6, 130, 70, G('#BFE6FA', '#4A7A9C')), Math.cos(a) * 134, 280, Math.sin(a) * 134, { ry: -a })); }
  spin.add(at(ball(30, gold, 14, 10), 0, H + 346, 0)); fuse(spin); spin.position.set(x, 0, y); group.add(spin);
  fixed.add(at(cyl(R + 60, R + 80, 34, W('#B9A890'), 40), x, 17, y));
  const horse = crowd(merged((g) => { // 앞은 +X, 발판 높이가 원점
    g.add(at(cyl(26, 24, 100, white, 12), 0, 24, 0, { rz: Math.PI / 2 }), at(ball(27, white, 12, 8), 50, 26, 0), at(ball(27, white, 12, 8), -50, 26, 0), at(cyl(13, 20, 74, white, 10), 76, 62, 0, { rz: -0.55 }), at(box(52, 24, 22, white), 112, 92, 0, { rz: -0.35 }), at(box(8, 74, 10, W('#E0B02E')), 64, 78, 0, { rz: -0.55 }), at(box(44, 8, 56, W('#E8443A')), -4, 50, 0), at(box(50, 5, 60, gold), -4, 46, 0), at(cone(12, 70, W('#E0B02E'), 7), -88, 14, 0, { rz: 2.5 }));
    for (const [a, b] of [[44, 1], [44, -1], [-44, 1], [-44, -1]]) g.add(at(cyl(8, 6, 58, white, 7), a + (b > 0 ? 14 : -10), -16, b * 14, { rz: b > 0 ? 0.6 : -0.45 })); g.add(at(cyl(3, 3, 330, gold, 8), 58, 130, 0)); }), seats), c = new THREE.Color();
  for (let i = 0; i < seats; i++) horse.setColorAt(i, c.set(['#FFFFFF', '#F6D2DC', '#CFE2F6', '#F2E2B8'][i % 4])); group.add(horse);
  return (t) => { spin.rotation.y = -(t / T) * TAU * rounds; for (let i = 0; i < seats; i++) horse.setMatrixAt(i, stand(RIDE.carousel.pose(t, i))); horse.instanceMatrix.needsUpdate = true; };
}

// ── 경주장 ──
function circuit(fixed, group) {
  const ribbon = (a, b, h, uvw) => { const p = [], uv = [], ix = [], n = CIRCUIT.length; for (let i = 0; i <= n; i++) { const q = CIRCUIT[i % n]; for (const s of [a, b]) { p.push(q.x - Math.sin(q.dir) * s, h, q.y + Math.cos(q.dir) * s); uv.push(s / uvw, (i * 40.5) / uvw); } if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const road = new THREE.Mesh(ribbon(-KART.half, KART.half, 14, 300), surface('asphalt', '#7A7D84')); road.receiveShadow = true; group.add(road);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(ribbon(s * (KART.half - 44) - 6, s * (KART.half - 44) + 6, 16, 100), white); e.receiveShadow = true; group.add(e); }
  const q = CIRCUIT[0]; for (let i = 0; i < 20; i++) for (let k = 0; k < 3; k++) fixed.add(at(box(24, 1.5, 24, (i + k) % 2 ? black : white), q.x + (k - 1) * 24, 17, q.y - 228 + i * 24));
  const arch = q.x; for (const s of [-1, 1]) fixed.add(at(cyl(16, 16, 380, steel, 10), arch, 190, q.y + s * (KART.half + 40))); fixed.add(at(box(40, 70, KART.half * 2 + 110, W('#1D2A44')), arch, 350, q.y));
  for (const e of [-1, 1]) fixed.add(makeSign({ x: arch + e * 24, y: q.y, z: 350, w: 440, h: 60, turn: e > 0 ? 0 : Math.PI, text: '출발 · 도착', back: '#1D2A44', glow: true }));
  const tires = crowd(merged((g) => { for (let k = 0; k < 3; k++) g.add(at(cyl(30, 30, 20, white, 12), 0, 12 + k * 22, 0)); g.add(at(cyl(14, 14, 4, black, 10), 0, 67, 0)); }), BARRIERS.length), c = new THREE.Color();
  BARRIERS.forEach((b, i) => { tires.setMatrixAt(i, m4.makeRotationY(-b.dir).setPosition(b.x, 0, b.y)); tires.setColorAt(i, c.set((i >> 2) % 2 ? '#F2F0EA' : '#D8342A')); }); tires.castShadow = false; group.add(tires);
}

/** 미니카트 한 대. driver면 헬멧 쓴 상대 선수가 앉아 있다 */
function kart(color, driver) {
  const g = new THREE.Group(), body = W(color), wheels = [];
  const hull = new THREE.Group(); hull.add(at(box(118, 14, 56, black), 0, 18, 0), at(box(60, 20, 46, body), 46, 30, 0), at(box(20, 14, 88, body), 70, 20, 0), at(box(12, 16, 92, black), -70, 22, 0), at(box(12, 50, 44, black), -40, 48, 0), at(box(34, 10, 44, black), -20, 27, 0), at(cyl(3, 3, 34, steel, 6), 22, 44, 0, { rz: 0.8 }), at(new THREE.Mesh(new THREE.TorusGeometry(13, 3, 6, 16), black), 10, 56, 0, { ry: Math.PI / 2, rz: 0 }), at(box(30, 24, 26, M('#8A9098')), -58, 38, 24)); for (const s of [-1, 1]) hull.add(at(box(74, 16, 14, body), 0, 22, s * 42));
  if (driver) hull.add(at(box(26, 46, 38, W(driver)), -22, 56, 0), at(ball(18, body, 14, 10), -20, 96, 0), at(box(6, 11, 26, black), -4, 97, 0), at(box(40, 9, 9, W(driver)), -4, 66, 18), at(box(40, 9, 9, W(driver)), -4, 66, -18));
  fuse(hull); g.add(...hull.children);
  const tire = merged((q) => q.add(at(cyl(17, 17, 20, black, 14), 0, 0, 0, { rx: Math.PI / 2 }), at(box(18, 4, 22, steel), 0, 0, 0)));
  for (const [x, z] of [[48, 42], [48, -42], [-48, 42], [-48, -42]]) { const w = new THREE.Mesh(tire, SOLID); w.position.set(x, 17, z); w.castShadow = true; g.add(w); wheels.push(w); }
  g.userData.wheels = wheels; return g;
}
/** 전용 보트 한 대 */
function boat(color, n) {
  const g = new THREE.Group(), body = W(color), wood = W('#C99A66');
  const s = new THREE.Shape(); s.moveTo(-215, -76); s.lineTo(70, -80); s.quadraticCurveTo(190, -60, 235, 0); s.quadraticCurveTo(190, 60, 70, 80); s.lineTo(-215, 76); s.closePath();
  const hull = (h, k, m) => { const q = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }), m); q.scale.set(k, k, 1); return q; };
  g.add(at(hull(64, 0.96, white), 0, 40, 0, { rx: Math.PI / 2 }), at(hull(26, 1, body), 0, 62, 0, { rx: Math.PI / 2 }), at(hull(3, 0.92, wood), 0, 66, 0, { rx: Math.PI / 2 }), at(box(120, 26, 110, body), 128, 74, 0), at(box(16, 46, 116, G('#BFE8FA', '#2A5A74')), 66, 100, 0, { rz: 0.45 }), at(box(26, 34, 90, black), 48, 82, 0));
  for (const [x, z] of [[-10, 36], [-10, -36], [-110, 36], [-110, -36]]) g.add(at(box(52, 18, 56, W('#F2E6CC')), x, 72, z), at(box(14, 50, 56, W('#F2E6CC')), x - 28, 90, z));
  g.add(at(box(60, 60, 50, black), -226, 70, 0), at(box(20, 70, 16, steel), -232, 20, 0)); for (const e of [-1, 1]) g.add(at(cyl(3, 3, 260, steel, 6), 60, 84, e * 72, { rz: Math.PI / 2 }), at(cyl(13, 13, 16, black, 10), -60, 46, e * 82));
  g.add(at(cyl(3, 3, 90, steel, 6), -190, 110, 0), at(box(50, 30, 3, W(PARTY[n])), -216, 140, 0));
  fuse(g); return g;
}

/** 섬 전체. update(match, 시각, 멈춤, 사람들) */
export function buildIsland(root, match, tools) {
  const land = new THREE.Group(), fixed = new THREE.Group(), live = new THREE.Group(), hub = match.hub;
  land.position.set(ISLE.x, 0, ISLE.y);
  // 바닷가의 비탈과 물거품
  fixed.add(at(cyl(ISLAND.r - 2, ISLAND.r + 190, 70, W('#E8D29A'), 96, true), 0, -36, 0));
  const foam = new THREE.Mesh(new THREE.RingGeometry(ISLAND.r + 120, ISLAND.r + 250, 96), new THREE.MeshBasicMaterial({ color: '#F4FCFF', transparent: true, opacity: 0.5, depthWrite: false })); at(foam, 0, -58, 0, { rx: -Math.PI / 2 }); live.add(foam);
  // 화산 울타리(롤러코스터 정거장 앞은 비운다)
  for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, x = Math.cos(a) * ISLAND.keep, z = Math.sin(a) * ISLAND.keep; if (z > 0 && Math.abs(x) < 560) continue; fixed.add(at(box(14, 96, 14, W('#6A4A32')), x, 48, z)); for (const h of [44, 84]) fixed.add(at(box(8, 9, 160, W('#8A6242')), x, h, z, { ry: -a })); }
  const V = volcano(tools), moves = { coaster: coaster(fixed, live), viking: viking(fixed, live), drop: drop(fixed, live), wheel: wheel(fixed, live), carousel: carousel(fixed, live) };
  circuit(fixed, live);
  fuse(fixed, { cell: 3600 });
  land.add(V.g, fixed, live); root.add(land);
  const boats = hub.boats.map((b, i) => { const g = boat(['#E8443A', '#2F8FE0', '#F2B72E', '#3EA85A'][i], i); root.add(g); return g; });
  const wake = new THREE.InstancedMesh(new THREE.PlaneGeometry(520, 190).rotateX(-Math.PI / 2).translate(-430, 0, 0), new THREE.MeshBasicMaterial({ map: tools.canvasTexture(128, 64, (g) => { const q = g.createLinearGradient(0, 0, 128, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,.75)'); g.fillStyle = q; g.beginPath(); g.moveTo(128, 24); g.lineTo(0, 0); g.lineTo(0, 64); g.lineTo(128, 40); g.fill(); }), transparent: true, depthWrite: false }), 4); wake.frustumCulled = false; root.add(wake);
  const karts = hub.karts.map((k, i) => { const g = kart(PARTY[i], null); root.add(g); return g; }), rivals = hub.rivals.map((k, i) => { const g = kart(['#1D2A44', '#F07AA8', '#8A5CC0', '#E0702E'][i], ['#F2B72E', '#FFFFFF', '#3EA85A', '#2F8FE0'][i]); root.add(g); return g; });
  let last = null;
  return (m, time, still, people) => {
    const h = m.hub, d = Math.min(...people.map((p) => Math.hypot(p.x - ISLE.x, p.y - ISLE.y))), near = d < 17000, t = still ? 0 : time;
    V.g.visible = d < 42000; fixed.visible = live.visible = near;
    if (V.g.visible) V.update(t);
    if (near) for (const id of ['coaster', 'viking', 'drop']) { const s = h.fun[id], k = Math.max(0, s.t); if (last?.[id] !== k) moves[id](k); (last ??= {})[id] = k; }
    if (near) { moves.wheel(h.funClock); moves.carousel(h.funClock); foam.scale.setScalar(1 + Math.sin(t * 0.8) * 0.006); }
    boats.forEach((g, i) => { const b = h.boats[i], v = Math.min(1, Math.abs(b.v) / 1600); g.position.set(b.x, -34 + Math.sin(t * 1.5 + i * 2) * 5 + v * 12, b.y); g.rotation.set(Math.sin(t * 1.1 + i) * 0.03 + b.steer * v * 0.14, -b.dir, v * 0.09, 'YXZ'); o.position.set(b.x, -52, b.y); o.rotation.set(0, -b.dir, 0); o.scale.set(0.2 + v * 1.7, 1, v ? 0.6 + v : 0.001); o.updateMatrix(); wake.setMatrixAt(i, o.matrix); });
    wake.instanceMatrix.needsUpdate = true;
    const put = (g, k) => { g.visible = near; g.position.set(k.x, 14, k.y); g.rotation.y = -k.dir; for (const w of g.userData.wheels) w.rotation.z = -k.roll / 17; };
    karts.forEach((g, i) => put(g, h.karts[i])); rivals.forEach((g, i) => put(g, h.rivals[i]));
  };
}

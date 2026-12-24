import { Plan } from './plan.js';
import { goods } from './cityblocks.js';

/**
 * 화산 섬 놀이공원: 항구에서 보트를 타고 남쪽 바다를 건너면 나온다. 가운데 거대한 화산을 롤러코스터가 감고 돌고,
 * 둘레길을 따라 바이킹·자이로드롭·대관람차·회전목마가 있고 남쪽에 미니카트 경주장이 있다.
 * 놀이기구가 시각 t에 어디에 있는지는 여기 적힌 함수 하나로 정하고, 타고 있는 사람(game/fun.js)과 3D 모습(render/islandrides.js)이 함께 쓴다.
 * 아래 좌표는 섬 가운데가 원점이고, 방향 벡터는 [x, y, 높이]다.
 */
const PI = Math.PI, TAU = PI * 2, G = 980;
/** 섬: 반지름 r, 화산을 두른 울타리 keep(안으로 못 들어간다), 둘레길 ring */
export const ISLAND = { r: 7000, keep: 3000, ring: 3300, volcano: { r: 1850, h: 4200, mouth: 420 } };
/** 부두: 섬 북쪽 바닷가에서 바다로 뻗는다 */
export const DOCK = { w: 460, from: -6950, to: -8300 };
/** 섬 둘레를 산책하는 길(반지름) */
export const STROLLS = [3190, 3300, 3410];

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** 닫힌 길의 점들을 부드럽게 잇는다(Catmull-Rom). n: 한 도막을 나누는 수 */
function smooth(points, n) {
  const N = points.length, out = [];
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + N) % N]);
    for (let j = 0; j < n; j++) { const t = j / n; out.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  return out;
}
/** 길이가 고른 점 n개로 다시 나눈다. 길이도 함께 돌려준다 */
function even(points, n) {
  const at = [0];
  points.forEach((p, i) => at.push(at[i] + Math.hypot(...add(points[(i + 1) % points.length], p, -1))));
  const L = at.at(-1), out = [];
  for (let i = 0, k = 0; i < n; i++) { const s = (i / n) * L; while (at[k + 1] < s) k++; const t = (s - at[k]) / (at[k + 1] - at[k]), a = points[k], b = points[(k + 1) % points.length]; out.push(a.map((v, q) => v + (b[q] - v) * t)); }
  return { points: out, length: L };
}

// ── 롤러코스터 ──
/** 화산을 한 바퀴 도는 길: [각도(도), 반지름, 높이] */
const COASTER = [[80, 2700, 70], [92, 2700, 70], [103, 2700, 74], [116, 2700, 210], [135, 2660, 860], [152, 2620, 1450], [163, 2600, 1760], [172, 2590, 1790], [182, 2580, 1250], [192, 2570, 420], [201, 2580, 190], [215, 2600, 860], [227, 2620, 420], [237, 2600, 150], [243, 2600, 120]];
const AFTER = [[262, 2790, 120], [272, 2780, 200], [288, 2640, 1000], [302, 2600, 940], [316, 2640, 230], [332, 2700, 640], [346, 2660, 200], [2, 2580, 470], [17, 2580, 160], [32, 2660, 380], [47, 2700, 120], [60, 2700, 76], [70, 2700, 70]];
function layCoaster() {
  const polar = ([a, r, z]) => [Math.cos((a * PI) / 180) * r, Math.sin((a * PI) / 180) * r, z];
  // 한 바퀴 도는 고리(루프): 250도 자리에서 진행 방향으로 세운 원, 들어온 길과 부딪히지 않게 바깥으로 조금씩 옮긴다
  const loop = [], a0 = (251 * PI) / 180, R = 360, fwd = [-Math.sin(a0), Math.cos(a0), 0], out = [Math.cos(a0), Math.sin(a0), 0], base = [out[0] * 2610, out[1] * 2610, 120];
  for (let i = 0; i <= 12; i++) { const q = (i / 12) * TAU; loop.push(add(add(add(base, fwd, Math.sin(q) * R), out, (i / 12) * 170), [0, 0, 1], R * (1 - Math.cos(q)))); }
  const N = 900, { points, length } = even(smooth([...COASTER.map(polar), ...loop, ...AFTER.map(polar)], 14), N), step = length / N, top = Math.max(...points.map((p) => p[2]));
  const at = (i) => points[((i % N) + N) % N], tangent = points.map((_, i) => unit(add(at(i + 1), at(i - 1), -1)));
  // 빠르기: 꼭대기까지는 쇠사슬이 끌고, 그다음은 내려온 높이만큼 빨라진다
  const peak = points.findIndex((p) => p[2] === top), speed = points.map((p, i) => (i <= peak ? (i < 90 ? 160 + i * 3 : 430) : Math.sqrt(240 ** 2 + 2 * G * (top - p[2]) * (1 - 0.3 * ((i - peak) / (N - peak))))));
  for (let i = N - 1, v = 120; i > peak && v < speed[i]; i--) { speed[i] = v; v = Math.sqrt(v * v + 2 * 900 * step); } // 정거장 앞에서 줄인다
  const time = [0]; for (let i = 0; i < N; i++) time.push(time[i] + step / speed[i]);
  // 위쪽: 앉은 사람이 눌리는 쪽의 반대(도는 쪽으로 기운다)
  const raw = points.map((_, i) => { const k = add(tangent[(i + 4) % N], tangent[(i - 4 + N) % N], -1).map((v) => v / (8 * step)), v = Math.max(speed[i], 700); const a = ((Math.atan2(points[i][1], points[i][0]) * 180) / PI + 360) % 360, c = k.map((q) => q * v * v * 0.9);
    if (a < 240 || a > 263) { const side = Math.hypot(c[0], c[1]), q = Math.min(1, (G * 0.75) / (side || 1)); c[0] *= q; c[1] *= q; c[2] = Math.max(-G * 0.3, Math.min(G, c[2])); } // 고리 밖에서는 뒤집히지 않는다
    return add([0, 0, G], c); });
  const up = points.map((_, i) => { let u = [0, 0, 0]; for (let k = -9; k <= 9; k++) u = add(u, unit(raw[(i + k + N) % N])); return unit(add(u, tangent[i], -dot(u, tangent[i]))); });
  return { points, tangent, up, time, length, N, T: time[N], step };
}
export const TRACK = layCoaster();
/** 길의 s번째(소수 가능) 점의 자리와 방향 */
export function onTrack(s) {
  const { points, tangent, up, N } = TRACK, k = ((s % N) + N) % N, i = Math.floor(k), t = k - i, j = (i + 1) % N, mix = (l) => l[i].map((v, q) => v + (l[j][q] - v) * t);
  return { at: mix(points), f: unit(mix(tangent)), u: unit(mix(up)) };
}
const trackAt = (t) => { const { time, N, T } = TRACK, q = Math.max(0, Math.min(T - 1e-6, t)); let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (time[m] <= q) a = m; else b = m; } return a + (q - time[a]) / (time[a + 1] - time[a]); };
/** 열차 한 칸의 간격(길의 점 수)과 칸 수. 한 칸에 두 명 */
export const TRAIN = { cars: 6, gap: 170 / TRACK.step, head: 26 };

// ── 놀이기구 ──
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const DROP = { top: 2450, low: 130, up: 15, hold: 3, brake: 620 };
/** 자이로드롭 자리의 높이: 천천히 오르고, 꼭대기에서 잠깐 멈췄다가 뚝 떨어진다 */
export function dropHeight(t) {
  const { top, low, up, hold, brake } = DROP;
  if (t < 1.5) return low;
  if (t < up) return low + (top - low) * ease((t - 1.5) / (up - 1.5));
  const f = t - up - hold;
  if (f < 0) return top;
  const fall = Math.sqrt((2 * (top - brake)) / (G * 1.5));
  if (f < fall) return top - 0.5 * G * 1.5 * f * f;
  return low + (brake - low) * Math.exp(-(f - fall) * 3.1);
}
/** 바이킹이 기운 각도 */
export const swingOf = (t, T) => 1.18 * Math.min(1, t / 11, Math.max(0, (T - t) / 8)) * Math.sin(t * 1.62);
export const RIDES = [
  { id: 'viking', name: '바이킹', emoji: '🏴‍☠️', x: -3700, y: -3850, T: 34, seats: 8, hub: 900, arm: 700, exit: [0, 520],
    pose(t, i) { const a = swingOf(t, this.T), side = i % 2 ? 1 : -1, u = side * (190 + Math.floor(i / 2) * 85), v = i % 4 < 2 ? -55 : 55, c = Math.cos(a), s = Math.sin(a), d = this.arm - 40; return { at: [this.x + u * c + d * s, this.y + v, this.hub + u * s - d * c], f: [-side * c, 0, -side * s], u: [-s, 0, c] }; } },
  { id: 'drop', name: '자이로드롭', emoji: '🗼', x: -4950, y: 200, T: 25, seats: 12, exit: [560, 0],
    pose(t, i) { const a = ((i * 5) % 12) / 12 * TAU, c = Math.cos(a), s = Math.sin(a); return { at: [this.x + c * 185, this.y + s * 185, dropHeight(t)], f: [c, s, 0], u: [0, 0, 1] }; } },
  // 늘 도는 것: phase는 섬의 시계, 앉을 자리는 탈 때 정한다
  { id: 'wheel', name: '대관람차', emoji: '🎡', x: 5100, y: -100, T: 48, seats: 32, always: true, r: 1150, hub: 1330, cars: 16, exit: [-560, 0],
    pose(phase, i) { const a = (Math.floor(i / 2) / 16) * TAU + (phase / this.T) * TAU, v = i % 2 ? 34 : -34; return { at: [this.x + 0, this.y + Math.sin(a) * this.r + v, this.hub - Math.cos(a) * this.r - 96], f: [-1, 0, 0], u: [0, 0, 1] }; } },
  { id: 'carousel', name: '회전목마', emoji: '🎠', x: 3700, y: -3850, T: 30, seats: 16, always: true, rounds: 3, exit: [0, 800],
    pose(phase, i) { const r = i % 2 ? 330 : 470, a = (Math.floor(i / 2) / 8) * TAU + (i % 2) * 0.39 + (phase / this.T) * TAU * this.rounds, bob = Math.sin((phase / this.T) * TAU * 9 + i * 1.7) * 22; return { at: [this.x + Math.cos(a) * r, this.y + Math.sin(a) * r, 92 + bob], f: [-Math.sin(a), Math.cos(a), 0], u: [0, 0, 1] }; } },
  { id: 'coaster', name: '롤러코스터', emoji: '🎢', x: 0, y: 2700, T: TRACK.T, seats: 12, exit: [0, 420],
    pose(t, i) { const q = onTrack(trackAt(t) + TRAIN.head - Math.floor(i / 2) * TRAIN.gap), side = [q.f[1] * q.u[2] - q.f[2] * q.u[1], q.f[2] * q.u[0] - q.f[0] * q.u[2], q.f[0] * q.u[1] - q.f[1] * q.u[0]]; return { at: add(add(q.at, side, i % 2 ? 24 : -24), q.u, 34), f: q.f, u: q.u }; } },
];
export const RIDE = Object.fromEntries(RIDES.map((r) => [r.id, r]));
export const trainAt = (t, k) => onTrack(trackAt(t) + TRAIN.head - k * TRAIN.gap);

// ── 미니카트 경주장 ──
export const KART = { half: 250, x: 0, y: 5150, slots: 4 };
const LINE = even(smooth([[-1500, -640], [-600, -700], [500, -700], [1500, -660], [2050, -250], [1650, 230], [850, 40], [330, 190], [560, 700], [150, 1060], [-650, 960], [-900, 420], [-1500, 260], [-2100, -120]].map(([x, y]) => [x, y, 0]), 10), 260);
/** 경주장 가운데 줄: 같은 간격의 점과 그 자리의 방향 */
export const CIRCUIT = LINE.points.map((p, i) => { const a = LINE.points[(i + 1) % 260], b = LINE.points[(i + 259) % 260]; return { x: KART.x + p[0], y: KART.y + p[1], dir: Math.atan2(a[1] - b[1], a[0] - b[0]) }; });
export const CIRCUIT_LENGTH = LINE.length;
const START = CIRCUIT.reduce((b, p, i) => (Math.hypot(p.x + 200, p.y - 4450) < Math.hypot(CIRCUIT[b].x + 200, CIRCUIT[b].y - 4450) ? i : b), 0);
CIRCUIT.push(...CIRCUIT.splice(0, START)); // 0번이 출발선
/** 가장 가까운 가운데 줄의 점 번호와 거기서 벗어난 거리(오른쪽이 +) */
export function onCircuit(x, y) {
  let n = 0, best = Infinity;
  CIRCUIT.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < best) { best = d; n = i; } });
  const p = CIRCUIT[n];
  return { n, off: -(x - p.x) * Math.sin(p.dir) + (y - p.y) * Math.cos(p.dir), dist: Math.sqrt(best) };
}
/** 서 있는 카트의 자리(출발선 뒤 안쪽 줄) */
export const kartSlot = (i) => { const p = CIRCUIT[(260 - 5 - i * 6) % 260], o = -150; return { x: p.x - Math.sin(p.dir) * o, y: p.y + Math.cos(p.dir) * o, dir: p.dir }; };
/** 경주장으로 들어가는 문(출발선 옆 북쪽 울타리) */
export const KART_GATE = { x: -200, y: 4450 - KART.half - 90 };

/** 타이어 벽: 가운데 줄에서 양옆으로 half만큼. 굽은 안쪽에서 길로 파고드는 것은 뺀다 */
export const BARRIERS = CIRCUIT.flatMap((q) => [-1, 1].map((s) => ({ x: q.x - Math.sin(q.dir) * s * KART.half, y: q.y + Math.cos(q.dir) * s * KART.half, dir: q.dir }))).filter((b) => onCircuit(b.x, b.y).dist > KART.half - 12 && Math.hypot(b.x - KART_GATE.x, b.y - KART_GATE.y - 90) > 130);

/** 부두 양옆의 보트 자리 */
export const MOORINGS = [-7450, -7450, -7980, -7980].map((y, i) => ({ x: (i % 2 ? 1 : -1) * (DOCK.w / 2 + 235), y, dir: i % 2 ? 0 : PI }));
export const onDock = (x, y) => Math.abs(x) < DOCK.w / 2 - 30 && y > DOCK.to + 40 && y < DOCK.from + 200;

/** 섬의 설계도(가운데가 원점). 놀이기구와 화산의 모습은 render/islandrides.js가 그린다 */
export function islandTemplate() {
  const p = new Plan(), { r, ring } = ISLAND, stone = { floor: true, paint: 'paving', tint: '#E8D6B8' }, D = r * 2;
  Object.assign(p, { zone: 'island', w: D + 400, h: D + 2800, parked: [], landmarks: {}, trees: [], clerks: [], lamps: [] });
  p.boxes.push({ x: 0, y: 0, w: D, h: D, base: 0, top: 0, floor: true, round: true, color: '#F0DDA8', far: true }, { x: 0, y: 0, w: D - 900, h: D - 900, base: 0, top: 3, floor: true, round: true, paint: 'grass', tint: '#A8C878' });
  p.boxes.push({ x: 0, y: 0, w: (ring + 270) * 2, h: (ring + 270) * 2, base: 0, top: 6, floor: true, round: true, color: '#D9C19A' }, { x: 0, y: 0, w: ISLAND.keep * 2, h: ISLAND.keep * 2, base: 0, top: 9, floor: true, round: true, color: '#5E5248' });
  // 길: 부두에서 화산까지, 놀이기구마다 한 갈래
  p.boxes.push({ x: 0, y: -5250, w: 560, h: 3500, base: 0, top: 12, ...stone }, { x: 0, y: 3850, w: 480, h: 700, base: 0, top: 12, ...stone });
  for (const s of [-1, 1]) p.boxes.push({ x: s * 4350, y: 0, w: 1700, h: 420, base: 0, top: 12, ...stone }, { x: s * 1900, y: -3850, w: 3400, h: 420, base: 0, top: 12, ...stone });
  // 부두와 난간(보트 자리만 트여 있다)
  p.boxes.push({ x: 0, y: (DOCK.from + DOCK.to) / 2, w: DOCK.w, h: DOCK.from - DOCK.to, base: -60, top: 3, paint: 'planks' });
  const post = { color: '#F4F6F8' };
  p.box(0, DOCK.to + 8, DOCK.w, 12, 78, 88, post);
  for (const s of [-1, 1]) for (let y = DOCK.to + 10; y < DOCK.from; y += 220) p.boxes.push({ x: s * (DOCK.w / 2 - 8), y, w: 14, h: 14, base: 0, top: 86, ...post });
  for (const m of MOORINGS) { const s = Math.sign(m.x); p.spot('dock', s * 150, m.y, 0, '보트 부르기', { r: 170, moor: MOORINGS.indexOf(m), side: 'island' }); p.prop('bollard', s * 190, m.y + 130, 3, 0); }
  p.sign(0, DOCK.to + 60, 250, 420, 90, PI / 2, { text: '← 항구로 가는 보트', back: '#1F5C8C' });
  // 정문: 무지개 아치 기둥과 간판
  for (const s of [-1, 1]) { p.box(s * 420, -6350, 150, 150, 0, 620, { color: '#C8453A' }); p.boxes.push({ x: s * 420, y: -6350, w: 190, h: 190, base: 620, top: 660, color: '#F2C23A' }); p.boxes.push({ x: s * 420, y: -6350, w: 156, h: 156, base: 200, top: 260, color: '#F6F2E8' }, { x: s * 420, y: -6350, w: 156, h: 156, base: 400, top: 460, color: '#F6F2E8' }); }
  p.boxes.push({ x: 0, y: -6350, w: 990, h: 60, base: 480, top: 640, color: '#5A2A7E' });
  p.sign(0, -6384, 560, 900, 140, -PI / 2, { text: '화산 놀이공원', back: '#5A2A7E', glow: true }); p.sign(0, -6316, 560, 900, 140, PI / 2, { text: '또 놀러 와요!', back: '#5A2A7E', glow: true });
  // 놀이기구마다 타는 곳: 울타리(드나드는 쪽은 비운다)·간판·안내원
  const fence = (x, y, w, h, gap) => { // gap: 트인 쪽 [방향, 너비]
    const wall = (a, b, u, v) => {
      if (u <= 0 || v <= 0) return;
      p.solid(a, b, u, v, 0, 88); const long = Math.max(u, v), n = Math.max(1, Math.round(long / 150));
      for (const [z, t, color] of [[76, 88, '#F2C23A'], [40, 48, '#F6F2E8']]) p.boxes.push({ x: a, y: b, w: u, h: v, base: z, top: t, color });
      for (let i = 0; i <= n; i++) { const o = -long / 2 + 8 + ((long - 16) * i) / n; p.boxes.push({ x: a + (u > v ? o : 0), y: b + (u > v ? 0 : o), w: 14, h: 14, base: 0, top: 84, color: i % 2 ? '#C8453A' : '#F6F2E8' }); }
    };
    for (const [side, a, b, len, tall] of [['n', x, y - h / 2, w], ['s', x, y + h / 2, w], ['w', x - w / 2, y, h, 1], ['e', x + w / 2, y, h, 1]]) {
      const cut = side === gap[0] ? gap[1] : 0, part = (len - cut) / 2;
      for (const e of cut ? [-1, 1] : [0]) { const o = e * (cut / 2 + part / 2), L = cut ? part : len; if (tall) wall(a, b + o, 16, L); else wall(a + o, b, L, 16); }
    }
  };
  const gate = (ride, x, y, turn) => { p.spot('ride', x, y, 0, `${ride.name} 타기`, { r: 210, ride: ride.id }); const c = Math.cos(turn), s = Math.sin(turn); p.clerks.push({ x: x + s * 190 + c * 30, y: y - c * 190 + s * 30, turn, at: ride.name }); p.sign(x - s * 330 + c * 10, y + c * 330 + s * 10, 210, 380, 90, turn, { text: ride.name, back: '#C8453A', glow: true }); p.solid(x - s * 330, y + c * 330, 40, 40, 0, 200); };
  fence(-3700, -3850, 2560, 640, ['s', 300]); p.solid(-3700, -3850, 2400, 520, 0, 1000); gate(RIDE.viking, -3700, -3850 + 420, PI / 2);
  fence(-4950, 200, 760, 760, ['e', 300]); p.solid(-4950, 200, 560, 560, 0, 2600); gate(RIDE.drop, -4950 + 470, 200, 0);
  fence(5100, -100, 700, 2500, ['w', 320]); p.solid(5100, -100, 460, 2300, 0, 2600); gate(RIDE.wheel, 5100 - 440, -100, PI);
  fence(3700, -3850, 1400, 1400, ['s', 320]); p.solid(3700, -3850, 1200, 1200, 0, 700); gate(RIDE.carousel, 3700, -3850 + 760, PI / 2);
  p.spot('ride', 0, 3090, 0, '롤러코스터 타기', { r: 260, ride: 'coaster' }); p.clerks.push({ x: -230, y: 3080, turn: PI / 2, at: '롤러코스터' });
  p.sign(-520, 3060, 250, 460, 110, PI / 2, { text: '화산 롤러코스터', back: '#C8453A', glow: true }); p.box(-520, 3040, 480, 20, 0, 190, { color: '#5A2A7E' });
  // 미니카트 경주장: 양옆 타이어 벽. 문은 출발선 옆
  for (const b of BARRIERS) p.solid(b.x, b.y, 62, 62, 0, 70);
  p.spot('board', KART_GATE.x - 220, KART_GATE.y, 0, '경주 기록 보기', { r: 130 });
  p.sign(KART_GATE.x, KART_GATE.y + 40, 330, 640, 110, -PI / 2, { text: '미니카트 경주장', back: '#1D2A44', glow: true });
  for (const s of [-1, 1]) p.box(KART_GATE.x + s * 340, KART_GATE.y + 40, 30, 30, 0, 390, { color: '#C8453A' });
  p.clerks.push({ x: KART_GATE.x + 200, y: KART_GATE.y - 60, turn: -PI / 2, at: '미니카트' });
  for (let k = 0; k < 4; k++) { p.boxes.push({ x: 1050, y: KART_GATE.y - 60 - k * 70, w: 1100, h: 70, base: 0, top: 50 + k * 46, color: k % 2 ? '#F2C23A' : '#2F6FB4' }); p.solid(1050, KART_GATE.y - 60 - k * 70, 1100, 70, 0, 50 + k * 46); }
  for (const a of [700, 1000, 1300]) p.spot('seat', a, KART_GATE.y - 60, 50, '관중석에 앉기', { r: 130, turn: PI / 2 });
  // 먹거리 가게
  const shops = [['추로스와 핫도그', 'hotdog', 'cola', '#C8453A'], ['얼음 가게', 'icecream', 'water', '#2F8FC4'], ['화산 버거', 'burger', 'juice', '#E0702E'], ['풍선과 선물', 'balloon', 'teddy', '#8A5CC0'], ['버블티', 'bubbletea', 'donut', '#D9668C'], ['피자 화덕', 'pizza', 'cola', '#3E8A5A']];
  [[-900, -5300, 0], [900, -5300, PI], [-900, -4500, 0], [900, -4500, PI], [3900, 1500, PI], [-3900, 1700, 0]].forEach(([x, y, turn], i) => {
    const [name, a, b, color] = shops[i], c = Math.cos(turn);
    p.box(x - c * 150, y, 24, 520, 0, 300, { color: '#F6EEDC' }); for (const s of [-1, 1]) p.box(x, y + s * 250, 300, 24, 0, 300, { color: '#F6EEDC' });
    p.boxes.push({ x: x + c * 60, y, w: 500, h: 580, base: 300, top: 330, color }, { x: x + c * 316, y, w: 12, h: 580, base: 262, top: 330, color: '#F6F2E8' });
    p.prop('counter', x + c * 150, y, 0, turn + PI / 2, { detail: true, wide: 420 }, [420, 80, 108]);
    for (const [k, id] of [a, b, a].entries()) goods(p, id, x + c * 150, y - 130 + k * 130, 108);
    p.clerks.push({ x: x - c * 10, y, turn, at: name }); p.sign(x + c * 326, y, 400, 480, 100, turn, { text: name, back: color, glow: true });
  });
  // 야자수·꽃밭·긴 의자·가로등
  for (let i = 0; i < 54; i++) { const a = (i / 54) * TAU + 0.05, d = 6250 + ((i * 37) % 9) * 45, x = Math.cos(a) * d, y = Math.sin(a) * d; if (Math.abs(x) < 700 && y < 0) continue; p.prop('flora', x, y, 0, i, { species: i % 5 ? 'palm' : 'banana', k: 1.1 + (i % 3) * 0.15 }, [40, 40, 300]); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2, x = Math.cos(a) * 3700, y = Math.sin(a) * 3700; if (Math.abs(x) < 750 || Math.abs(y) < 500 || y > 3300 && Math.abs(x) < 1500 || Math.abs(y + 3850) < 900 && Math.abs(x) > 1900) continue; p.prop('bench', x, y, 0, a + PI, {}); p.spot('seat', x, y, 0, '화산 보며 앉기', { r: 130, turn: a + PI }); }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) p.prop('flowerbed', s * 390, -6000 + i * 390, 0, PI / 2, { seed: i, tone: i + (s > 0 ? 3 : 0) }, [230, 120, 34]);
  const lamp = (x, y, turn) => p.lamps.push({ x, y, turn });
  for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * TAU; lamp(Math.cos(a) * 3590, Math.sin(a) * 3590, a + PI); }
  for (let y = -6750; y < -3800; y += 700) for (const s of [-1, 1]) lamp(s * 300, y, s > 0 ? PI : 0);
  p.landmarks.island = { x: 0, y: DOCK.from - 150, name: '화산 놀이공원 섬' };
  return p;
}

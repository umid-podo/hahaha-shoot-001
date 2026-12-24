import { Plan, parkedWalls, FOODS, DRINKS, GOODS } from './plan.js';
import { createRng } from './state.js';
import { VEHICLES } from './vehicles.js';
import { BUILD, SHOPS } from './cityblocks.js';
import { PLACES } from './cityplaces.js';
import { islandTemplate, STROLLS, ISLAND } from './island.js';

/**
 * 도시: 가로 20칸·세로 15칸(예전 6×5의 10배)의 구역과 그 사이 도로. 가운데는 대형 쇼핑몰과 고층 상점가, 바깥으로 갈수록 아파트와 주택가다.
 * 북쪽에 공항, 남쪽 바닷가에 항구, 서쪽 끝(도시 외곽)에 로비 건물이 있다.
 * 같은 쓰임의 구역은 설계도(template) 몇 벌을 돌려 쓴다. 벽·물건처럼 부딪히고 만지는 것은 제자리로 옮겨 plan에 모으고,
 * 3D 모습(boxes·props·signs)은 설계도에만 두어 화면이 필요한 구역만 가져다 놓는다(render/hubstage.js).
 */
export const COLS = 20, ROWS = 15, BLOCK = 2600, ROAD = 1000, WALK = 190, PITCH = BLOCK + ROAD;
/** 남쪽 바닷가(마지막 도로의 남쪽 끝). 항구의 부두만 그 너머로 나간다 */
export const SHORE = ROWS * PITCH + ROAD;
/** 남쪽 바다 건너 화산 섬의 가운데. 항구에서 보트로만 갈 수 있다 */
export const ISLE = { x: 34600, y: SHORE + 22500 };
export const CITY = { minX: 60, maxX: COLS * PITCH + ROAD - 60, minY: 60, maxY: ISLE.y + ISLAND.r + 2600 };
/** 벽과 물건을 나눠 담는 칸 크기 */
export const CELL = 1200;
const blockAt = (c, r) => ({ x: c * PITCH + ROAD + BLOCK / 2, y: r * PITCH + ROAD + BLOCK / 2 });

/** 정해진 자리의 구역. 여러 칸을 합친 곳(SPAN)은 첫 칸에만 적는다 */
const ZONES = {
  '0,8': 'lobby', '2,8': 'home', '9,7': 'mall', '15,0': 'airport', '8,14': 'harbor', '4,5': 'arboretum', '6,8': 'grandcafe', '5,10': 'school', '10,5': 'skytower',
  '7,6': 'police', '12,6': 'fire', '12,8': 'hotel', '8,9': 'hospital', '12,9': 'park',
  '15,11': 'police', '3,2': 'fire', '16,6': 'hospital', '15,8': 'school', '4,12': 'park', '9,2': 'park', '17,4': 'park', '1,5': 'park',
};
const SPAN = { home: 2, mall: 3, airport: 3, harbor: 3, arboretum: 2 };
/** 남북으로도 여러 칸인 곳 */
const DEEP = { mall: 2 };
/** 돌려 쓰는 설계도의 벌 수(없으면 한 벌) */
const VARIANTS = { shops: 10, houses: 6, apartments: 4 };
/** 나머지 칸: 가운데에서 멀어질수록 상점가 → 아파트 → 주택가 */
function commonZone(c, r, rng) {
  const far = Math.hypot(c - 9.5, (r - 7) * 1.2), k = rng();
  if (far < 4) return k < 0.86 ? 'shops' : 'apartments';
  if (far < 7.5) return k < 0.42 ? 'shops' : k < 0.74 ? 'apartments' : 'houses';
  return k < 0.16 ? 'shops' : k < 0.34 ? 'apartments' : 'houses';
}

/** 구역 설계도 한 벌(가운데가 원점) */
function makeTemplate(zone, variant, next) {
  const p = new Plan(), w = BLOCK + ((SPAN[zone] ?? 1) - 1) * PITCH, h = BLOCK + ((DEEP[zone] ?? 1) - 1) * PITCH, rng = createRng(20261222 + variant * 7919 + zone.length * 131 + zone.charCodeAt(0));
  Object.assign(p, { zone, variant, w, h, parked: [], landmarks: {}, trees: [], clerks: [] });
  (BUILD[zone] ?? PLACES[zone])(p, { x: 0, y: 0, w, h, zone, c: variant, r: 0 }, rng, next);
  parkedWalls(p);
  // 인도의 쓰레기통과 소화전
  for (const q of [0, 1, 2, 3]) p.prop(q % 2 ? 'hydrant' : 'trash', (q < 2 ? -1 : 1) * (w / 2 - 50), (q % 2 ? -1 : 1) * (h / 2 + 120), 0, 0, {}, [40, 40, 80]);
  return p;
}

/** 육교 한 벌: axis 쪽으로 도로를 건너고, 계단은 인도를 따라 옆으로 내려간다 */
const BRIDGE_TEXT = ['차 조심! 육교로 건너요', '좀비 모드 절찬 상영 중', '로비는 서쪽 끝', '오늘도 안전 운전'];
function makeBridge(axis, text) {
  const p = new Plan(), L = 1160, top = 430, S = 620, W = 190, look = { paint: 'concrete', tint: '#B9C2CC' }, rail = { color: '#2F8F6A', solid: false };
  Object.assign(p, { zone: 'bridge', w: 1700, h: 1700, parked: [], landmarks: {}, trees: [], clerks: [] });
  const put = (along, len, fn) => fn(axis === 'x' ? along : 0, axis === 'x' ? 0 : along, axis === 'x' ? len : W, axis === 'x' ? W : len);
  put(0, L, (a, b, w, h) => p.floorPiece(a - w / 2, b - h / 2, a + w / 2, b + h / 2, top, look));
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const end = s * (L / 2 - W / 2), side = e * (W / 2 + S / 2);
    p.stairs(axis === 'x' ? end : side, axis === 'x' ? side : end, axis === 'x' ? W : S, axis === 'x' ? S : W, 0, top, axis === 'x' ? 'y' : 'x', -e, look);
  }
  for (const e of [-1, 1]) put(0, L - W * 2 - 10, (a, b, w, h) => p.box(axis === 'x' ? a : a + e * (W / 2 - 5), axis === 'x' ? b + e * (W / 2 - 5) : b, axis === 'x' ? w : 8, axis === 'x' ? 8 : h, top, top + 80, rail));
  p.sign(axis === 'x' ? 0 : -W / 2 - 4, axis === 'x' ? -W / 2 - 4 : 0, top - 20, 420, 60, axis === 'x' ? -Math.PI / 2 : Math.PI, { text, back: '#1F6B4C' });
  return p;
}
/** 육교 자리: [칸, 줄, 건너는 쪽]. y는 그 칸 북쪽 도로를, x는 그 칸 서쪽 도로를 건넌다 */
const BRIDGES = [[8, 7, 'y'], [10, 7, 'y'], [9, 7, 'x'], [12, 7, 'x'], [6, 8, 'y'], [2, 8, 'x'], [12, 9, 'y'], [5, 10, 'y'], [8, 6, 'x'], [12, 6, 'x'], [11, 5, 'x'], [9, 14, 'y'], [15, 8, 'y'], [16, 1, 'y'], [4, 5, 'y'], [14, 11, 'x'], [4, 12, 'x'], [9, 3, 'y'], [17, 6, 'y'], [7, 12, 'x']];

let cached = null;
/** 도시 설계도. 한 번만 만든다 */
export function cityPlan() {
  if (cached) return cached;
  const p = new Plan(), rng = createRng(20261222), taken = new Set(), templates = new Map();
  let shop = 0;
  const next = () => SHOPS[shop++ % SHOPS.length];
  Object.assign(p, { lots: [], places: [], landmarks: {}, lamps: [], trees: [], crossings: [], clerks: [], grid: new Map(), spotGrid: new Map() });
  const template = (key, make) => { if (!templates.has(key)) templates.set(key, make()); return templates.get(key); };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (taken.has(`${c},${r}`)) continue;
    const zone = ZONES[`${c},${r}`] ?? commonZone(c, r, rng), span = SPAN[zone] ?? 1, deep = DEEP[zone] ?? 1, n = VARIANTS[zone] ?? 1, variant = (c * 3 + r * 7 + Math.floor(rng() * 2)) % n;
    for (let i = 0; i < span; i++) for (let j = 0; j < deep; j++) taken.add(`${c + i},${r + j}`);
    const a = blockAt(c, r), tpl = template(`${zone}${variant}`, () => makeTemplate(zone, variant, next));
    const lot = { x: a.x + ((span - 1) * PITCH) / 2, y: a.y + ((deep - 1) * PITCH) / 2, w: tpl.w, h: tpl.h, zone, c, r, span: span * deep };
    p.lots.push(lot);
    stamp(p, tpl, lot.x, lot.y, lot);
  }
  BRIDGES.forEach(([c, r, axis], i) => {
    const a = blockAt(c, r), x = axis === 'y' ? a.x + 500 : c * PITCH + ROAD / 2, y = axis === 'y' ? r * PITCH + ROAD / 2 : a.y + 300, tpl = template(`bridge${axis}${i % 4}`, () => makeBridge(axis, BRIDGE_TEXT[i % 4]));
    stamp(p, tpl, x, y, null);
    p.crossings.push({ x, y, axis, top: 430 });
  });
  const isle = islandTemplate(), n = p.places.length;
  stamp(p, isle, ISLE.x, ISLE.y, null);
  for (const l of isle.lamps) p.lamps.push({ x: l.x + ISLE.x, y: l.y + ISLE.y, turn: l.turn, n });
  p.strolls = STROLLS.map((r) => ({ x: ISLE.x, y: ISLE.y, r, length: Math.PI * 2 * r }));
  streets(p, rng);
  shore(p);
  for (const g of p.highs) cells(p.grid, g, g.x - g.w / 2, g.x + g.w / 2, g.y - g.h / 2, g.y + g.h / 2);
  for (const s of p.spots) cells(p.spotGrid, s, s.x, s.x, s.y, s.y);
  cached = p;
  return p;
}
function cells(grid, item, x0, x1, y0, y1) {
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) { const k = `${i},${j}`, list = grid.get(k); if (list) list.push(item); else grid.set(k, [item]); }
}

/** 설계도 한 벌을 (x, y)에 놓는다: 부딪히는 벽·상호작용 자리·점원 자리는 제자리로 옮기고, 모습은 places에 적어만 둔다 */
function stamp(p, tpl, x, y, lot) {
  const n = p.places.length, move = (o) => ({ ...o, x: o.x + x, y: o.y + y });
  p.places.push({ tpl, x, y, lot, n });
  for (const g of tpl.highs) p.highs.push({ ...move(g), id: `${n}${g.id}` });
  for (const s of tpl.spots) p.spots.push({ ...move(s), id: `${n}${s.id}`, ...(s.to?.z !== undefined ? { to: move(s.to) } : {}) });
  for (const c of tpl.clerks) p.clerks.push(move(c));
  for (const t of tpl.trees) p.trees.push({ ...move(t), n });
  for (const [id, m] of Object.entries(tpl.landmarks)) { let k = id, i = 2; while (p.landmarks[k]) k = `${id}${i++}`; p.landmarks[k] = { ...move(m), zone: id }; }
  if (tpl.seaWalls) p.seaWalls = tpl.seaWalls.map(move);
  for (const k of ['runway', 'pool', 'carHome', 'tv', 'boatDock']) if (tpl[k]) p[k] = move(tpl[k]);
}

/** 도로 둘레: 가로등·가로수(육교 계단이 놓인 곳은 비운다) */
function streets(p, rng) {
  const ramps = p.highs.filter((g) => g.ramp && g.height === 430 && !g.base);
  const free = (x, y) => !ramps.some((g) => Math.abs(x - g.x) < g.w / 2 + 50 && Math.abs(y - g.y) < g.h / 2 + 50);
  for (const { lot: l, n } of p.places) {
    if (!l) continue;
    const hw = l.w / 2 + 120, hh = l.h / 2 + 120;
    const lamp = (x, y, turn) => { if (free(x, y)) p.lamps.push({ x, y, turn, n }); };
    for (let x = -hw + 260; x < hw; x += 860) for (const s of [-1, 1]) lamp(l.x + x, l.y + s * hh, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    for (let y = -hh + 400; y < hh; y += 860) for (const s of [-1, 1]) lamp(l.x + s * hw, l.y + y, s > 0 ? 0 : Math.PI);
    for (let x = -hw + 640; x < hw - 100; x += 860) for (const s of [-1, 1]) {
      const tx = l.x + x, ty = l.y + s * (hh - 60);
      if ((Math.abs(x) > 330 || l.zone === 'shops') && free(tx, ty)) p.trees.push({ x: tx, y: ty, k: 0.9 + rng() * 0.4, n });
    }
  }
  for (const t of p.lamps) p.solid(t.x, t.y, 24, 24, 0, 560);
  for (const t of p.trees) p.solid(t.x, t.y, 40, 40, 0, 300);
}
/** 바닷가 난간: 항구가 있는 곳만 열려 있다 */
function shore(p) {
  const h = p.lots.find((l) => l.zone === 'harbor'), x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, end = COLS * PITCH + ROAD;
  p.rails = [[0, x0], [x1, end]];
  for (const [a, b] of p.rails) p.solid((a + b) / 2, SHORE - 20, b - a, 40, 0, 120);
}

/** 차가 도는 길(구역 둘레를 오른쪽 차로로 한 바퀴). 구역 lot 바깥 d만큼 떨어진 네모 */
export const LANE = WALK + 150;
export function laneOf(lot) { const a = lot.w / 2 + LANE, b = lot.h / 2 + LANE; return { x: lot.x, y: lot.y, a, b, length: (a + b) * 4 }; }
/** 네모 길에서 s만큼 간 자리와 방향(시계 방향: 도로 오른쪽으로 달린다) */
export function onLoop(loop, s) {
  if (loop.r) { const q = s / loop.r; return [loop.x + Math.cos(q) * loop.r, loop.y + Math.sin(q) * loop.r, q + Math.PI / 2]; } // 둥근 산책길
  const { x, y, a, b } = loop, L = loop.length;
  s = ((s % L) + L) % L;
  if (s < 2 * a) return [x - a + s, y - b, 0];
  s -= 2 * a; if (s < 2 * b) return [x + a, y - b + s, Math.PI / 2];
  s -= 2 * b; if (s < 2 * a) return [x + a - s, y + b, Math.PI];
  s -= 2 * a; return [x - a, y + b - s, -Math.PI / 2];
}
/** 도로 위인지(차를 부를 수 있는 곳) */
export function onRoad(x, y) {
  const m = (v, n) => { const k = ((v % PITCH) + PITCH) % PITCH; return k > WALK && k < ROAD - WALK && v < n * PITCH + ROAD; };
  if (x < 0 || y < 0 || y > SHORE) return false;
  const lot = cityPlan().lots.some((l) => Math.abs(x - l.x) < l.w / 2 + WALK && Math.abs(y - l.y) < l.h / 2 + WALK);
  return !lot && (m(x, COLS) || m(y, ROWS));
}
/** 길 안내에 쓰는 명소(이름마다 가장 가까운 곳 하나) */
export function nearestLandmark(plan, zone, x, y) {
  return Object.values(plan.landmarks).filter((m) => m.zone === zone).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] ?? null;
}
export { VEHICLES, FOODS, DRINKS, GOODS };

import { Plan, FOODS, DRINKS, GOODS } from './plan.js';
import { createRng } from './state.js';
import { VEHICLES, CAR_COLORS } from './vehicles.js';

/**
 * 도시: 가로 6칸·세로 5칸의 구역과 그 사이 도로. 가운데 두 칸은 대형 쇼핑몰, 북동쪽은 공항, 남서쪽 끝(도시 외곽)은 로비 건물이다.
 * 소방서·경찰서·호텔·병원·공원·내 집이 있고 나머지 구역은 1층에 들어갈 수 있는 상점 빌딩과 주택가다.
 */
export const COLS = 6, ROWS = 5, BLOCK = 2600, ROAD = 1000, WALK = 190, PITCH = BLOCK + ROAD;
export const CITY = { minX: 60, maxX: COLS * PITCH + ROAD - 60, minY: 60, maxY: ROWS * PITCH + ROAD - 60 };
const blockAt = (c, r) => ({ x: c * PITCH + ROAD + BLOCK / 2, y: r * PITCH + ROAD + BLOCK / 2 });

/** 구역의 쓰임. 두 칸·세 칸을 합친 곳(쇼핑몰·공항)은 첫 칸에만 적는다 */
const ZONES = {
  '0,4': 'lobby', '1,3': 'home', '2,2': 'mall', '3,0': 'airport', '1,1': 'police', '4,1': 'fire', '4,2': 'hotel', '1,2': 'park', '3,3': 'hospital',
  '0,3': 'houses', '1,4': 'houses', '2,4': 'houses', '5,3': 'houses', '0,2': 'houses',
};
const MERGED = { '2,2': 2, '3,0': 3 };
/** 상점: 이름, 안쪽 꾸밈(fit), 벽 색, 파는 것 */
const SHOPS = [
  ['번개 편의점', 'store', '#3E8A5A', ['water', 'cola', 'sandwich', 'ramen', 'milk', 'banana']], ['모락모락 빵집', 'bakery', '#D9A05A', ['bread', 'donut', 'cake', 'milk']], ['달콤 카페', 'cafe', '#6B4A36', ['coffee', 'bubbletea', 'cake', 'juice']],
  ['멋쟁이 옷가게', 'clothes', '#C9507E', ['hat', 'umbrella']], ['구름 서점', 'books', '#4A5C8C', ['book']], ['깡통 로봇 장난감', 'toys', '#E0B02E', ['teddy', 'robot', 'ball', 'balloon']], ['우주 피자', 'diner', '#C8453A', ['pizza', 'cola', 'pizza']],
  ['픽셀 오락실', 'arcade', '#5B3FA8', ['cola']], ['찰랑 미용실', 'salon', '#5FB6C9', []], ['향기 꽃집', 'flowers', '#8FBF6A', ['flowers', 'flowers']], ['전파상 24', 'electro', '#2B4F7A', ['robot']], ['튼튼 헬스장', 'gym', '#E8703A', ['water']],
  ['도시 은행', 'bank', '#7A8C6A', []], ['별빛 영화관', 'cinema', '#7A2E3E', ['cola', 'hotdog']], ['할매 국밥', 'diner', '#A8562E', ['ramen', 'water']], ['번쩍 악기점', 'music', '#8A6A3A', ['guitar']], ['바다 초밥', 'diner', '#2F6FB4', ['sushi', 'juice']], ['얼음 아이스크림', 'cafe', '#F28CB0', ['icecream', 'juice']],
];
const TOWERS = [['office', '#FFFFFE'], ['brick', '#F2E4D8'], ['office', '#C9DDF0'], ['hotel', '#EADFCF'], ['brick', '#D8C2B0'], ['office', '#E8D8C4']];

let cached = null;
/** 도시 설계도. 한 번만 만든다 */
export function cityPlan() {
  if (cached) return cached;
  const p = new Plan(), rng = createRng(20261222);
  p.lots = []; p.walks = []; p.parked = []; p.landmarks = {}; p.lamps = []; p.trees = []; p.crossings = []; p.clerks = []; p.blocks = [];
  const taken = new Set();
  let shop = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (taken.has(`${c},${r}`)) continue;
    const zone = ZONES[`${c},${r}`] ?? 'shops', span = MERGED[`${c},${r}`] ?? 1;
    for (let i = 0; i < span; i++) taken.add(`${c + i},${r}`);
    const a = blockAt(c, r), w = BLOCK + (span - 1) * PITCH, lot = { x: a.x + ((span - 1) * PITCH) / 2, y: a.y, w, h: BLOCK, zone, c, r };
    p.lots.push(lot);
    BUILD[zone](p, lot, rng, () => SHOPS[shop++ % SHOPS.length]);
  }
  streets(p, rng);
  cached = p;
  return p;
}

/** 도로 둘레: 가로등·가로수·육교 */
function streets(p, rng) {
  for (const l of p.lots) {
    const hw = l.w / 2 + 120, hh = l.h / 2 + 120;
    for (let x = -hw + 260; x < hw; x += 860) for (const s of [-1, 1]) p.lamps.push({ x: l.x + x, y: l.y + s * hh, turn: s > 0 ? Math.PI / 2 : -Math.PI / 2 });
    for (let y = -hh + 400; y < hh; y += 860) for (const s of [-1, 1]) p.lamps.push({ x: l.x + s * hw, y: l.y + y, turn: s > 0 ? 0 : Math.PI });
    for (let x = -hw + 640; x < hw - 100; x += 860) for (const s of [-1, 1]) if (Math.abs(x) > 330 || l.zone === 'shops') p.trees.push({ x: l.x + x, y: l.y + s * (hh - 60), k: 0.9 + rng() * 0.4 });
    for (const q of [...Array(4).keys()]) p.prop(q % 2 ? 'hydrant' : 'trash', l.x + (q < 2 ? -1 : 1) * (hw - 170), l.y + (q % 2 ? -1 : 1) * hh, 0, 0, {}, [40, 40, 80]);
  }
  for (const t of [...p.lamps]) p.solid(t.x, t.y, 24, 24, 0, 560);
  for (const t of p.trees) p.solid(t.x, t.y, 40, 40, 0, 300);
  // 육교 네 개: 도로를 가로질러 계단으로 오르내린다
  for (const [x, y, axis] of [[blockAt(1, 2).x + 500, 2 * PITCH + ROAD / 2, 'y'], [blockAt(2, 3).x, 3 * PITCH + ROAD / 2, 'y'], [2 * PITCH + ROAD / 2, blockAt(2, 2).y + 300, 'x'], [4 * PITCH + ROAD / 2, blockAt(4, 2).y - 300, 'x'], [blockAt(4, 3).x, 4 * PITCH + ROAD / 2, 'y']]) {
    const L = 1160, top = 430, S = 620, W = 190, look = { paint: 'concrete', tint: '#B9C2CC' }, rail = { color: '#2F8F6A', solid: false };
    const put = (along, len, fn) => fn(axis === 'x' ? x + along : x, axis === 'x' ? y : y + along, axis === 'x' ? len : W, axis === 'x' ? W : len);
    put(0, L, (a, b, w, h) => p.floorPiece(a - w / 2, b - h / 2, a + w / 2, b + h / 2, top, look));
    for (const s of [-1, 1]) {
      // 계단은 인도를 따라 옆으로 내려간다
      const px = axis === 'x' ? x + s * (L / 2 - W / 2) : x + W / 2 + S / 2, py = axis === 'x' ? y + W / 2 + S / 2 : y + s * (L / 2 - W / 2);
      p.stairs(px, py, axis === 'x' ? W : S, axis === 'x' ? S : W, 0, top, axis === 'x' ? 'y' : 'x', -1, look);
      const qx = axis === 'x' ? x + s * (L / 2 - W / 2) : x - W / 2 - S / 2, qy = axis === 'x' ? y - W / 2 - S / 2 : y + s * (L / 2 - W / 2);
      p.stairs(qx, qy, axis === 'x' ? W : S, axis === 'x' ? S : W, 0, top, axis === 'x' ? 'y' : 'x', 1, look);
      // 난간(가운데 구간만)
      for (const e of [-1, 1]) put(0, L - W * 2 - 10, (a, b, w, h) => { if (s > 0) p.box(axis === 'x' ? a : a + e * (W / 2 - 5), axis === 'x' ? b + e * (W / 2 - 5) : b, axis === 'x' ? w : 8, axis === 'x' ? 8 : h, top, top + 80, rail); });
    }
    p.crossings.push({ x, y, axis, top });
    p.sign(axis === 'x' ? x : x - W / 2 - 4, axis === 'x' ? y - W / 2 - 4 : y, top - 20, 420, 60, axis === 'x' ? -Math.PI / 2 : Math.PI, { text: ['차 조심! 육교로 건너요', '좀비 모드 절찬 상영 중', '로비는 남서쪽 끝', '오늘도 안전 운전'][p.crossings.length % 4], back: '#1F6B4C' });
  }
}

/** 건물 하나: 들어갈 수 있는 1층(문은 door 쪽)과 그 위의 빌딩. 안쪽 바닥 높이는 0 */
function building(p, x, y, w, h, { door = 's', floors = 5, name, back = '#2B3A5C', wall = '#E8E2D6', tower = TOWERS[0], glass = true, inside = '#F1ECE2', ground = 400, doorAt = 0, doorWidth = 240, ad = null, roof = true }) {
  const [paint, tint] = tower, face = { n: -Math.PI / 2, s: Math.PI / 2, e: 0, w: Math.PI }[door], c = Math.round(Math.cos(face)), s = Math.round(Math.sin(face));
  p.walls(x, y, w, h, 0, ground, { color: wall }, { doors: [{ side: door, at: doorAt, width: doorWidth }], glass: glass ? [door] : [] });
  p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, ground, { color: wall });
  p.boxes.push({ x, y, w: w - 24, h: h - 24, base: 0, top: 3, floor: true, color: inside });
  if (floors > 0) p.box(x, y, w, h, ground, ground + floors * 240, { paint, tint, roof });
  else p.box(x, y, w + 30, h + 30, ground, ground + 26, { color: back });
  // 간판과 차양
  const fx = x + c * (w / 2 + 20), fy = y + s * (h / 2 + 20), span = Math.min(c ? h : w, 1000) * 0.86;
  p.sign(x + c * (w / 2 + 114), y + s * (h / 2 + 114), ground - 78, span, 96, face, { text: name, back, glow: true }); // 차양 앞에 달아 아래에서도 읽힌다
  p.boxes.push({ x: x + c * (w / 2 + 55), y: y + s * (h / 2 + 55), w: c ? 110 : span, h: c ? span : 110, base: ground - 36, top: ground - 26, color: back });
  p.boxes.push({ x: x + c * (w / 2 - 120), y: y + s * (h / 2 - 120), w: 130, h: 130, base: 3, top: 5, floor: true, color: back });
  // 천장 등
  for (const [i, j] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) p.boxes.push({ x: x + i * w, y: y + j * h, w: 150, h: 40, base: ground - 38, top: ground - 32, color: '#FFF6DC', glow: '#FFE9B0', detail: true });
  if (ad) p.sign(fx, fy, ground + 90 + ad.h / 2, ad.w, ad.h, face, { poster: ad.poster, title: ad.title, sub: ad.sub, glow: true });
  // 안쪽 좌표계: 문에서 들어가는 방향이 +u, 오른쪽이 +v
  const depth = c ? w : h, width = c ? h : w;
  const to = (u, v) => [x - c * (u - depth / 2) + s * v, y - s * (u - depth / 2) - c * v];
  return { x, y, depth, width, to, in: face + Math.PI, out: face, name };
}

const ADS = [['zombie', '좀비 모드', '밤의 고속도로에서 버텨라'], ['versus', '2인 대결', '지금 로비에서'], ['story', '스토리 모드', '데스스타를 격추하라'], ['ranked', '랭크전', '탱크·모함·단검'], ['endless', '연속 플레이', '끝없이 몰려온다'], ['frost', '만년서리', '전설 무기 · 200코인']];

/** 물건 진열: 상호작용하면 집는다. 가져가면 잠시 뒤 다시 생긴다 */
function goods(p, item, x, y, z) { p.spot('item', x, y, z, '', { item, r: 120 }); }
function shelf(p, room, u, v, along, list, k = 0) {
  const [x, y] = room.to(u, v), turn = along ? room.in + Math.PI / 2 : room.in;
  p.prop('shelf', x, y, 0, turn, { detail: true, seed: k }, [300, 70, 150]);
  // 진열대 위에 세 개
  if (list.length) for (const [i, o] of [-95, 0, 95].entries()) goods(p, list[(k + i) % list.length], x + Math.cos(turn) * o, y + Math.sin(turn) * o, 152);
}
function table(p, room, u, v, chairs = 2) {
  const [x, y] = room.to(u, v);
  p.prop('table', x, y, 0, room.in, { detail: true }, [110, 110, 74]);
  for (let i = 0; i < chairs; i++) { const a = room.in + Math.PI / 2 + (i * Math.PI * 2) / chairs, cx = x + Math.cos(a) * 105, cy = y + Math.sin(a) * 105; p.prop('chair', cx, cy, 0, a + Math.PI, { detail: true }); p.spot('seat', cx, cy, 0, '앉기', { r: 110, turn: a + Math.PI }); }
}
function counter(p, room, u, v, clerk = true, wide = 340) {
  const [x, y] = room.to(u, v);
  p.prop('counter', x, y, 0, room.in + Math.PI / 2, { detail: true, wide }, [wide, 80, 108]);
  if (clerk) { const [a, b] = room.to(u + 120, v); p.clerks.push({ x: a, y: b, turn: room.out, at: room.name }); }
}

/** 상점 안쪽 꾸밈 */
const FIT = {
  store(p, m, list) { for (const [i, u] of [0.36, 0.58, 0.78].entries()) for (const v of [-0.26, 0.08]) shelf(p, m, m.depth * u, m.width * v, true, list, i * 2 + (v > 0 ? 1 : 0)); counter(p, m, m.depth * 0.3, m.width * 0.34, true, 240); wallProp(p, m, 'fridge', 0.93, [-0.3, -0.18, -0.06, 0.06], [110, 80, 210]); },
  bakery(p, m, list) { counter(p, m, m.depth * 0.7, 0, true, m.width * 0.5); for (const v of [-0.28, 0.28]) shelf(p, m, m.depth * 0.42, m.width * v, true, list, v > 0 ? 1 : 0); table(p, m, m.depth * 0.25, m.width * 0.3); wallProp(p, m, 'oven', 0.92, [-0.2, 0, 0.2], [130, 90, 170]); for (const v of [-0.14, 0, 0.14]) { const [x, y] = m.to(m.depth * 0.7, m.width * v); goods(p, list[Math.abs(Math.round(v * 20)) % list.length], x, y, 112); } },
  cafe(p, m, list) { counter(p, m, m.depth * 0.76, 0, true, m.width * 0.46); for (const [u, v] of [[0.28, -0.3], [0.28, 0.3], [0.52, -0.32], [0.52, 0.32]]) table(p, m, m.depth * u, m.width * v); for (const [i, v] of [-0.16, -0.05, 0.06, 0.17].entries()) { const [x, y] = m.to(m.depth * 0.76, m.width * v); goods(p, list[i % list.length], x, y, 112); } wallProp(p, m, 'plant', 0.9, [-0.42, 0.42], [50, 50, 120]); },
  diner(p, m, list) { FIT.cafe(p, m, list); wallProp(p, m, 'stove', 0.93, [-0.2, 0, 0.2], [120, 80, 110]); },
  clothes(p, m, list) { for (const [u, v] of [[0.32, -0.28], [0.32, 0.28], [0.58, -0.28], [0.58, 0.28]]) { const [x, y] = m.to(m.depth * u, m.width * v); p.prop('rack', x, y, 0, m.in + Math.PI / 2, { detail: true, seed: u * 9 + v * 5 }, [240, 60, 150]); } counter(p, m, m.depth * 0.8, 0, true, 260); wallProp(p, m, 'mirror', 0.96, [-0.32, 0.32]); shelf(p, m, m.depth * 0.46, 0, true, list, 0); },
  books(p, m, list) { for (const u of [0.34, 0.54, 0.74]) for (const v of [-0.3, 0.12]) { const [x, y] = m.to(m.depth * u, m.width * v); p.prop('bookcase', x, y, 0, m.in + Math.PI / 2, { detail: true, seed: u * 7 + v }, [330, 60, 220]); } counter(p, m, m.depth * 0.24, m.width * 0.34, true, 200); shelf(p, m, m.depth * 0.9, 0, true, list, 0); },
  toys(p, m, list) { FIT.store(p, m, list); },
  arcade(p, m) { for (const v of [-0.38, -0.24, -0.1, 0.1, 0.24, 0.38]) for (const u of [0.4, 0.86]) { const [x, y] = m.to(m.depth * u, m.width * v); p.prop('arcade', x, y, 0, m.out, { detail: true, seed: v * 20 + u * 6 }, [90, 90, 190]); } counter(p, m, m.depth * 0.18, m.width * 0.36, true, 160); },
  salon(p, m) { for (const v of [-0.3, -0.1, 0.1, 0.3]) { const [x, y] = m.to(m.depth * 0.7, m.width * v); p.prop('chair', x, y, 0, m.in, { detail: true, big: true }); p.spot('seat', x, y, 0, '앉기', { r: 110, turn: m.in }); } wallProp(p, m, 'mirror', 0.96, [-0.3, -0.1, 0.1, 0.3]); counter(p, m, m.depth * 0.25, m.width * 0.32, true, 200); wallProp(p, m, 'plant', 0.2, [-0.42], [50, 50, 120]); },
  flowers(p, m, list) { for (const u of [0.3, 0.5, 0.7]) for (const v of [-0.36, -0.12, 0.12, 0.36]) { const [x, y] = m.to(m.depth * u, m.width * v); p.prop('flowerpot', x, y, 0, 0, { detail: true, seed: u * 11 + v * 7 }, [70, 70, 70]); } counter(p, m, m.depth * 0.86, 0, true, 300); for (const v of [-0.08, 0.08]) { const [x, y] = m.to(m.depth * 0.86, m.width * v); goods(p, list[0], x, y, 112); } },
  electro(p, m, list) { for (const v of [-0.34, -0.12, 0.12, 0.34]) { const [x, y] = m.to(m.depth * 0.94, m.width * v); p.prop('tv', x, y, 130, m.out, { detail: true, seed: v * 10 }); } for (const u of [0.35, 0.6]) shelf(p, m, m.depth * u, m.width * -0.18, true, list, 0); counter(p, m, m.depth * 0.3, m.width * 0.32, true, 220); },
  gym(p, m) { for (const v of [-0.34, -0.17, 0, 0.17, 0.34]) { const [x, y] = m.to(m.depth * 0.75, m.width * v); p.prop('treadmill', x, y, 0, m.in, { detail: true }, [170, 80, 40]); } for (const v of [-0.3, 0.3]) { const [x, y] = m.to(m.depth * 0.42, m.width * v); p.prop('weights', x, y, 0, m.in, { detail: true }, [180, 100, 90]); } counter(p, m, m.depth * 0.2, m.width * 0.36, true, 160); },
  bank(p, m) { counter(p, m, m.depth * 0.68, 0, true, m.width * 0.7); wallProp(p, m, 'vault', 0.95, [0], [260, 60, 280]); wallProp(p, m, 'plant', 0.2, [-0.4, 0.4], [50, 50, 120]); for (const v of [-0.2, 0.2]) { const [x, y] = m.to(m.depth * 0.32, m.width * v); p.prop('sofa', x, y, 0, m.in, { detail: true, color: '#4A5C8C' }, [90, 220, 50]); p.spot('seat', x, y, 0, '앉기', { r: 130, turn: m.in }); } },
  cinema(p, m) { const [sx, sy] = m.to(m.depth * 0.965, 0); p.prop('screen', sx, sy, 210, m.out, { detail: true }); for (const u of [0.32, 0.46, 0.6, 0.74]) for (const v of [-0.32, -0.2, -0.08, 0.08, 0.2, 0.32]) { const [x, y] = m.to(m.depth * u, m.width * v); p.prop('chair', x, y, 0, m.in, { detail: true, big: true, color: '#A3242B' }); if (Math.abs(v) < 0.1) p.spot('seat', x, y, 0, '앉아서 영화 보기', { r: 100, turn: m.in }); } counter(p, m, m.depth * 0.15, m.width * 0.36, true, 160); },
  music(p, m, list) { shelf(p, m, m.depth * 0.5, m.width * -0.25, true, list, 0); shelf(p, m, m.depth * 0.72, m.width * -0.25, true, list, 0); const [x, y] = m.to(m.depth * 0.6, m.width * 0.26); p.prop('piano', x, y, 0, m.out, { detail: true }, [150, 160, 110]); counter(p, m, m.depth * 0.24, m.width * 0.34, true, 200); },
};
/** 뒷벽이나 옆벽을 따라 늘어놓는 소품 */
function wallProp(p, m, kind, u, vs, body = null) { for (const v of vs) { const [x, y] = m.to(m.depth * u, m.width * v); p.prop(kind, x, y, 0, m.out, { detail: true, seed: v * 13 }, body && [body[1], body[0], body[2]]); } }

const BUILD = {
  shops(p, l, rng, next) {
    // 네 귀퉁이에 상점 빌딩, 가운데는 골목 광장
    for (const [i, [a, b, door]] of [[-1, -1, 'n'], [1, -1, 'n'], [-1, 1, 's'], [1, 1, 's']].entries()) {
      const [name, fit, back, list] = next(), w = 1040 + Math.floor(rng() * 3) * 40, h = 960, ad = ADS[Math.floor(rng() * ADS.length)];
      const room = building(p, l.x + a * 690, l.y + b * 780, w, h, { door, floors: 3 + Math.floor(rng() * 9), name, back, tower: TOWERS[Math.floor(rng() * TOWERS.length)], ad: (i + l.c + l.r) % 2 ? null : { poster: ad[0], title: ad[1], sub: ad[2], w: 620, h: 420 } });
      FIT[fit](p, room, list);
    }
    p.prop('fountain', l.x, l.y, 0, 0, {}, [260, 260, 70]);
    for (const s of [-1, 1]) { p.prop('bench', l.x + s * 330, l.y, 0, s > 0 ? Math.PI : 0, {}, [60, 170, 46]); p.spot('seat', l.x + s * 330, l.y, 0, '앉기', { r: 130, turn: s > 0 ? Math.PI : 0 }); p.prop('vending', l.x + s * 60, l.y - 250, 0, Math.PI / 2, { seed: s }, [90, 80, 190]); goods(p, s > 0 ? 'cola' : 'water', l.x + s * 60, l.y - 200, 60); }
  },
  houses(p, l, rng) {
    for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]) {
      const x = l.x + a * 830, y = l.y + b * 620, door = b < 0 ? 'n' : 's', tint = ['#E9D8C0', '#C9DCE6', '#E6C9C0', '#D8E2C6', '#E2D0E4', '#F0E4B8'][Math.floor(rng() * 6)];
      const room = building(p, x, y, 620, 560, { door, floors: 0, name: `${['해', '달', '별', '솔', '꽃', '강'][a + 1 + (b > 0 ? 3 : 0)]}님네 집`, back: '#7A4A36', wall: tint, glass: false, ground: 330, doorWidth: 170 });
      p.props.push({ kind: 'gable', x, y, z: 356, turn: 0, w: 700, d: 640, color: ['#8C4A3A', '#4A5C78', '#5A6B4A'][Math.floor(rng() * 3)] });
      const [bx, by] = room.to(430, -190), [tx, ty] = room.to(500, 170);
      p.prop('bed', bx, by, 0, room.out, { detail: true, color: CAR_COLORS[Math.floor(rng() * 10)] }, [210, 120, 50]);
      p.prop('tv', tx, ty, 70, room.out, { detail: true }); table(p, room, 250, 150);
      p.prop('mailbox', x + 220, y + b * 480, 0, 0, {}, [30, 30, 90]);
      if (rng() < 0.6) p.parked.push({ kind: ['sedan', 'suv', 'sport'][Math.floor(rng() * 3)], color: CAR_COLORS[Math.floor(rng() * 10)], x: x - 60, y: y + b * 420, turn: 0 });
      p.trees.push({ x: x - 260, y: y - b * 380, k: 1.1 });
    }
  },
  park(p, l) {
    p.boxes.push({ x: l.x, y: l.y, w: l.w - 60, h: l.h - 60, base: 0, top: 2, floor: true, paint: 'grass' });
    p.boxes.push({ x: l.x - 500, y: l.y + 350, w: 1000, h: 800, base: 2, top: 5, floor: true, paint: 'water', round: true });
    p.solid(l.x - 500, l.y + 350, 880, 690, 0, 8);
    p.prop('fountain', l.x + 550, l.y - 450, 0, 0, { big: true }, [420, 420, 70]);
    p.prop('swing', l.x + 700, l.y + 500, 0, 0); p.prop('slide', l.x + 350, l.y + 750, 0, 0.6, {}, [150, 90, 100]); p.prop('carousel', l.x - 650, l.y - 600, 0, 0, {}, [420, 420, 60]);
    for (let i = 0; i < 26; i++) { const a = i * 0.9, r = 700 + (i % 5) * 110; const x = l.x + Math.cos(a) * r * 1.25, y = l.y + Math.sin(a) * r * 1.15; if (Math.hypot(x - l.x + 500, y - l.y - 350) > 620 && Math.hypot(x - l.x + 650, y - l.y + 600) > 420) p.trees.push({ x, y, k: 1 + (i % 4) * 0.2 }); }
    for (const [x, y, t] of [[550, -120, -Math.PI / 2], [200, -450, 0], [900, -450, Math.PI], [60, 200, 0]]) { p.prop('bench', l.x + x, l.y + y, 0, t, {}, [60, 170, 46]); p.spot('seat', l.x + x, l.y + y, 0, '앉기', { r: 130, turn: t }); }
    p.landmarks.park = { x: l.x, y: l.y, name: '공원' };
  },
  home(p, l) {
    // 우리 집: 1층 부엌·거실, 2층 침대 네 개, 마당의 자동차와 수영장
    const x = l.x - 420, y = l.y - 250, w = 1300, h = 1000, F = 400;
    p.boxes.push({ x: l.x, y: l.y, w: l.w - 40, h: l.h - 40, base: 0, top: 2, floor: true, paint: 'grass' });
    const wall = { paint: 'siding', tint: '#F2EDE0' }, wood = { paint: 'planks' };
    p.walls(x, y, w, h, 0, F, wall, { doors: [{ side: 's', at: 250, width: 220 }], glass: ['e'] });
    p.boxes.push({ x, y, w, h, base: 0, top: 4, floor: true, ...wood });
    // 계단은 북쪽 벽을 따라 동쪽으로 오른다
    p.stairs(x - 60, y - h / 2 + 125, 760, 200, 0, F, 'x', 1, wood);
    p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, F, wood, [[x - 440, y - h / 2 + 20, x + 318, y - h / 2 + 226]]);
    p.walls(x, y, w, h, F, F + 360, wall, { doors: [{ side: 's', at: -200, width: 260 }], glass: ['e'] });
    p.box(x - 60, y - h / 2 + 232, 760, 10, F, F + 90, { color: '#8A5A36' });
    p.slab(x - w / 2 - 40, y - h / 2 - 40, x + w / 2 + 40, y + h / 2 + 40, F + 390, { color: '#6E4A3A' });
    p.props.push({ kind: 'gable', x, y, z: F + 390, turn: 0, w: w + 160, d: h + 160, color: '#A8483A' });
    // 2층 발코니
    p.floorPiece(x - 420, y + h / 2, x + 20, y + h / 2 + 220, F, wood);
    p.box(x - 200, y + h / 2 + 214, 440, 10, F, F + 90, { color: '#F4F4F0' }); for (const s of [-420, 20]) p.box(x + s, y + h / 2 + 110, 10, 220, F, F + 90, { color: '#F4F4F0' });
    p.sign(x + 250, y + h / 2 + 14, 300, 260, 60, Math.PI / 2, { text: '우리 집', back: '#7A4A36' });
    // 부엌(서쪽)
    p.prop('fridge', x - 580, y - 210, 0, 0, { detail: true }, [80, 110, 210]); p.prop('stove', x - 580, y - 70, 0, 0, { detail: true }, [80, 120, 110]); p.prop('sink', x - 580, y + 70, 0, 0, { detail: true }, [80, 150, 110]); p.prop('oven', x - 580, y + 220, 0, 0, { detail: true }, [80, 130, 170]);
    goods(p, 'water', x - 530, y - 210, 90); goods(p, 'bread', x - 560, y + 70, 112); goods(p, 'apple', x - 330, y + 60, 78); goods(p, 'milk', x - 290, y + 100, 78);
    p.prop('table', x - 310, y + 80, 0, 0, { detail: true, big: true }, [150, 220, 74]);
    for (const [a, b, t] of [[-120, -60, 0], [-120, 60, 0], [120, -60, Math.PI], [120, 60, Math.PI]]) { p.prop('chair', x - 310 + a, y + 80 + b, 0, t, { detail: true }); p.spot('seat', x - 310 + a, y + 80 + b, 0, '앉기', { r: 90, turn: t }); }
    // 거실(동쪽)
    p.prop('rug', x + 290, y + 60, 4, 0, { detail: true }); p.prop('sofa', x + 130, y + 60, 0, 0, { detail: true, color: '#3E8A8A', wide: 320 }, [100, 320, 50]); p.spot('seat', x + 130, y + 60, 0, '소파에 앉기', { r: 160, turn: 0 });
    p.prop('table', x + 300, y + 60, 0, 0, { detail: true, low: true }, [90, 150, 40]); p.prop('tv', x + 470, y + 60, 90, Math.PI, { detail: true, big: true, home: true }); p.solid(x + 490, y + 60, 60, 280, 0, 80); p.prop('plant', x + 560, y - 160, 0, 0, { detail: true }, [50, 50, 120]); p.prop('lampstand', x + 80, y - 170, 0, 0, { detail: true });
    p.spot('tv', x + 420, y + 60, 0, 'TV 켜고 끄기', { r: 150 });
    // 2층: 침대 네 개
    for (const [i, [a, b]] of [[-480, 120], [-480, 370], [-60, 370], [400, 370]].entries()) { const turn = i < 2 ? 0 : -Math.PI / 2; p.prop('bed', x + a, y + b - (i > 1 ? 10 : 0), F, turn, { detail: true, color: ['#C8453A', '#2F6FB4', '#E0B02E', '#3E8A5A'][i] }, [230, 130, 50]); p.spot('bed', x + a, y + b, F, '침대에서 자기(아침까지)', { r: 160, turn }); }
    p.prop('bookcase', x + 560, y + 60, F, Math.PI / 2, { detail: true, seed: 3 }, [240, 60, 220]); p.prop('rug', x - 60, y + 100, F + 2, 0, { detail: true });
    // 수영장
    const px = l.x + 760, py = l.y - 350;
    p.boxes.push({ x: px, y: py, w: 760, h: 1160, base: 0, top: 6, floor: true, paint: 'paving', tint: '#EDE6DA' }, { x: px, y: py, w: 560, h: 960, base: 6, top: 9, floor: true, paint: 'water', tint: '#7FE4F4' });
    p.pool = { x: px, y: py, w: 560, h: 960 };
    for (const b of [-300, 0, 300]) { p.prop('sunbed', px + 330, py + b, 0, Math.PI, {}, [170, 70, 40]); p.spot('seat', px + 330, py + b, 0, '눕기', { r: 120, turn: Math.PI }); }
    p.prop('parasol', px + 330, py + 150, 0, 0); p.prop('divingboard', px, py - 540, 0, Math.PI / 2, {});
    // 차고 앞마당
    p.boxes.push({ x: l.x - 350, y: l.y + 870, w: 1100, h: 640, base: 0, top: 4, floor: true, paint: 'paving' });
    p.carHome = { x: l.x - 500, y: l.y + 900, turn: Math.PI / 2 };
    p.landmarks.home = { x: x + 250, y: y + h / 2 + 260, name: '우리 집' };
    // 울타리(남쪽 가운데는 차가 드나들게 열어 둔다)
    for (const [fx, fy, fw, fh] of [[l.x, l.y - 1270, 2540, 12], [l.x - 1270, l.y, 12, 2540], [l.x + 1270, l.y, 12, 2540], [l.x - 1140, l.y + 1270, 260, 12], [l.x + 760, l.y + 1270, 1020, 12]]) p.box(fx, fy, fw, fh, 0, 90, { color: '#F8F8F4' });
  },
  mall(p, l, rng) {
    // 도시 한가운데의 3층 대형 쇼핑몰: 가운데는 뻥 뚫린 홀과 에스컬레이터
    const { x, y } = l, w = 5500, h = 2050, F = 470, look = { color: '#EDEAE4' }, tile = { paint: 'marble' };
    p.boxes.push({ x, y, w: l.w - 40, h: l.h - 40, base: 0, top: 2, floor: true, paint: 'paving' }, { x, y, w, h, base: 2, top: 5, floor: true, ...tile });
    for (let f = 0; f < 3; f++) p.walls(x, y, w, h, f * F, (f + 1) * F, f === 2 ? { color: '#D8DCE2' } : look, { doors: f ? [] : [{ side: 'n', at: -900, width: 420, tall: 330 }, { side: 'n', at: 900, width: 420, tall: 330 }, { side: 's', at: -900, width: 420, tall: 330 }, { side: 's', at: 900, width: 420, tall: 330 }, { side: 'w', at: 0, width: 420, tall: 330 }, { side: 'e', at: 0, width: 420, tall: 330 }], glass: f === 0 ? ['n', 's', 'e', 'w'] : f === 1 ? ['n', 's'] : [] });
    // 가운데 구멍(홀)과 에스컬레이터 네 대
    const hole = [x - 1500, y - 330, x + 1500, y + 330];
    p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, F, tile, [hole]); p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, F * 2, tile, [hole]);
    p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, F * 3, { color: '#C9CED6' }, [[x - 1200, y - 260, x + 1200, y + 260]]);
    p.boxes.push({ x, y, w: 2400, h: 520, base: F * 3 - 20, top: F * 3, glass: true });
    p.solid(x, y, 2400, 520, F * 3 - 20, F * 3 + 4);
    for (const f of [0, 1]) for (const s of [-1, 1]) {
      const b = f * F;
      p.stairs(x + s * 1080, y + s * 160 * (f ? -1 : 1), 840, 180, b, b + F, 'x', f ? -s : s, { color: '#4A4F58', escalator: true });
    }
    // 위층 에스컬레이터는 홀을 가로지르는 구름다리에 닿고, 다리에서 남북 3층으로 이어진다
    for (const s of [-1, 1]) {
      p.floorPiece(x + s * 530 - 130, y - 330, x + s * 530 + 130, y + 330, F * 2, tile);
      p.box(x + s * 396, y, 8, 660, F * 2, F * 2 + 86, { glass: true });
      p.box(x + s * 664, y + s * 130, 8, 400, F * 2, F * 2 + 86, { glass: true });
    }
    // 홀 난간(에스컬레이터와 구름다리가 닿는 곳은 비운다)
    for (const s of [-1, 1]) {
      p.box(x, y + s * 334, 3000, 8, F, F + 86, { glass: true });
      for (const [u, w2] of [[-1080, 840], [0, 800], [1080, 840]]) p.box(x + u, y + s * 334, w2, 8, F * 2, F * 2 + 86, { glass: true });
    }
    p.prop('fountain', x, y, 0, 0, { big: true }, [420, 420, 70]);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { p.prop('plant', x + s * 420, y + e * 250, 0, 0, { big: true, detail: true }, [70, 70, 140]); }
    // 층마다 남북으로 가게 자리: 1층 먹을 것, 2층 옷과 장난감, 3층 식당가
    const row = (f, side, i, name, back, list, kind) => {
      const cx = x - 2200 + i * 880, cy = y + side * 740, z = f * F, face = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (f === 0 && (i === 1 || i === 4) && Math.abs(Math.abs(cx - x) - 900) < 440) { /* 문 앞은 비운다 */ return; }
      if (i) p.box(cx - 440, y + side * 760, 14, 500, z, z + F - 30, { color: '#F6F3EC', wall: true });
      p.sign(cx, y + side * 500, z + F - 95, 780, 90, face, { text: name, back, glow: true });
      p.boxes.push({ x: cx, y: y + side * 512, w: 840, h: 10, base: z + F - 150, top: z + F - 30, color: back });
      const m = { depth: 500, width: 840, in: face + Math.PI, out: face, name, to: (u, v) => [cx + v * side, y + side * (500 + u)] };
      if (kind === 'food') { for (const v of [-0.26, 0.26]) shelfAt(p, m, 220, m.width * v, list, v > 0 ? 3 : 0, z); shelfAt(p, m, 420, 0, list, 1, z); } else if (kind === 'eat') { counterAt(p, m, 380, 0, z, 420); for (const [k, v] of [-120, 0, 120].entries()) { const [a, b] = m.to(380, v); goods(p, list[k % list.length], a, b, z + 112); } for (const v of [-0.3, 0.3]) { const [a, b] = m.to(150, m.width * v); p.prop('table', a, b, z, 0, { detail: true }, [110, 110, 74]); for (const s of [-1, 1]) { p.prop('chair', a + s * 100, b, z, s > 0 ? Math.PI : 0, { detail: true }); p.spot('seat', a + s * 100, b, z, '앉기', { r: 100, turn: s > 0 ? Math.PI : 0 }); } } } else { for (const v of [-0.26, 0.26]) shelfAt(p, m, 230, m.width * v, list, v > 0 ? 2 : 0, z); const [a, b] = m.to(430, 0); p.prop(kind, a, b, z, m.in + Math.PI / 2, { detail: true, seed: i + f * 7 }, [240, 60, 150]); }
      if (rng() < 0.75) { const [a, b] = m.to(460, 220); p.clerks.push({ x: a, y: b, z, turn: face, at: name }); }
    };
    const G = [['과일 나라', '#3E8A4A', ['apple', 'banana', 'juice']], ['빵 굽는 마을', '#C9803A', ['bread', 'donut', 'cake']], ['시원한 음료', '#2F8FC4', ['water', 'cola', 'juice', 'milk']], ['김밥과 샌드위치', '#8A5A2E', ['sandwich', 'hotdog', 'water']], ['우유 창고', '#6FA8DC', ['milk', 'icecream', 'bubbletea']], ['달콤 상자', '#C9507E', ['cake', 'donut', 'icecream']]];
    const S = [['멋쟁이 옷장', '#7A4BB0', ['hat', 'umbrella'], 'rack'], ['장난감 왕국', '#E0A02E', ['teddy', 'robot', 'ball'], 'rack'], ['책 읽는 고래', '#3A5C9C', ['book', 'gift'], 'bookcase'], ['꽃과 선물', '#4E9A5A', ['flowers', 'gift', 'balloon'], 'rack'], ['둥둥 악기', '#8A6A3A', ['guitar', 'balloon'], 'bookcase'], ['운동장', '#C8453A', ['ball', 'umbrella'], 'rack']];
    const T = [['버거 별', '#D9443A', ['burger', 'cola', 'burger']], ['우주 피자', '#B5402A', ['pizza', 'juice', 'pizza']], ['라면 연구소', '#A8562E', ['ramen', 'water', 'ramen']], ['초밥 바다', '#2F6FB4', ['sushi', 'water', 'sushi']], ['핫도그 기차', '#E08A2E', ['hotdog', 'cola', 'hotdog']], ['버블티 숲', '#5A8A4A', ['bubbletea', 'coffee', 'cake']]];
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const k = (i + (s > 0 ? 3 : 0)) % 6; row(0, s, i, ...G[k], 'food'); row(1, s, i, S[k][0], S[k][1], S[k][2], S[k][3]); row(2, s, i, ...T[k], 'eat'); }
    for (const [i, s] of [-1, 1].entries()) { p.sign(x + s * 900, y + (h / 2 + 24) , 430, 620, 110, Math.PI / 2, { text: '중앙 쇼핑몰', back: '#C8453A', glow: true }); p.sign(x + s * 900, y - (h / 2 + 24), 430, 620, 110, -Math.PI / 2, { text: '중앙 쇼핑몰', back: '#C8453A', glow: true }); const ad = ADS[i]; for (const e of [-1, 1]) p.sign(x + s * 2100, y + e * (h / 2 + 18), 1130, 900, 420, e > 0 ? Math.PI / 2 : -Math.PI / 2, { poster: ad[0], title: ad[1], sub: ad[2], glow: true }); }
    p.landmarks.mall = { x: x - 900, y: y + h / 2 + 120, name: '중앙 쇼핑몰' };
  },
  lobby(p, l) {
    // 도시 외곽의 로비 건물(문으로 들어가면 로비)
    const w = 1700, h = 1300;
    p.boxes.push({ x: l.x, y: l.y, w: l.w - 40, h: l.h - 40, base: 0, top: 2, floor: true, paint: 'paving' });
    p.box(l.x, l.y - 250, w, h, 0, 760, { paint: 'marble', tint: '#D9D4E6', wall: true });
    p.box(l.x, l.y - 250, w + 120, h + 120, 760, 830, { color: '#3A2F5C' });
    for (const s of [-600, -300, 300, 600]) p.prop('column', l.x + s, l.y + 480, 0, 0, { tall: 760 }, [110, 110, 760]);
    p.box(l.x, l.y + 480, w, 170, 700, 770, { color: '#3A2F5C' });
    p.boxes.push({ x: l.x, y: l.y + 402, w: 420, h: 10, base: 0, top: 420, color: '#2A2140', glow: '#6A4FD0' });
    p.sign(l.x, l.y + 572, 900, 1300, 250, Math.PI / 2, { text: '스파이 대전쟁 로비', back: '#2A1F4E', glow: true });
    p.prop('statue', l.x, l.y + 850, 0, Math.PI / 2, {}, [160, 160, 420]);
    for (const [i, s] of [-1, 1].entries()) p.sign(l.x + s * 1050, l.y + 700, 420, 420, 540, Math.PI / 2, { poster: ADS[i * 2][0], title: ADS[i * 2][1], sub: ADS[i * 2][2], glow: true, stand: true });
    p.spot('door', l.x, l.y + 470, 0, '로비로 들어가기', { r: 260, to: 'lobby' });
    p.landmarks.lobby = { x: l.x + 760, y: l.y + 900, name: '로비' };
  },
  police(p, l) {
    const m = building(p, l.x, l.y - 330, 1700, 1100, { door: 's', floors: 3, name: '경찰서', back: '#22428C', wall: '#DCE4F0', tower: ['office', '#DCE6F4'], doorWidth: 280 });
    counter(p, m, 560, 0, true, 520); for (const v of [-560, 560]) { const [x, y] = m.to(880, v); p.box(x, y - 120, 460, 10, 0, 300, { color: '#8A93A0' }); p.prop('bed', x, y + 40, 0, 0, { detail: true, color: '#8A93A0' }, [210, 120, 50]); }
    for (const v of [-500, 500]) table(p, m, 330, v);
    for (const [i, x] of [-900, -450, 450, 900].entries()) p.parked.push({ kind: 'police', color: '#F2F4F8', x: l.x + x, y: l.y + 780, turn: i % 2 ? Math.PI / 2 : -Math.PI / 2 });
    p.landmarks.police = { x: l.x, y: l.y + 300, name: '경찰서' };
  },
  fire(p, l) {
    // 소방서: 활짝 열린 차고에 소방차 세 대, 출동 봉과 종탑
    const x = l.x - 250, y = l.y - 330, w = 1700, h = 1150;
    p.walls(x, y, w, h, 0, 480, { paint: 'brick', tint: '#E08070' }, { doors: [-560, 0, 560].map((at) => ({ side: 's', at, width: 420, tall: 400 })) });
    p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, 480, { color: '#B5382E' }); p.box(x, y, w, h, 480, 960, { paint: 'brick', tint: '#E08070', roof: true });
    p.boxes.push({ x, y, w, h, base: 0, top: 3, floor: true, paint: 'tarmac' });
    for (const at of [-560, 0, 560]) p.parked.push({ kind: 'fire', color: '#D42A22', x: x + at, y: y + 60, turn: Math.PI / 2 });
    p.box(l.x + 900, l.y - 500, 340, 340, 0, 1500, { paint: 'brick', tint: '#E08070', roof: true, wall: true }); p.prop('bell', l.x + 900, l.y - 500, 1500, 0);
    p.sign(x, y + h / 2 + 20, 560, 900, 130, Math.PI / 2, { text: '소방서 119', back: '#B5281E', glow: true });
    p.prop('pole', x - 280, y - 420, 0, 0, { detail: true }); for (const v of [-1, 1]) p.prop('rack', x + v * 280, y - 540, 0, 0, { detail: true, seed: 2 }, [240, 60, 150]);
    p.clerks.push({ x: x + 280, y: y + 300, turn: Math.PI / 2, at: '소방서' });
    p.landmarks.fire = { x, y: y + h / 2 + 200, name: '소방서' };
  },
  hotel(p, l) {
    const m = building(p, l.x, l.y - 250, 1900, 1200, { door: 's', floors: 13, name: '달빛 호텔', back: '#3A2F5C', tower: ['hotel', '#F4E6CE'], wall: '#EFE3CC', doorWidth: 320, ground: 520, ad: { poster: 'frost', title: '만년서리', sub: '전설 무기 · 200코인', w: 700, h: 460 } });
    counter(p, m, 900, 0, true, 700);
    for (const v of [-560, 560]) { const [x, y] = m.to(400, v); p.prop('rug', x, y, 3, 0, { detail: true }); for (const s of [-1, 1]) { p.prop('sofa', x + s * 170, y, 0, s > 0 ? Math.PI : 0, { detail: true, color: '#8A2E3E' }, [90, 220, 50]); p.spot('seat', x + s * 170, y, 0, '앉기', { r: 130, turn: s > 0 ? Math.PI : 0 }); } p.prop('table', x, y, 0, 0, { detail: true, low: true }, [90, 90, 40]); }
    wallProp(p, m, 'plant', 0.12, [-0.2, 0.2, -0.45, 0.45], [50, 50, 120]); wallProp(p, m, 'elevator', 0.985, [-0.3, 0.3]);
    { const [x, y] = m.to(620, 700); p.prop('piano', x, y, 0, Math.PI / 2, { detail: true }, [150, 160, 110]); }
    p.prop('fountain', l.x, l.y + 850, 0, 0, { big: true }, [420, 420, 70]); for (const s of [-1, 1]) p.parked.push({ kind: 'taxi', color: '#F2C23A', x: l.x + s * 650, y: l.y + 850, turn: 0 });
    p.landmarks.hotel = { x: l.x, y: l.y + 480, name: '달빛 호텔' };
  },
  hospital(p, l) {
    const m = building(p, l.x, l.y - 250, 1800, 1200, { door: 's', floors: 5, name: '행복 병원 +', back: '#C8453A', tower: ['office', '#F4F8FA'], wall: '#F6F8FA', doorWidth: 300 });
    counter(p, m, 480, 0, true, 420); for (const v of [-700, -420, 420, 700]) { const [x, y] = m.to(980, v); p.prop('bed', x, y, 0, m.out, { detail: true, color: '#BFE0EA' }, [210, 120, 50]); p.spot('seat', x, y, 0, '눕기', { r: 130, turn: m.out }); }
    for (const s of [-1, 1]) p.parked.push({ kind: 'ambulance', color: '#F4F6F8', x: l.x + s * 700, y: l.y + 800, turn: Math.PI / 2 });
    p.landmarks.hospital = { x: l.x, y: l.y + 460, name: '행복 병원' };
  },
  airport(p, l) {
    // 공항: 북쪽 활주로, 비행기 네 대, 터미널과 관제탑
    p.boxes.push({ x: l.x, y: l.y, w: l.w - 40, h: l.h - 40, base: 0, top: 2, floor: true, paint: 'tarmac' });
    p.runway = { x: l.x, y: l.y - 850, w: l.w - 300, h: 480 };
    const m = building(p, l.x - 400, l.y + 780, 4200, 820, { door: 's', floors: 0, name: '도시 국제공항', back: '#2F5C8C', wall: '#E6ECF2', ground: 520, doorWidth: 460, inside: '#DDE3EA' });
    for (const v of [-1300, -650, 650, 1300]) { counter(p, m, 520, v, true, 460); const [x, y] = m.to(230, v); p.prop('sofa', x, y, 0, m.in, { detail: true, color: '#3A5C8C', wide: 420 }, [90, 420, 50]); p.spot('seat', x, y, 0, '앉기', { r: 170, turn: m.in }); }
    wallProp(p, m, 'plant', 0.15, [-0.1, 0.1, -0.46, 0.46], [50, 50, 120]); { const [x, y] = m.to(300, 0); p.sign(x, y - 380, 380, 900, 200, Math.PI / 2, { text: '09:20 제주   10:05 독도   11:40 달', back: '#10161E', glow: true }); }
    p.prop('controltower', l.x + 2300, l.y + 700, 0, 0, {}, [320, 320, 1500]);
    for (const [i, x] of [-3200, -1500, 300].entries()) p.prop('plane', l.x + x, l.y - 120, 0, Math.PI / 2 * -1, { color: ['#2F6FB4', '#C8453A', '#3E8A5A'][i] }, [420, 1000, 300]);
    p.prop('plane', l.x + 2300, l.y - 300, 0, 0, { color: '#E0A02E' }, [1000, 420, 300]);
    p.landmarks.airport = { x: l.x - 400, y: l.y + 1230, name: '도시 국제공항' };
  },
};
function shelfAt(p, m, u, v, list, k, z) {
  const [x, y] = m.to(u, v), turn = m.in + Math.PI / 2;
  p.prop('shelf', x, y, z, turn, { detail: true, seed: k }, [300, 70, 150]);
  for (const [i, o] of [-95, 0, 95].entries()) goods(p, list[(k + i) % list.length], x + Math.cos(turn) * o, y + Math.sin(turn) * o, z + 152);
}
function counterAt(p, m, u, v, z, wide) { const [x, y] = m.to(u, v); p.prop('counter', x, y, z, m.in + Math.PI / 2, { detail: true, wide }, [wide, 80, 108]); }

/** 차가 도는 길(구역 둘레를 오른쪽 차로로 한 바퀴). 구역 lot 바깥 d만큼 떨어진 네모 */
export const LANE = WALK + 150;
export function laneOf(lot) { const a = lot.w / 2 + LANE, b = lot.h / 2 + LANE; return { x: lot.x, y: lot.y, a, b, length: (a + b) * 4 }; }
/** 네모 길에서 s만큼 간 자리와 방향(시계 방향: 도로 오른쪽으로 달린다) */
export function onLoop(loop, s) {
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
  if (x < 0 || y < 0) return false;
  const lot = cityPlan().lots.some((l) => Math.abs(x - l.x) < l.w / 2 + WALK && Math.abs(y - l.y) < l.h / 2 + WALK);
  return !lot && (m(x, COLS) || m(y, ROWS));
}
export { VEHICLES, FOODS, DRINKS, GOODS };

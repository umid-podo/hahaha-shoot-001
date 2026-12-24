import { goods, shelfAt, counterAt } from './cityblocks.js';

/**
 * 대형 쇼핑몰(3층). 도시의 쇼핑몰(cityblocks.js BUILD.mall)과 쇼핑몰 맵(arenas.js)이 이 설계도 하나를 함께 쓴다.
 * 바깥: 짙은 초록 상자 건물과 모서리의 유리 탑, 크림색 아랫벽, 노란 말뚝이 늘어선 주차장.
 * 안: 회색 바닥에 나무 널 길, 남색 허리벽을 두른 홀과 에스컬레이터, 올리브색 칸막이 전시장, 짙은 갈색 화분, 검은 천장의 은은한 등.
 */
export const MALL = { w: 8000, h: 4200, F: 470, floors: 3, hole: { hw: 1900, hh: 620 }, side: { x: 3000, hw: 560, hh: 230 }, front: 1850, back: 150, tower: { x: -2664, w: 1300, h: 640, top: 1880 } };
const GREEN = '#1F4B39', CREAM = '#EFE5CF', NAVY = '#1D2B48', OLIVE = '#7D8650', FRAME = '#26282D', YELLOW = '#F4C91C', DARK = '#17181B', BROWN = '#3A271C', GRAY = '#A39E94';
const S = 700, SLOT = 888, FRONT = MALL.h / 2 - S; // 가게 깊이·너비, 가운데에서 가게 앞까지

const FOOD = [['과일 나라', ['apple', 'banana', 'juice']], ['빵 굽는 마을', ['bread', 'donut', 'cake']], ['시원한 음료', ['water', 'cola', 'juice', 'milk']], ['김밥과 샌드위치', ['sandwich', 'hotdog', 'water']], ['우유 창고', ['milk', 'icecream', 'bubbletea']], ['달콤 상자', ['cake', 'donut', 'icecream']], ['원두 볶는 집', ['coffee', 'cake', 'bread']]];
const STORE = [['멋쟁이 옷장', ['hat', 'umbrella'], 'rack'], ['장난감 왕국', ['teddy', 'robot', 'ball'], 'rack'], ['책 읽는 고래', ['book', 'gift'], 'bookcase'], ['꽃과 선물', ['flowers', 'gift', 'balloon'], 'rack'], ['둥둥 악기', ['guitar', 'balloon'], 'bookcase'], ['운동장', ['ball', 'umbrella'], 'rack'], ['포근한 이불', ['teddy', 'gift'], 'bookcase']];
const DINER = [['버거 별', ['burger', 'cola', 'burger']], ['우주 피자', ['pizza', 'juice', 'pizza']], ['라면 연구소', ['ramen', 'water', 'ramen']], ['초밥 바다', ['sushi', 'water', 'sushi']], ['핫도그 기차', ['hotdog', 'cola', 'hotdog']], ['버블티 숲', ['bubbletea', 'coffee', 'cake']], ['생선 굽는 집', ['fish', 'water', 'fish']]];

/** 설계도 p의 (x, y)를 건물 가운데로 삼아 그린다 */
export function buildMall(p, x, y) {
  const { w, h, F, floors, hole, side, tower } = MALL, top = F * floors, south = y + h / 2, north = y - h / 2;
  const rail = (cx, cy, rw, rh, z) => { // 남색 허리벽 위에 유리와 쇠 난간
    p.box(cx, cy, Math.max(rw, 16), Math.max(rh, 16), z, z + 58, { color: NAVY });
    p.box(cx, cy, Math.max(rw, 5), Math.max(rh, 5), z + 58, z + 96, { glass: true });
    p.boxes.push({ x: cx, y: cy, w: Math.max(rw, 9), h: Math.max(rh, 9), base: z + 96, top: z + 103, color: '#C6CCD4' });
  };
  // ── 층 바닥과 검은 천장 ──
  p.boxes.push({ x, y, w, h, base: 2, top: 5, floor: true, color: GRAY, rough: 0.3 });
  const hall = [x - hole.hw, y - hole.hh, x + hole.hw, y + hole.hh], sides = [-1, 1].map((s) => [x + s * side.x - side.hw, y - side.hh, x + s * side.x + side.hw, y + side.hh]);
  for (let f = 1; f <= floors; f++) {
    const from = p.boxes.length, roof = f === floors;
    p.slab(x - w / 2, y - h / 2, x + w / 2, y + h / 2, f * F, { color: roof ? '#5A6068' : GRAY, rough: roof ? 0.9 : 0.3 }, roof ? [] : [hall, ...sides]);
    for (const b of p.boxes.slice(from)) p.boxes.push({ ...b, base: f * F - 37, top: f * F - 30, slab: false, color: DARK, rough: 0.95 });
  }
  // ── 나무 널 길: 홀 둘레와 가게 앞을 잇는다 ──
  for (let f = 0; f < floors; f++) {
    const z = f * F + (f ? 0 : 5), path = (a, b, c, d) => p.boxes.push({ x: x + a, y: y + b, w: c, h: d, base: z, top: z + 1.2, floor: true, paint: 'planks', tint: '#D9B384' });
    for (const s of [-1, 1]) { path(0, s * 1010, 7000, 230); path(s * 2160, 0, 230, 1790); path(s * 3780, 0, 230, 1790); }
    // 은은한 등: 작은 갓등과 가는 줄 등, 바닥에 번지는 빛
    for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) {
      const lx = x + i * SLOT, ly = y + s * 1010;
      p.boxes.push({ x: lx, y: ly, w: 26, h: 26, base: z + F - 66, top: z + F - 37, color: '#2A2C31', detail: true }, { x: lx, y: ly, w: 18, h: 18, base: z + F - 70, top: z + F - 66, color: '#FFE3B0', glow: '#FFC670', detail: true });
      p.pools.push({ x: lx, y: ly, z: z + 3, r: 300 });
      if (Math.abs(i) > 2) for (const e of [260, 620]) { p.boxes.push({ x: lx, y: y + s * e, w: 220, h: 12, base: z + F - 52, top: z + F - 46, color: '#FFF0D0', glow: '#E8C890', detail: true }); p.pools.push({ x: lx, y: y + s * e, z: z + 3, r: 260 }); }
    }
    for (const b of [-1500, -500, 500, 1500]) p.boxes.push({ x, y: y + b, w: w - 60, h: 26, base: (f + 1) * F - 62, top: (f + 1) * F - 37, color: '#0F1012', detail: Math.abs(b) < 600 && f < 2, hallBeam: true });
  }
  p.boxes = p.boxes.filter((b) => !(b.hallBeam && Math.abs(b.y - y) < 600 && b.top < top - 40)); // 홀을 가로지르는 보는 맨 위층에만
  // ── 바깥벽 ──
  const DOORS = [{ side: 's', at: tower.x, width: 760, tall: 360 }, { side: 's', at: 1776, width: 520, tall: 320 }, { side: 'n', at: -1776, width: 520, tall: 320 }, { side: 'n', at: 2664, width: 520, tall: 320 }, { side: 'w', at: 0, width: 520, tall: 320 }, { side: 'e', at: 0, width: 520, tall: 320 }];
  p.walls(x, y, w, h, 0, F, { color: CREAM }, { doors: DOORS });
  p.walls(x, y, w, h, F, top + 90, { color: GREEN, far: true }, { thick: 40 });
  // 크림색 아랫벽 앞의 유리와 회색 띠
  for (const [s, len, vertical] of [['s', w, 0], ['n', w, 0], ['w', h, 1], ['e', h, 1]]) {
    const out = s === 's' || s === 'e' ? 1 : -1, gaps = DOORS.filter((d) => d.side === s), n = Math.round(len / 500), step = len / n;
    const put = (at, size, d, thick, b, t, look) => p.box(vertical ? x + out * (w / 2 + d) : x + at, vertical ? y + at : y + out * (h / 2 + d), vertical ? thick : size, vertical ? size : thick, b, t, look);
    for (let i = 0; i < n; i++) {
      const at = -len / 2 + step * (i + 0.5);
      if (gaps.some((d) => Math.abs(d.at - at) < d.width / 2 + step / 2)) continue;
      put(at, step - 14, 34, 10, 96, F - 60, { glass: true }); put(at, step, 34, 34, 0, 96, { color: '#7E838A' });
      put(at - step / 2, 14, 34, 26, 96, F - 60, { color: '#F4F5F3', solid: false });
    }
    put(0, len + 100, 34, 60, F - 60, F, { color: GREEN });
    // 넓은 초록 벽의 이음매
    for (let i = 1; i < len / 1000; i++) put(-len / 2 + i * 1000, 6, 22, 4, F, top + 90, { color: '#173A2C', solid: false });
  }
  const big = (sx, sy, z, sw, sh, turn, text, opt = {}) => p.sign(sx, sy, z, sw, sh, turn, { text, back: '#17382B', flat: true, ...opt });
  big(x + 900, south + 44, 960, 3000, 420, Math.PI / 2, '중앙 쇼핑몰'); big(x, north - 44, 960, 3000, 420, -Math.PI / 2, '중앙 쇼핑몰');
  big(x - w / 2 - 44, y, 960, 2200, 320, Math.PI, '중앙 쇼핑몰'); big(x + w / 2 + 44, y, 960, 2200, 320, 0, '중앙 쇼핑몰');
  for (const d of DOORS.slice(1)) { // 문 위의 차양과 파란 문짝
    const v = d.side === 'w' || d.side === 'e', out = d.side === 's' || d.side === 'e' ? 1 : -1, cx = v ? x + out * w / 2 : x + d.at, cy = v ? y + d.at : y + out * h / 2;
    p.boxes.push({ x: cx + (v ? out * 130 : 0), y: cy + (v ? 0 : out * 130), w: v ? 260 : 640, h: v ? 640 : 260, base: d.tall + 20, top: d.tall + 44, color: '#F4F5F3' });
    for (const e of [-1, 1]) p.box(cx + (v ? out * 90 : e * (d.width / 2 + 8)), cy + (v ? e * (d.width / 2 + 8) : out * 90), v ? 130 : 12, v ? 12 : 130, 0, 290, { color: '#2F62B4' });
  }
  // ── 모서리의 유리 탑: 흰 틀, 파란 두 짝 문 ──
  {
    const tx = x + tower.x, ty = south + tower.h / 2 + 20, tw = tower.w, th = tower.h, T = tower.top, white = { color: '#F6F7F5', far: true }, thin = { color: '#F6F7F5' };
    p.boxes.push({ x: tx, y: ty, w: tw, h: th, base: 2, top: 5.5, floor: true, color: '#B9BDC2', rough: 0.3 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) p.box(tx + s * tw / 2, ty + e * th / 2, 54, 54, 0, T, white);
    for (const [s, len, vertical] of [[1, tw, 0], [-1, th, 1], [2, th, 1]]) {
      const gx = vertical ? tx + (s === 2 ? 1 : -1) * tw / 2 : tx, gy = vertical ? ty : ty + th / 2, pane = (at, size, b, t) => p.box(vertical ? gx : gx + at, vertical ? gy + at : gy, vertical ? 10 : size, vertical ? size : 10, b, t, { glass: true });
      if (vertical) pane(0, len - 54, 0, T); else { for (const e of [-1, 1]) pane(e * (len / 4 + 95), len / 2 - 220, 0, 330); pane(0, len - 54, 330, T); }
      for (let i = 1; i < 6; i++) p.boxes.push({ x: gx, y: gy, w: vertical ? 22 : len, h: vertical ? len : 22, base: (T / 6) * i - 9 + (i === 1 ? 30 : 0), top: (T / 6) * i + 9 + (i === 1 ? 30 : 0), ...thin });
      for (let i = 1; i < (vertical ? 3 : 6); i++) { const at = -len / 2 + (len / (vertical ? 3 : 6)) * i; p.boxes.push({ x: vertical ? gx : gx + at, y: vertical ? gy + at : gy, w: 16, h: 16, base: vertical || Math.abs(at) > 240 ? 0 : 345, top: T, ...thin }); }
    }
    p.box(tx, ty - th / 2, tw, 24, top + 90, T, { color: '#DCE2E4', far: true });
    p.box(tx, ty, tw + 90, th + 90, T, T + 46, white);
    for (const e of [-1, 1]) p.box(tx + e * 214, ty + th / 2 + 80, 12, 170, 0, 318, { color: '#2F62B4' }); // 활짝 열린 문
    p.boxes.push({ x: tx, y: ty + th / 2 + 110, w: 760, h: 240, base: 336, top: 356, color: '#F6F7F5' });
    big(tx, ty + th / 2 + 36, T - 330, 1000, 210, Math.PI / 2, '중앙 쇼핑몰');
  }
  // ── 홀: 에스컬레이터 네 대와 구름다리 ──
  const steps = { color: '#4A4F58', escalator: true }, run = hole.hw - 980;
  for (const s of [-1, 1]) {
    p.stairs(x + s * (980 + run / 2), y + s * 200, run, 180, 0, F, 'x', s, steps);
    p.stairs(x + s * (980 + run / 2), y - s * 200, run, 180, F, F * 2, 'x', -s, steps);
    p.floorPiece(x + s * 850 - 131, y - hole.hh, x + s * 850 + 131, y + hole.hh, F * 2, { color: GRAY, rough: 0.3 });
    p.boxes.push({ x: x + s * 850, y, w: 262, h: hole.hh * 2, base: F * 2 - 37, top: F * 2 - 30, color: DARK });
    rail(x + s * 722, y, 0, hole.hh * 2, F * 2);
    for (const [a, b] of [[-hole.hh, -s * 200 - 100], [-s * 200 + 100, hole.hh]]) rail(x + s * 978, y + (a + b) / 2, 0, b - a, F * 2);
    // 홀 양 끝: 에스컬레이터가 닿는 곳만 비운다
    for (const [a, b] of [[-hole.hh, -300], [-100, 100], [300, hole.hh]]) { rail(x + s * (hole.hw + 4), y + (a + b) / 2, 0, b - a, F); }
    rail(x + s * (hole.hw + 4), y, 0, hole.hh * 2, F * 2);
    for (const e of [-1, 1]) {
      rail(x, y + e * (hole.hh + 4), hole.hw * 2, 0, F); // 두 번 겹치지 않게 아래에서 거른다
      for (const [a, b] of [[-hole.hw, -981], [-719, 719], [981, hole.hw]]) rail(x + (a + b) / 2, y + e * (hole.hh + 4), b - a, 0, F * 2);
    }
    // 동서 끝의 에스컬레이터: 1층에서 2층, 2층에서 3층
    const cx = x + s * side.x;
    p.stairs(cx, y - 115, side.hw * 2, 180, 0, F, 'x', s, steps); p.stairs(cx, y + 115, side.hw * 2, 180, F, F * 2, 'x', -s, steps);
    for (const f of [1, 2]) {
      for (const e of [-1, 1]) rail(cx, y + e * (side.hh + 6), side.hw * 2, 0, f * F);
      // 1층에서 올라온 쪽은 비우고, 반대쪽 끝과 옆 빈틈을 막는다
      const land = f === 1 ? s : -s, lane = f === 1 ? -1 : 1;
      rail(cx - land * (side.hw + 6), y + (f === 1 ? -115 : 0), 0, f === 1 ? 230 : side.hh * 2, f * F);
      rail(cx + land * (side.hw + 6), y - lane * 115, 0, 230, f * F);
    }
  }
  const seen = new Set(); // 똑같은 난간이 두 번 놓인 것을 지운다
  for (const k of ['boxes', 'highs']) p[k] = p[k].filter((b) => { const q = b.w > 3000 && b.h < 20 ? `${k}|${b.x}|${b.y}|${b.w}|${b.base}|${b.top ?? b.height}|${b.glass}` : null; if (q && seen.has(q)) return false; if (q) seen.add(q); return true; });
  // 홀 바닥의 큰 화분과 긴 의자
  for (const s of [-1, 1]) for (const e of [-1, 1]) { p.prop('planterbox', x + s * 1340, y + e * 470, 0, 0, { long: 420 }, [420, 110, 78]); p.pools.push({ x: x + s * 1100, y: y + e * 400, z: 8, r: 420 }); }
  for (const s of [-1, 1]) p.pools.push({ x: x + s * 400, y, z: 8, r: 520 });
  // ── 가게: 어두운 틀의 진열창, 크림색 벽, 하얀 간판 상자 ──
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shop = (f, sd, i, name, list, kind) => {
    const cx = x + (i - 4) * SLOT, z = f * F, face = sd > 0 ? -Math.PI / 2 : Math.PI / 2, fy = y + sd * FRONT, wide = SLOT - 14;
    const d = DOORS.find((q) => q.side === (sd > 0 ? 's' : 'n') && Math.abs(q.at - (cx - x)) < 200);
    p.box(cx - SLOT / 2, y + sd * (FRONT + S / 2), 16, S - 30, z, z + F - 37, { color: CREAM, wall: true });
    if (i === 8) p.box(cx + SLOT / 2, y + sd * (FRONT + S / 2), 16, S - 30, z, z + F - 37, { color: CREAM, wall: true });
    if (f === 0 && d) { p.boxes.push({ x: cx, y: fy, w: wide, h: 40, base: 372, top: F - 37, color: CREAM }); p.sign(cx, fy - sd * 24, 402, 420, 56, face, { text: '나가는 문', back: '#2F62B4' }); p.pools.push({ x: cx, y: fy + sd * 340, z: 8, r: 340 }); return; }
    p.boxes.push({ x: cx, y: fy, w: wide, h: 34, base: z + 300, top: z + F - 37, color: CREAM });
    for (const s of [-1, 1]) { // 진열창
      const gx = cx + s * 327;
      p.box(gx, fy, 220, 10, z + 24, z + 288, { glass: true, wall: true }); p.box(gx, fy, 236, 30, z, z + 24, { color: FRAME });
      p.boxes.push({ x: gx, y: fy, w: 236, h: 20, base: z + 286, top: z + 300, color: FRAME }); for (const e of [-1, 1]) p.boxes.push({ x: gx + e * 113, y: fy, w: 12, h: 24, base: z, top: z + 300, color: FRAME });
    }
    p.boxes.push({ x: cx, y: fy - sd * 34, w: 480, h: 40, base: z + 318, top: z + 402, color: '#F7F6F1' });
    p.sign(cx, fy - sd * 56, z + 360, 470, 76, face, { text: name, back: '#F7F6F1', ink: '#2A2C31', flat: true, glow: true });
    p.boxes.push({ x: cx, y: fy + sd * 340, w: 240, h: 26, base: z + F - 48, top: z + F - 40, color: '#FFE9C4', glow: '#E8BE80', detail: true }); p.pools.push({ x: cx, y: fy + sd * 330, z: z + 8, r: 330 });
    const m = { in: face + Math.PI, out: face, name, to: (u, v) => [cx + v * sd, fy + sd * u] };
    if (kind === 'food') { for (const v of [-0.27, 0.27]) shelfAt(p, m, 250, wide * v, list, v > 0 ? 3 : 0, z); shelfAt(p, m, 470, 0, list, 1, z); } else if (kind === 'eat') {
      counterAt(p, m, 480, 0, z, 420); for (const [k, v] of [-120, 0, 120].entries()) { const [a, b] = m.to(480, v); goods(p, list[k % list.length], a, b, z + 112); }
      for (const v of [-0.27, 0.27]) { const [a, b] = m.to(230, wide * v); p.prop('table', a, b, z, 0, { detail: true }, [110, 110, 74]); for (const s of [-1, 1]) { p.prop('chair', a + s * 100, b, z, s > 0 ? Math.PI : 0, { detail: true }); p.spot('seat', a + s * 100, b, z, '앉기', { r: 100, turn: s > 0 ? Math.PI : 0 }); } }
    } else { for (const v of [-0.27, 0.27]) shelfAt(p, m, 270, wide * v, list, v > 0 ? 2 : 0, z); const [a, b] = m.to(590, 0); p.prop(kind, a, b, z, m.in + Math.PI / 2, { detail: true, seed: i + f * 7 }, [240, 60, 150]); }
    if (rnd() < 0.6) { const [a, b] = m.to(590, 260); p.clerks.push({ x: a, y: b, z, turn: face, at: name }); }
  };
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const k = (i + (s > 0 ? 3 : 0)) % 7;
    shop(0, s, i, ...FOOD[k], 'food'); shop(1, s, i, ...STORE[k]); shop(2, s, i, ...DINER[k], 'eat');
  }
  // ── 전시장: 올리브색 칸막이에 하얀 틀, 하얀 가구 ──
  const scene = (cx, cy, z, k, s, e) => { // 칸막이 뒤는 바깥(e 쪽), 방은 홀 쪽으로 열려 있다
    const wall = { color: k % 3 === 1 ? NAVY : OLIVE, wall: true }, by = cy + e * 210;
    p.box(cx, by, 620, 16, z, z + 260, wall); p.box(cx + s * 310, cy + e * 60, 16, 300, z, z + 260, wall);
    p.boxes.push({ x: cx, y: by, w: 628, h: 24, base: z + 260, top: z + 270, color: '#F4F4F0' }, { x: cx + s * 310, y: cy + e * 60, w: 24, h: 308, base: z + 260, top: z + 270, color: '#F4F4F0' });
    for (const o of [-180, 0, 180]) p.boxes.push({ x: cx + o, y: by - e * 10, w: 96, h: 4, base: z + 150, top: z + 226, color: '#F4F4F0', detail: true }, { x: cx + o, y: by - e * 12.5, w: 78, h: 3, base: z + 159, top: z + 217, color: ['#C9A878', '#5A7A8C', '#B5654A'][(k + (o > 0 ? 1 : 0)) % 3], detail: true });
    const turn = e > 0 ? -Math.PI / 2 : Math.PI / 2, white = '#F2F1EC';
    if (k % 3 === 0) { p.prop('sofa', cx - s * 60, by - e * 80, z, turn, { detail: true, color: white, wide: 260 }, [100, 260, 50]); p.spot('seat', cx - s * 60, by - e * 80, z, '소파에 앉기', { r: 130, turn }); p.prop('table', cx - s * 60, by - e * 230, z, 0, { detail: true, low: true }, [90, 90, 40]); p.prop('lampstand', cx + s * 230, by - e * 70, z, 0, { detail: true }); }
    else if (k % 3 === 1) { p.prop('bed', cx, by - e * 150, z, turn, { detail: true, color: white }, [230, 130, 50]); p.prop('lampstand', cx + 130, by - e * 60, z, 0, { detail: true }); p.prop('plant', cx - 190, by - e * 70, z, 0, { detail: true }, [50, 50, 110]); }
    else { p.prop('table', cx - s * 40, by - e * 190, z, Math.PI / 2, { detail: true, big: true }, [150, 220, 74]); for (const a of [-1, 1]) for (const b of [-60, 60]) p.prop('chair', cx - s * 40 + b, by - e * (190 + a * 115), z, a > 0 ? (e > 0 ? Math.PI / 2 : -Math.PI / 2) : (e > 0 ? -Math.PI / 2 : Math.PI / 2), { detail: true, color: white }); p.prop('plant', cx + s * 240, by - e * 60, z, 0, { detail: true }, [50, 50, 110]); }
    p.pools.push({ x: cx, y: cy, z: z + 8, r: 360 });
  };
  for (let f = 0; f < floors; f++) for (const s of [-1, 1]) for (const e of [-1, 1]) for (const [i, u] of [2620, 3380].entries()) scene(x + s * u, y + e * 610, f * F, f + i + (e > 0 ? 1 : 0) + (s > 0 ? 1 : 0), s * (i ? 1 : -1), e);
  // 층마다 노란 기둥: 도드라진 노란 글자
  for (let f = 0; f < floors; f++) for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const cx = x + s * 1560, cy = y + e * 790, z = f * F; // 홀 난간 바로 바깥
    p.box(cx, cy, 300, 110, z, z + F - 37, { color: YELLOW, wall: true });
    for (const q of [-1, 1]) p.sign(cx, cy + q * 57, z + 250, 270, 150, q * Math.PI / 2, { text: `${f + 1}층`, back: YELLOW, ink: '#FFE56A', edge: '#B8900A', flat: true });
    // 짙은 갈색 큰 화분(어두운 복도)
    if (f) p.prop('planterbox', x + s * 330, y + e * 770, z, 0, { long: 520 }, [520, 110, 78]);
  }
  for (let f = 0; f < floors; f++) for (const s of [-1, 1]) p.sign(x + s * (w / 2 - 24), y + 640, f * F + 250, 620, 120, s > 0 ? Math.PI : 0, { text: ['1층 먹거리 · 전시장', '2층 옷 · 장난감 · 책', '3층 식당가'][f], back: NAVY });
  // ── 앞 주차장 ──
  const py = south + 1130, pw = 5700, px = x + 1000;
  p.boxes.push({ x, y: south + MALL.front / 2 + 30, w: w + 500, h: MALL.front, base: 2, top: 3, floor: true, paint: 'asphalt', tint: '#C4C7CB' }, { x, y: south + 190, w: w + 500, h: 380, base: 2, top: 6, floor: true, paint: 'paving', tint: '#D2CEC4' });
  for (const [row, dir] of [[py - 180, 1], [py + 500, -1]]) {
    for (let i = 0; i <= 17; i++) p.boxes.push({ x: px - pw / 2 + i * (pw / 17), y: row, w: 9, h: 420, base: 3, top: 4.4, color: '#F2F3F1' });
    p.boxes.push({ x: px, y: row - dir * 210, w: pw, h: 9, base: 3, top: 4.4, color: '#F2F3F1' });
    for (let i = 0; i < 17; i++) if (rnd() < 0.42) p.parked.push({ x: px - pw / 2 + (i + 0.5) * (pw / 17), y: row, kind: ['sedan', 'cabrio', 'suv', 'sedan'][Math.floor(rnd() * 4)], turn: dir > 0 ? Math.PI / 2 : -Math.PI / 2, color: ['#E8E9EB', '#2A2E36', '#8A93A0', '#B5302A', '#2F5C9C', '#D9D2C0'][Math.floor(rnd() * 6)] });
  }
  for (let i = 0; i < 26; i++) { const bx = x - 1700 + i * 220; if (Math.abs(bx - x - 1776) > 300) p.prop('yellowpost', bx, south + 360, 0, 0, {}, [22, 22, 96]); }
  for (const u of [-3700, -1500, 300, 2700, 3900]) { p.prop('blacklamp', x + u, south + 440, 0, Math.PI / 2, {}, [24, 24, 480]); p.pools.push({ x: x + u, y: south + 520, z: 9, r: 460, night: true }); }
  for (const u of [-1300, -500, 700, 2900]) { p.prop('bench', x + u, south + 130, 0, Math.PI / 2, {}, [60, 170, 50]); p.spot('seat', x + u, south + 130, 0, '앉기', { r: 110, turn: Math.PI / 2 }); }
  for (const s of [-1, 1]) p.prop('chainfence', x + s * (w / 2 + 230), south + 900, 0, 0, { long: 1500 }, [12, 1500, 210]);
  p.landmarks.mall = { x: x + tower.x, y: south + tower.h + 260, name: '중앙 쇼핑몰' };
}

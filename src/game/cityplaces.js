import { building, goods, shelf, counter, wallProp, shelfAt, ADS } from './cityblocks.js';
import { CAR_COLORS } from './vehicles.js';

/**
 * 도시의 큰 명소와 아파트: 항구·수목원·대형 카페·학교·대형 빌딩. 쓰는 법은 cityblocks.js의 BUILD와 같다.
 * 높이가 다른 층에서는 z를 적어 준다.
 */
const PI = Math.PI;
const ground = (p, l, look) => p.boxes.push({ x: l.x, y: l.y, w: l.w - 40, h: l.h - 40, base: 0, top: 2, floor: true, ...look });
/** 의자 하나와 앉는 자리 */
function chair(p, x, y, z, turn, opts = {}) { p.prop('chair', x, y, z, turn, { detail: true, ...opts }); p.spot('seat', x, y, z, '앉기', { r: 95, turn }); }
/** 둥근 탁자와 의자 둘. out이면 밖에 놓아 멀리서도 보인다 */
function tea(p, x, y, z, out = false) {
  p.prop('table', x, y, z, 0, { detail: !out }, [110, 110, 74]);
  for (const s of [-1, 1]) chair(p, x + s * 105, y, z, s > 0 ? PI : 0, { detail: !out });
}
function sofa(p, x, y, z, turn, color, wide = 220) { p.prop('sofa', x, y, z, turn, { detail: true, color, wide }, [90, wide, 50]); p.spot('seat', x, y, z, '앉기', { r: 130, turn }); }
function bench(p, x, y, z, turn, label = '앉기') { p.prop('bench', x, y, z, turn, {}, [60, 170, 46]); p.spot('seat', x, y, z, label, { r: 130, turn }); }
function vending(p, x, y, z, turn, item) { p.prop('vending', x, y, z, turn, { seed: item === 'cola' ? 1 : -1 }, [90, 80, 190]); goods(p, item, x + Math.cos(turn) * 55, y + Math.sin(turn) * 55, z + 60); }
/** 난간: 가로대 둘과 기둥. 막는 벽은 높이 86 */
function rail(p, x, y, w, h, z = 0, look = { color: '#F4F6F8' }) {
  p.solid(x, y, w, h, z, z + 86);
  for (const [a, b] of [[78, 88], [40, 46]]) p.boxes.push({ x, y, w, h, base: z + a, top: z + b, ...look });
  const n = Math.max(1, Math.round(Math.max(w, h) / 170));
  for (let i = 0; i <= n; i++) p.boxes.push({ x: w > h ? x - w / 2 + 5 + ((w - 10) * i) / n : x, y: w > h ? y : y - h / 2 + 5 + ((h - 10) * i) / n, w: 9, h: 9, base: z, top: z + 80, ...look });
}

export const PLACES = {
  apartments(p, l, rng) {
    // 1층에 들어갈 수 있는 아파트 세 동과 놀이터
    ground(p, l, { paint: 'grass' });
    p.boxes.push({ x: l.x, y: l.y + 150, w: l.w - 200, h: 340, base: 2, top: 4, floor: true, paint: 'paving' }, { x: l.x, y: l.y + 780, w: 420, h: 1000, base: 2, top: 4, floor: true, paint: 'paving' });
    const name = ['햇살', '별빛', '푸른', '은하'][l.c % 4], tower = [['hotel', '#E6EEF4'], ['hotel', '#F4E6D8'], ['office', '#E4F0E6'], ['brick', '#EADCD0']][l.c % 4];
    for (const [i, [x, y, w, door]] of [[-660, -640, 1040, 's'], [660, -640, 1040, 's'], [-720, 820, 900, 'n']].entries()) {
      const m = building(p, l.x + x, l.y + y, w, 620, { door, floors: 9 + Math.floor(rng() * 7), name: `${name} 아파트 ${101 + i}동`, back: '#3A5C78', tower, wall: '#ECE8E0', ground: 380, doorWidth: 260 });
      const [sx, sy] = m.to(330, -w * 0.3); sofa(p, sx, sy, 0, m.out, '#4A6C5C'); wallProp(p, m, 'elevator', 0.97, [-0.12, 0.12]); wallProp(p, m, 'plant', 0.85, [-0.42, 0.42], [50, 50, 120]);
      counter(p, m, 380, w * 0.3, true, 200);
    }
    p.prop('swing', l.x + 520, l.y + 700, 0, 0); p.prop('slide', l.x + 900, l.y + 560, 0, 0.5, {}, [150, 90, 100]); bench(p, l.x + 620, l.y + 1080, 0, -PI / 2); bench(p, l.x + 960, l.y + 1080, 0, -PI / 2);
    for (let i = 0; i < 3; i++) p.parked.push({ kind: ['sedan', 'suv', 'sport'][Math.floor(rng() * 3)], color: CAR_COLORS[Math.floor(rng() * 10)], x: l.x - 950 + i * 520, y: l.y + 60, turn: 0 });
    for (const [x, y] of [[0, -640], [1150, 300], [350, 420], [1150, 850], [-1180, -100]]) p.trees.push({ x: l.x + x, y: l.y + y, k: 1.1 + rng() * 0.3 });
  },

  harbor(p, l) {
    // 항구: 수산시장·여객선 터미널·창고·컨테이너, 도로 남쪽의 부두와 탈 수 있는 여객선, 등대
    const { x, y } = l, quay = y + 2300, edge = quay + 400, metal = { color: '#C9D2DA' };
    ground(p, l, { paint: 'tarmac' });
    const m = building(p, x - 3350, y - 250, 2700, 1500, { door: 's', floors: 0, name: '바다 수산시장', back: '#1F5C8C', wall: '#DCE8EE', ground: 500, doorWidth: 460, inside: '#C9D6DC' });
    for (const u of [520, 1020]) for (const v of [-950, -330, 330, 950]) {
      counter(p, m, u, v, true, 400);
      for (const [i, o] of [-120, 0, 120].entries()) { const [a, b] = m.to(u, v + o); goods(p, ['fish', 'sushi', 'fish', 'ramen', 'fish', 'water'][(i + (v > 0 ? 3 : 0) + (u > 600 ? 1 : 0)) % 6], a, b, 112); }
    }
    const t = building(p, x - 500, y - 350, 2000, 1200, { door: 's', floors: 2, name: '여객선 터미널', back: '#2F6FB4', wall: '#EAF1F6', tower: ['office', '#DCECF4'], ground: 460, doorWidth: 380 });
    for (const v of [-600, 600]) counter(p, t, 820, v, true, 460);
    for (const v of [-560, -200, 200, 560]) { const [a, b] = t.to(380, v); sofa(p, a, b, 0, t.in, '#2F5C8C', 260); }
    { const [a, b] = t.to(1150, 0); p.sign(a, b, 320, 900, 150, PI / 2, { text: '바다호  10:00 · 13:00 · 16:00', back: '#10161E', glow: true }); }
    const s = building(p, x + 1550, y - 300, 1300, 1300, { door: 's', floors: 0, name: '1번 창고', back: '#8A4A2E', wall: '#B5705A', ground: 520, doorWidth: 480, glass: false, inside: '#9A9C98' });
    for (const [u, v, h] of [[950, -420, 250], [950, 120, 380], [560, -470, 140], [980, 480, 140]]) { const [a, b] = s.to(u, v); p.box(a, b, 260, 220, 0, h, { paint: 'wood' }); }
    // 컨테이너 마당
    for (let i = 0; i < 9; i++) for (let k = 0; k < 1 + ((i * 5) % 3); k++) p.box(x + 2900 + (i % 3) * 700, y - 800 + Math.floor(i / 3) * 620, 600, 244, k * 252, k * 252 + 250, { color: ['#C8453A', '#2F6FB4', '#3E8A5A', '#E0A02E', '#8A93A0', '#B0562E'][(i * 2 + k) % 6] });
    for (const [i, a] of [-1900, 700, 2700, 3500].entries()) p.parked.push({ kind: i % 3 ? 'truck' : 'bus', color: ['#3E8A5A', '#C8453A', '#3A5C8C', '#E0A02E'][i], x: x + a, y: y + 900, turn: 0 });
    // 부두: 바닥은 바다 위로 이어지고 가장자리에 난간이 있다
    p.boxes.push({ x, y: quay + 200, w: l.w, h: 400, base: -80, top: 1, paint: 'concrete', tint: '#C9C6BE' });
    const piers = [[x - 2400, 460], [x + 400, 460]], far = quay + 2400;
    for (const [px, w] of piers) p.boxes.push({ x: px, y: (edge + far) / 2, w, h: far - edge, base: -40, top: 1, paint: 'planks' });
    let from = x - l.w / 2;
    for (const [px, w] of [...piers, [x + l.w / 2 + 5, 10]]) { const to = px - w / 2; rail(p, (from + to) / 2, edge - 6, to - from, 12, 0, metal); from = px + w / 2; }
    for (const e of [-1, 1]) rail(p, x + e * (l.w / 2 - 6), quay + 200, 12, 400, 0, metal);
    for (const [px, w] of piers) { rail(p, px, far - 6, w, 12, 0, metal); rail(p, px + w / 2 - 6, (edge + far) / 2, 12, far - edge, 0, metal); }
    rail(p, piers[1][0] - 224, (edge + far) / 2, 12, far - edge, 0, metal);
    // 1번 부두 동쪽: 화산 섬으로 가는 전용 보트 네 대
    p.boatDock = { x: piers[0][0], y: (edge + far) / 2, w: 460, h: far - edge };
    for (let i = 0; i < 4; i++) { const b = edge + 330 + i * 460; p.spot('dock', piers[0][0] + 150, b, 0, '보트 부르기', { r: 170, moor: i, side: 'harbor' }); p.prop('bollard', piers[0][0] + 190, b - 130, 2, 0); }
    p.sign(piers[0][0], edge - 60, 330, 620, 110, -PI / 2, { text: '화산 섬 가는 보트', back: '#C8453A', glow: true }); for (const e of [-1, 1]) p.box(piers[0][0] + e * 290, edge - 54, 20, 20, 0, 385, { color: '#3A4048' });
    // 보트가 지나가지 못하는 배와 부두
    p.seaWalls = [{ x: piers[0][0] - 540, y: (edge + far) / 2 + 60, w: 660, h: far - edge + 700 }, { x: piers[1][0], y: (edge + far) / 2, w: 1420, h: far - edge }, { x: x + 3100, y: edge + 640, w: 2700, h: 540 }];
    // 여객선 바다호: 1번 부두에서 다리를 건너 갑판에 오른다
    const sx = piers[0][0] - 230 - 310, sy = (edge + far) / 2 + 30, len = 1700, D = 150, white = { color: '#F6F8FA' };
    const px = piers[0][0], top = sy - len / 2, bottom = sy + len / 2;
    for (const [a, b] of [[edge, top], [bottom, far]]) if (b > a) rail(p, px - 224, (a + b) / 2, 12, b - a, 0, metal);
    p.box(sx, sy, 620, len, -70, D, { color: '#F2F5F8' });
    p.solid(sx, sy, 620, len, 0, D);
    p.boxes.push({ x: sx, y: sy, w: 626, h: len + 6, base: -70, top: 40, color: '#2F5C9C' }, { x: sx, y: sy, w: 600, h: len - 20, base: D, top: D + 2, floor: true, paint: 'planks' });
    p.prop('bow', sx, bottom, -70, PI / 2, { wide: 620, tall: D + 70 });
    p.stairs(px - 90, sy - 420, 280, 180, 0, D, 'x', -1, { paint: 'planks' });
    rail(p, sx - 304, sy, 12, len, D, white); rail(p, sx, top + 6, 620, 12, D, white); rail(p, sx, bottom - 6, 620, 12, D, white);
    for (const [a, b] of [[top, sy - 520], [sy - 320, bottom]]) rail(p, sx + 304, (a + b) / 2, 12, b - a, D, white);
    p.box(sx, sy + 200, 360, 760, D, D + 250, { color: '#FFFFFF', wall: true }); p.boxes.push({ x: sx, y: sy + 200, w: 366, h: 700, base: D + 110, top: D + 180, color: '#2A3A50' });
    p.box(sx, sy + 60, 260, 300, D + 250, D + 420, { color: '#FFFFFF' }); p.prop('funnel', sx, sy + 380, D + 250, 0);
    p.sign(sx + 184, sy + 200, D + 215, 420, 60, 0, { text: '바다호', back: '#2F5C9C' });
    for (const e of [-1, 1]) bench(p, sx + e * 200, sy - 640, D, -PI / 2, '앉아서 바다 보기');
    bench(p, sx, sy + 700, D, PI / 2, '앉아서 바다 보기'); vending(p, sx, sy - 230, D, -PI / 2, 'juice');
    // 2번 부두 끝의 등대, 고깃배, 크레인과 화물선
    p.prop('lighthouse', piers[1][0], far - 260, 0, 0, {}, [240, 240, 900]);
    for (const [a, b, turn] of [[-520, 700, PI / 2], [-520, 1500, PI / 2], [520, 600, -PI / 2], [520, 1300, -PI / 2]]) p.prop('boat', piers[1][0] + a, edge + b, -60, turn, { color: ['#C8453A', '#2F8F6A', '#2F6FB4', '#E0A02E'][Math.abs(b / 100) % 4 | 0] });
    p.prop('cargoship', x + 3100, edge + 640, -70, 0);
    for (const a of [2300, 3900]) p.prop('crane', x + a, quay + 190, 0, PI / 2, {}, [320, 320, 700]);
    for (const a of [-3600, -900, 1400]) bench(p, x + a, edge - 90, 0, PI / 2, '앉아서 바다 보기');
    for (let i = 0; i < 9; i++) p.prop('bollard', x - 4400 + i * 1100, edge - 40, 0, 0, {}, [40, 40, 50]);
    p.sign(x - 1000, quay + 40, 420, 900, 130, -PI / 2, { text: '바다 항구', back: '#1F5C8C', glow: true }); for (const e of [-1, 1]) p.box(x - 1000 + e * 440, quay + 46, 24, 24, 0, 490, { color: '#3A4048' });
    p.landmarks.harbor = { x: x - 1000, y: quay + 230, name: '바다 항구' };
  },

  arboretum(p, l) {
    // 수목원: 유리 온실, 나무 종류마다 숲길, 연못과 나무다리, 꽃밭, 산울타리
    const { x, y } = l, path = { floor: true, base: 2, top: 4, paint: 'paving', tint: '#E0CDA4' };
    ground(p, l, { paint: 'grass' });
    p.boxes.push({ x, y: y + 60, w: 5700, h: 220, ...path }); for (const a of [-2000, 0, 2000]) p.boxes.push({ x: x + a, y: y + (a ? 0 : 650), w: 220, h: a ? 2350 : 1200, ...path, top: 5 });
    // 온실
    const gy = y - 680, w = 2000, h = 960, H = 470;
    p.walls(x, gy, w, h, 0, H, { color: '#E8F0EC' }, { doors: [{ side: 's', at: 0, width: 320, tall: 300 }], glass: ['n', 's', 'e', 'w'] });
    p.boxes.push({ x, y: gy, w: w - 20, h: h - 20, base: 2, top: 5, floor: true, paint: 'paving', tint: '#D8E0CC' });
    p.box(x, gy, w, h, H, H + 12, { glass: true }); for (let i = -4; i <= 4; i++) p.boxes.push({ x: x + i * 245, y: gy, w: 14, h, base: H - 14, top: H, color: '#F4F8F6' });
    p.prop('fountain', x, gy, 0, 0, {}, [260, 260, 70]);
    for (const [i, a] of [-820, -560, 560, 820].entries()) for (const b of [-300, 0, 300]) p.prop('flora', x + a, gy + b, 0, i + b, { species: (i + b / 300) % 2 ? 'palm' : 'banana', k: 0.62 }, [40, 40, 200]);
    for (const a of [-320, 320]) for (const b of [-330, 0, 330]) { p.prop('flowerpot', x + a, gy + b, 0, 0, { seed: a + b }, [70, 70, 70]); if (!b) goods(p, 'flowers', x + a, gy + b + 75, 40); }
    goods(p, 'banana', x - 690, gy + 150, 40); goods(p, 'banana', x + 690, gy - 150, 40); bench(p, x - 420, gy + 165, 0, 0); bench(p, x + 420, gy + 165, 0, PI);
    p.clerks.push({ x: x + 200, y: gy + 380, turn: PI / 2, at: '수목원 온실' });
    // 나무 종류마다 한 구역
    const grove = (species, name, cx, cy, gw, gh, step, k, back) => {
      let i = 0;
      for (let a = -gw / 2; a <= gw / 2; a += step) for (let b = -gh / 2; b <= gh / 2; b += step) { i++; const ox = Math.sin(i * 12.9) * step * 0.2, oy = Math.cos(i * 7.7) * step * 0.2; p.prop('flora', x + cx + a + ox, y + cy + b + oy, 0, i, { species, k: k * (0.88 + (i % 5) * 0.06) }, [46, 46, 260]); }
      p.sign(x + cx, y + cy + gh / 2 + 130, 190, 300, 70, PI / 2, { text: name, back, stand: true });
    };
    grove('cherry', '벚나무', -2560, -640, 720, 760, 340, 1.1, '#C9507E'); grove('maple', '단풍나무', -1480, -640, 560, 760, 340, 1.1, '#B5402A');
    grove('pine', '소나무', 1500, -640, 560, 760, 330, 1.2, '#2F5C3A'); grove('birch', '자작나무', 2560, -640, 720, 760, 330, 1.15, '#5A6B4A');
    grove('ginkgo', '은행나무', -2560, 650, 720, 560, 340, 1.1, '#B88A10'); grove('bamboo', '대나무 숲', 2560, 650, 760, 560, 190, 1, '#2F7A4A');
    // 연못과 나무다리
    const wx = x + 1000, wy = y + 700;
    p.boxes.push({ x: wx, y: wy, w: 1180, h: 820, base: 2, top: 6, floor: true, paint: 'water', round: true });
    for (const e of [-1, 1]) p.solid(wx + e * 300, wy, 400, 620, 0, 60);
    p.boxes.push({ x: wx, y: wy, w: 200, h: 900, base: 4, top: 14, paint: 'planks' }); for (const e of [-1, 1]) rail(p, wx + e * 98, wy, 10, 860, 0, { color: '#8A5A36' });
    // 꽃밭 두 줄과 산울타리
    for (let i = 0; i < 5; i++) for (const b of [430, 700, 970]) p.prop('flowerbed', x - 1560 + i * 270, y + b, 0, 0, { seed: i * 3 + b, tone: Math.round(b / 270) + i }, [230, 120, 30]);
    for (const b of [240, 1160]) p.box(x - 1020, y + b, 1500, 60, 0, 110, { paint: 'hedge' });
    for (const [a, b, turn] of [[-300, 330, 0], [300, 330, PI], [-300, 900, 0], [300, 900, PI], [-1700, 200, -PI / 2], [1700, 200, -PI / 2]]) bench(p, x + a, y + b, 0, turn);
    // 정문
    for (const e of [-1, 1]) { p.box(x + e * 260, y + 1250, 90, 90, 0, 420, { paint: 'stone', tint: '#D8D2C0' }); p.box(x + e * 1690, y + 1262, 2760, 30, 0, 110, { paint: 'hedge' }); }
    p.sign(x, y + 1300, 380, 620, 120, PI / 2, { text: '푸른숲 수목원', back: '#2F6A3E', glow: true });
    p.landmarks.arboretum = { x, y: y + 1150, name: '푸른숲 수목원' };
  },

  grandcafe(p, l) {
    // 대형 카페: 유리로 둘러싼 2층 건물, 긴 주문대와 빵 진열대, 피아노와 책장, 발코니와 마당 자리
    const { x } = l, y = l.y - 330, w = 2200, h = 1400, F = 430, wood = { paint: 'planks' }, wall = { color: '#F2EAE0' }, north = y - h / 2;
    ground(p, l, { paint: 'paving', tint: '#EADCC8' });
    p.walls(x, y, w, h, 0, F, wall, { doors: [{ side: 's', at: 0, width: 360, tall: 300 }], glass: ['s', 'e', 'w'] });
    p.boxes.push({ x, y, w: w - 20, h: h - 20, base: 2, top: 5, floor: true, ...wood });
    p.stairs(x - 560, north + 130, 760, 200, 0, F, 'x', 1, wood);
    p.slab(x - w / 2, north, x + w / 2, y + h / 2, F, wood, [[x - 940, north + 20, x - 182, north + 232]]);
    p.box(x - 560, north + 238, 760, 8, F, F + 90, { glass: true }); p.box(x - 944, north + 126, 8, 212, F, F + 90, { glass: true });
    p.walls(x, y, w, h, F, F + 400, wall, { doors: [{ side: 's', at: -500, width: 300 }, { side: 's', at: 500, width: 300 }], glass: ['s', 'e', 'w'] });
    p.slab(x - w / 2 - 60, north - 60, x + w / 2 + 60, y + h / 2 + 60, F + 430, { color: '#5E3E2A' });
    p.sign(x, y + h / 2 + 76, F + 500, 1500, 190, PI / 2, { text: '구름정원 대형 카페', back: '#4A2E1E', glow: true });
    p.boxes.push({ x, y: y + h / 2 + 66, w: 1540, h: 12, base: F + 390, top: F + 610, color: '#3A2418' });
    // 1층: 주문대·빵 진열대·자리
    const m = { depth: h, width: w, in: -PI / 2, out: PI / 2, name: '구름정원 대형 카페', to: (u, v) => [x + v, y + h / 2 - u] };
    counter(p, m, 1080, 420, true, 900); for (const [i, v] of [60, 220, 380, 540, 700].entries()) { const [a, b] = m.to(1080, v); goods(p, ['coffee', 'bubbletea', 'juice', 'cake', 'coffee'][i], a, b, 112); }
    for (const v of [500, 860]) shelf(p, m, 760, v, true, ['bread', 'donut', 'cake', 'icecream'], v > 600 ? 1 : 0);
    wallProp(p, m, 'oven', 0.965, [0.1, 0.2, 0.3], [130, 90, 170]);
    for (const [u, v] of [[260, -800], [260, -420], [260, 480], [260, 860], [620, -800], [620, -420], [960, -800], [960, -420]]) { const [a, b] = m.to(u, v); tea(p, a, b, 0); }
    { const [a, b] = m.to(620, 60); p.prop('piano', a, b, 0, PI / 2, { detail: true }, [150, 160, 110]); }
    for (const v of [-1040, 1040]) { const [a, b] = m.to(120, v); p.prop('plant', a, b, 0, 0, { detail: true, big: true }, [70, 70, 140]); }
    // 2층: 소파와 책장
    for (const [a, b] of [[-760, 40], [-300, 40], [300, 300], [760, 300]]) { p.prop('table', x + a, y + b, F, 0, { detail: true, low: true }, [90, 90, 40]); sofa(p, x + a - 150, y + b, F, 0, '#8A5A4A'); sofa(p, x + a + 150, y + b, F, PI, '#4A6C5C'); }
    for (const a of [100, 460, 820]) p.prop('bookcase', x + a, north + 50, F, PI / 2, { detail: true, seed: a }, [60, 330, 220]);
    for (const a of [200, 560, 900]) tea(p, x + a, y - 320, F);
    goods(p, 'book', x + 280, north + 130, F + 60);
    // 발코니
    p.floorPiece(x - 1000, y + h / 2, x + 1000, y + h / 2 + 300, F, wood); p.box(x, y + h / 2 + 294, 2000, 10, F, F + 90, { glass: true }); for (const e of [-1, 1]) { p.box(x + e * 996, y + h / 2 + 150, 10, 300, F, F + 90, { glass: true }); p.box(x + e * 960, y + h / 2 + 260, 40, 40, 0, F - 30, { color: '#5E3E2A' }); }
    for (const a of [-800, -160, 160, 800]) tea(p, x + a, y + h / 2 + 170, F);
    // 마당
    for (const a of [-900, -450, 450, 900]) { tea(p, x + a, l.y + 900, 0, true); p.prop('parasol', x + a, l.y + 900, 0, 0); }
    p.prop('fountain', x, l.y + 960, 0, 0, {}, [260, 260, 70]); p.prop('coffeecup', x + 640, l.y + 1150, 0, 0, {}, [180, 180, 200]);
    p.landmarks.grandcafe = { x, y: y + h / 2 + 330, name: '대형 카페' };
  },

  school(p, l) {
    // 학교: 2층 교실 여덟 칸과 복도, 운동장·축구 골대·농구 골대·놀이기구
    const { x } = l, y = l.y - 800, w = 2300, h = 760, F = 400, wall = { paint: 'brick', tint: '#F2D8C0' }, inner = { color: '#F4F0E4', wall: true }, north = y - h / 2, hall = north + 500;
    ground(p, l, { paint: 'tarmac', tint: '#D8C8A8' });
    for (const f of [0, 1]) {
      const z = f * F;
      p.walls(x, y, w, h, z, z + F, wall, { doors: f ? [] : [{ side: 's', at: 0, width: 340, tall: 280 }], glass: ['n'] });
      for (let i = 0; i < 4; i++) {
        const x0 = x - w / 2 + i * 500, name = `${f * 2 + 1 + Math.floor(i / 2)}학년 ${(i % 2) + 1}반`;
        p.box(x0 + 500, north + 250, 12, 500, z, z + F - 30, inner);
        p.box(x0 + 40, hall, 80, 12, z, z + F - 30, inner); p.box(x0 + 375, hall, 250, 12, z, z + F - 30, inner); p.box(x0 + 165, hall, 170, 12, z + 260, z + F - 30, inner);
        p.sign(x0 + 375, hall + 10, z + 250, 200, 50, PI / 2, { text: name, back: '#2F5C8C' });
        p.sign(x0 + 20, north + 240, z + 180, 330, 130, 0, { text: ['오늘의 할 일', '1 + 1 = 2', '사이좋게 지내요', '내일은 소풍!'][(i + f) % 4], back: '#1F4A3A' });
        for (const a of [190, 300, 410]) for (const b of [110, 240, 370]) { p.prop('desk', x0 + a, north + b, z, PI, { detail: true }, [50, 66, 66]); if (a !== 300) chair(p, x0 + a + 46, north + b, z, PI); }
        if (i % 2 === 0) p.clerks.push({ x: x0 + 80, y: north + 330, z, turn: 0, at: name });
      }
    }
    for (const f of [0, 1]) for (let i = -4; i <= 4; i++) if (f ? Math.abs(i) > 2 : i) p.boxes.push({ x: x + i * 245, y: y + h / 2 + 12, w: 170, h: 4, base: f * F + 130, top: f * F + 300, color: '#5F87A8' }, { x: x + i * 245, y: y + h / 2 + 15, w: 190, h: 8, base: f * F + 118, top: f * F + 130, color: '#F4F0E4' });
    // 동쪽 끝 계단실
    p.boxes.push({ x, y, w: w - 20, h: h - 20, base: 2, top: 5, floor: true, paint: 'planks', tint: '#E8D0A8' });
    p.stairs(x + 1055, north + 320, 180, 560, 0, F, 'y', 1, { color: '#8A93A0' });
    p.slab(x - w / 2, north, x + w / 2, y + h / 2, F, { paint: 'planks', tint: '#E8D0A8' }, [[x + 962, north + 40, x + 1146, north + 598]]);
    p.box(x + 958, north + 320, 8, 560, F, F + 90, { color: '#8A93A0' }); p.box(x + 1054, north + 38, 184, 8, F, F + 90, { color: '#8A93A0' });
    p.slab(x - w / 2 - 30, north - 30, x + w / 2 + 30, y + h / 2 + 30, F * 2 + 30, { color: '#B5382E' });
    p.box(x, y + 100, 420, 420, F * 2 + 30, F * 2 + 330, { ...wall, roof: true, far: true }); p.sign(x, y + 316, F * 2 + 190, 180, 180, PI / 2, { text: '12:00', back: '#2B2E34', glow: true });
    p.sign(x, y + h / 2 + 24, F + 200, 900, 150, PI / 2, { text: '푸른 초등학교', back: '#2F6A3E', glow: true });
    for (const a of [-700, 700]) vending(p, x + a, y + h / 2 - 60, 0, -PI / 2, a > 0 ? 'milk' : 'water');
    // 운동장
    const gy = l.y + 420;
    p.boxes.push({ x, y: gy, w: 2200, h: 1300, base: 2, top: 4, floor: true, paint: 'mud', tint: '#F0A070', round: true }, { x, y: gy, w: 1760, h: 900, base: 2, top: 6, floor: true, paint: 'grass', round: true });
    for (const e of [-1, 1]) { p.prop('goal', x + e * 690, gy, 0, e > 0 ? PI : 0, {}, [90, 300, 160]); p.prop('hoop', x + e * 1180, l.y + 1080, 0, e > 0 ? PI : 0, {}, [40, 40, 300]); }
    goods(p, 'ball', x, gy, 8); goods(p, 'ball', x - 1050, l.y + 1080, 8); goods(p, 'ball', x + 1050, l.y + 1080, 8);
    p.prop('swing', x + 1080, l.y - 180, 0, PI / 2); p.prop('slide', x - 1080, l.y - 200, 0, 0.4, {}, [150, 90, 100]); p.prop('flagpole', x + 300, l.y - 300, 0, 0, {}, [40, 40, 600]);
    // 담장과 교문
    for (const e of [-1, 1]) { p.box(x + e * 760, l.y + 1262, 1020, 24, 0, 110, { paint: 'brick', tint: '#E8B8A0' }); p.box(x + e * 210, l.y + 1262, 70, 70, 0, 260, { paint: 'stone' }); }
    p.landmarks.school = { x, y: l.y + 1180, name: '푸른 초등학교' };
  },

  skytower(p, l) {
    // 대형 빌딩: 엘리베이터로 로비 → 하늘 사무실 → 옥상 전망대를 오간다
    const { x } = l, y = l.y - 150, w = 1700, h = 1400, G = 560, A = 2600, B = 3000, T = 5400, glass = { paint: 'office', tint: '#CFE6F6', far: true }, trim = { color: '#2B3A5C' };
    ground(p, l, { paint: 'marble', tint: '#D8DCE4' });
    p.walls(x, y, w, h, 0, G, { color: '#E4EAF0' }, { doors: [{ side: 's', at: 0, width: 420, tall: 340 }, { side: 'n', at: 0, width: 320, tall: 320 }], glass: ['s', 'n', 'e', 'w'] });
    p.boxes.push({ x, y, w: w - 20, h: h - 20, base: 2, top: 5, floor: true, paint: 'marble' });
    p.box(x, y, w, h, G, A, glass);
    p.walls(x, y, w, h, A, B, { color: '#E4EAF0' }, { glass: ['s', 'n', 'e', 'w'] }); p.boxes.push({ x, y, w: w - 20, h: h - 20, base: A, top: A + 3, floor: true, paint: 'planks' });
    p.box(x, y, w, h, B, T, glass); p.boxes.push({ x, y, w: w - 6, h: h - 6, base: T, top: T + 3, floor: true, paint: 'paving' });
    for (const z of [G, A, B, T]) p.boxes.push({ x, y, w: w + 24, h: h + 24, base: z - 26, top: z - 1, ...trim });
    for (const [a, b, turn] of [[0, h / 2 + 16, PI / 2], [0, -h / 2 - 16, -PI / 2], [w / 2 + 16, 0, 0], [-w / 2 - 16, 0, PI]]) p.sign(x + a, y + b, T - 330, 1200, 320, turn, { text: '하늘 빌딩', back: '#22428C', glow: true });
    p.sign(x, y + h / 2 + 24, G - 90, 900, 120, PI / 2, { text: '하늘 빌딩 · 전망대', back: '#22428C', glow: true });
    // 가운데 엘리베이터 기둥: 문 앞에 서면 위층이나 아래층으로 간다
    const stops = [[0, '로비'], [A, '하늘 사무실'], [T, '옥상 전망대']];
    for (const [i, [z]] of stops.entries()) {
      p.box(x, y, 420, 260, z, z + (i === 2 ? 320 : 390), { color: '#C9CED6', wall: true });
      for (const [e, j] of [[-1, i - 1], [1, i + 1]]) {
        if (!stops[j]) continue;
        const ax = x + e * 105;
        p.prop('elevator', ax, y + 140, z, PI / 2); p.sign(ax, y + 152, z + 340, 190, 44, PI / 2, { text: stops[j][1], back: '#10161E', glow: true });
        p.spot('lift', ax, y + 200, z, `엘리베이터 타기: ${stops[j][1]}`, { r: 170, to: { x: x - e * 105, y: y + 240, z: stops[j][0] }, text: `${stops[j][1]}에 도착했어요` });
      }
    }
    // 로비
    const m = { depth: h, width: w, in: -PI / 2, out: PI / 2, name: '하늘 빌딩', to: (u, v) => [x + v, y + h / 2 - u] };
    counter(p, m, 520, 560, true, 420); for (const v of [-620, -340]) { const [a, b] = m.to(360, v); sofa(p, a, b, 0, -PI / 2, '#22428C'); } wallProp(p, m, 'plant', 0.08, [-0.44, -0.2, 0.2, 0.44], [50, 50, 120]);
    shelfAt(p, m, 1120, -560, ['sandwich', 'water', 'coffee', 'donut'], 0, 0); shelfAt(p, m, 1120, 560, ['juice', 'bread', 'cola', 'apple'], 1, 0);
    // 하늘 사무실: 책상과 의자
    for (const a of [-650, -430, 430, 650]) for (const b of [-450, -150, 150, 450]) { p.prop('desk', x + a, y + b, A, 0, { detail: true, office: true }, [66, 100, 72]); chair(p, x + a - 70, y + b, A, 0, { big: true }); }
    sofa(p, x, y + 560, A, PI / 2, '#8A2E3E', 300); vending(p, x, y - 600, A, PI / 2, 'cola'); p.clerks.push({ x: x + 150, y: y - 420, z: A, turn: PI / 2, at: '하늘 사무실' });
    // 옥상 전망대
    for (const e of [-1, 1]) { p.box(x, y + e * (h / 2 - 6), w, 12, T, T + 110, { glass: true }); p.box(x + e * (w / 2 - 6), y, 12, h, T, T + 110, { glass: true }); }
    for (const [a, b, turn] of [[-400, 620, PI / 2], [400, 620, PI / 2], [-770, 0, PI], [770, 0, 0], [0, -620, -PI / 2]]) p.prop('telescope', x + a, y + b, T, turn, {}, [40, 40, 130]);
    for (const [a, b, turn] of [[-650, 420, PI / 2], [650, 420, PI / 2], [-500, -420, -PI / 2], [500, -420, -PI / 2]]) bench(p, x + a, y + b, T, turn, '앉아서 도시 보기');
    vending(p, x - 420, y, T, PI, 'water'); vending(p, x + 420, y, T, 0, 'cola'); p.prop('antenna', x, y, T + 320, 0);
    // 앞마당
    for (const e of [-1, 1]) { bench(p, x + e * 700, l.y + 900, 0, -PI / 2); p.prop('fountain', x + e * 380, l.y + 980, 0, 0, {}, [260, 260, 70]); }
    const ad = ADS[0]; p.sign(x + 1100, l.y + 1050, 420, 420, 540, PI / 2, { poster: ad[0], title: ad[1], sub: ad[2], glow: true, stand: true });
    p.landmarks.skytower = { x, y: y + h / 2 + 200, name: '하늘 빌딩' };
  },
};

import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, ARENA_IDS } from '../src/game/arenas.js';
import { MAPS, RAIL_Y } from '../src/game/config.js';
import { createMatch, createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { cityPlan } from '../src/game/city.js';
import { navDir } from '../src/game/nav.js';
import { groundAt } from '../src/game/terrain.js';
import { createAI, updateAI } from '../src/game/ai.js';

const load = (map) => { const m = createMatch(undefined, 7, { wide: true, map }); m.phase = 'playing'; m.jetTimer = Infinity; return m; };
const box = (o) => [o.x - o.w / 2, o.x + o.w / 2, o.y - o.h / 2, o.y + o.h / 2];
const cross = (a, b, m = 0) => a[0] - m < b[1] && a[1] + m > b[0] && a[2] - m < b[3] && a[3] + m > b[2];

test('새 맵 7곳: 고르는 목록에 있고, 구조물이 시작 자리·점프 패드·엄폐물과 겹치지 않는다', () => {
  assert.equal(ARENA_IDS.length, 7);
  for (const id of ARENA_IDS) {
    assert.ok(MAPS[id]?.name && MAPS[id].info, id);
    const m = load(id), B = m.bounds;
    assert.equal(m.map, id);
    const solid = m.highs.filter((g) => !g.bridge && !g.hill && !((g.base ?? 0) > 200));
    for (const g of solid) assert.ok(!cross(box(g), [0, 1600, 40, 960]), `${id}: ${g.id}가 시작 자리에`);
    for (const p of m.pads) {
      assert.ok(!solid.some((g) => cross(box(g), [p.x - 70, p.x + 70, p.y - 70, p.y + 70])), `${id}: 패드 ${p.id}`);
      assert.ok(p.x > B.minX && p.x < B.maxX && p.y > B.minY && p.y < B.maxY, p.id);
    }
    for (const c of m.covers) for (const g of solid) {
      const a = box(c), b = box(g);
      const on = a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
      assert.ok(on || !cross(a, b), `${id}: 엄폐물 ${c.id}가 ${g.id}에 끼임`);
    }
    assert.equal(new Set([...m.highs, ...m.covers].map((o) => o.id)).size, m.highs.length + m.covers.length, `${id}: 같은 id`);
  }
});

test('맵마다 어울리는 요소: 성문 위 다리·비석·모래주머니·배와 기지를 잇는 다리·3층 발코니·하늘 공원·뛰어넘지 못하는 울타리', () => {
  const has = (id, f) => assert.ok(load(id).highs.some(f), id);
  has('rampart', (g) => g.id === 'rp-ngate' && g.bridge);
  assert.ok(load('icegrave').covers.filter((c) => c.kind === 'tomb').length >= 20);
  assert.ok(load('battlefield').covers.some((c) => c.kind === 'sandbag'));
  const ship = load('icebreaker'), deck = ship.highs.find((g) => g.id === 'ib-hull'), base = ship.highs.find((g) => g.id === 'ib-base1'), br = ship.highs.find((g) => g.id === 'ib-bridge');
  assert.equal(br.height, deck.height); assert.equal(br.height, base.height);
  assert.ok(br.x - br.w / 2 <= deck.x + deck.w / 2 && br.x + br.w / 2 >= base.x - base.w / 2, '다리가 양쪽에 닿는다');
  const mall = load('mall');
  assert.ok(Number.isFinite(mall.ceiling));
  assert.equal(new Set(mall.highs.filter((g) => g.bridge).map((g) => g.height)).size, 3, '2층·3층 바닥과 지붕');
  assert.equal(mall.highs.filter((g) => g.ramp).length, 8, '에스컬레이터');
  has('sands', (g) => g.skin === 'skypark' && g.w * g.h > 2e6);
  assert.ok(load('maze').highs.filter((g) => g.skin === 'hedge').every((g) => g.height > 450 + 18));
});

test('벽을 돌아가는 길: 두 시작 자리와 모든 점프 패드가 이어져 있다', () => {
  for (const id of ARENA_IDS) {
    const m = load(id);
    for (const goal of [{ x: 800, y: RAIL_Y.earth }, ...m.pads]) {
      let x = 800, y = RAIL_Y.isb, n = 0;
      while (Math.hypot(goal.x - x, goal.y - y) > 170 && n++ < 1200) {
        const d = navDir(m, x, y, goal);
        assert.ok(d, `${id}: ${goal.id ?? '시작 자리'}로 가는 길이 끊김`);
        x += d[0] * 50; y += d[1] * 50;
      }
      assert.ok(n < 1200, `${id}: ${goal.id ?? '시작 자리'}에 닿지 못함`);
    }
  }
});

test('쇼핑몰: 도시와 맵이 같은 건물이고, 에스컬레이터로 3층까지 걸어 오르내린다', () => {
  const m = load('mall'), city = cityPlan(), lot = city.places.find((q) => q.lot?.zone === 'mall').tpl;
  const shape = (list, x, y) => list.filter((g) => g.ramp || g.bridge).map((g) => `${Math.round(g.x - x)},${Math.round(g.y - y)},${g.w},${g.h},${g.height}`).sort();
  const one = lot.highs.find((g) => g.ramp), two = m.highs.find((g) => g.ramp);
  assert.deepEqual(shape(lot.highs, one.x, one.y), shape(m.highs, two.x, two.y));
  for (const [from, goal] of [[[800, 860, 0], { x: 800, y: -500, z: 940 }], [[2900, 1500, 940], { x: -2000, y: 1500, z: 0 }], [[800, 3500, 0], { x: 4300, y: 1500, z: 470 }]]) {
    let [x, y, z] = from, n = 0;
    while ((Math.hypot(goal.x - x, goal.y - y) > 200 || Math.abs(z - goal.z) > 40) && n++ < 900) {
      const d = navDir(m, x, y, goal, z); assert.ok(d, `길이 끊김 ${[x, y, z].map(Math.round)}`);
      x += d[0] * 25; y += d[1] * 25; const g = groundAt(m, x, y, z + 20); assert.ok(Math.abs(g - z) < 60, `벽이나 구멍 ${[x, y, z, g].map(Math.round)}`); z = g;
    }
    assert.ok(n < 900, `${goal.x},${goal.y},${goal.z}에 닿지 못함: ${[x, y, z].map(Math.round)}`);
  }
});

test('미로에서 AI가 멀리 있는 상대를 찾아온다', () => {
  const m = load('maze');
  const [P1, P2] = m.players;
  P1.x = P1.previousX = 800 - 620 * 5; P1.y = P1.previousY = 500 - 620 * 4;
  P1.maxHp = P1.hp = 1e9; P2.ai = true;
  const inputs = createInputs(m.players), ai = createAI('P2', 'hard', 3);
  let best = Infinity;
  for (let i = 0; i < 60 * 40; i++) { updateAI(ai, m, inputs); step(m, inputs); best = Math.min(best, Math.hypot(P1.x - P2.x, P1.y - P2.y)); }
  assert.ok(best < 900, `가장 가까웠던 거리 ${best}`);
});

test('위층의 벽과 계단(base), 단단한 천장(solid)', () => {
  const m = { solidCeilings: true, highs: [{ x: 0, y: 0, w: 400, h: 400, height: 300, bridge: true, solid: true }, { x: 0, y: 0, w: 100, h: 100, height: 500, base: 300 },
    { x: 150, y: 0, w: 100, h: 400, height: 600, base: 300, ramp: { axis: 'y', dir: 1 } }] };
  assert.equal(groundAt(m, 0, 0, 0), 0, '아래층에서는 밑으로 지나간다');
  assert.equal(groundAt(m, 0, 0, 500), 500);
  assert.equal(groundAt(m, 150, 0, 460), 450, '위층 계단은 그 층에서 시작');
});

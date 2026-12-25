import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub, teleport } from '../src/game/hub.js';
import { cityPlan } from '../src/game/city.js';
import { destinations } from '../src/game/teleport.js';
import { SHOPS } from '../src/game/cityblocks.js';
import { RIDES } from '../src/game/island.js';
import { createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { TICK } from '../src/game/config.js';

const all = () => destinations().flatMap((g) => g.list);

test('순간이동 목록에는 도시의 명소·가게·집과 화산 섬의 놀이기구가 모두 있다', () => {
  const ids = new Set(all().map((d) => d.id)), plan = cityPlan();
  for (const id of Object.keys(plan.landmarks)) assert.ok(ids.has(id), id);
  for (const [name] of SHOPS) assert.ok(ids.has(name), name);
  for (const r of RIDES) assert.ok(ids.has(r.id), r.name);
  assert.ok(ids.has('kart'));
  assert.equal(all().filter((d) => /아파트$/.test(d.name)).length, 4);
  assert.equal(all().filter((d) => /님네 집$/.test(d.name)).length, 6);
  // 구역 종류마다 갈 곳이 있다
  const covered = new Set([...Object.values(plan.landmarks).map((m) => m.zone), 'shops', 'houses', 'apartments']);
  for (const l of plan.lots) assert.ok(covered.has(l.zone), l.zone);
});

test('어디로 순간이동해도 벽에 끼지 않고 걸어 나올 수 있다', () => {
  const m = createHub('city', [{}, {}], { seed: 2, duels: false }), inputs = createInputs(m.players), p = m.hub.people[0];
  const run = (t) => { for (let i = 0; i < t / TICK; i++) step(m, inputs, TICK); };
  for (const d of all()) {
    teleport(m, d); run(0.1);
    const x = p.x, y = p.y, z = p.z;
    assert.ok(!m.highs.some((g) => (g.base ?? 0) < z + 100 && g.height > z + 40 && !g.ramp && Math.abs(x - g.x) < g.w / 2 + 10 && Math.abs(y - g.y) < g.h / 2 + 10), `${d.name}에서 벽에 끼었다`);
    let moved = 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { inputs.P1.moveAxis = a; inputs.P1.moveY = b; run(0.25); moved = Math.max(moved, Math.hypot(p.x - x, p.y - y)); }
    inputs.P1.moveAxis = inputs.P1.moveY = 0;
    assert.ok(moved > 80, `${d.name}에서 걷지 못한다 ${moved}`);
  }
});

test('차·보트·놀이기구를 타고 있어도 순간이동하면 내린다. 같은 가게를 또 고르면 다음 가게로 간다', () => {
  const m = createHub('city', [{}], { seed: 2, duels: false }), inputs = createInputs(m.players), p = m.players[0], go = (id) => teleport(m, all().find((d) => d.id === id));
  const run = (t) => { for (let i = 0; i < t / TICK; i++) step(m, inputs, TICK); };
  const boat = m.hub.boats[0]; boat.riders = ['P1']; p.ride = boat; p.sit = true; run(0.2);
  go('home'); run(0.2); assert.equal(p.ride, null); assert.equal(boat.riders.length, 0);
  go('viking'); run(0.2); inputs.P1.item = true; run(0.1); assert.equal(p.fun?.id, 'viking');
  go('mall'); run(0.2); assert.equal(p.fun, null); assert.equal(m.hub.fun.viking.riders.length, 0); assert.ok(!p.sit);
  const shop = SHOPS[0][0]; go(shop); const a = [p.x, p.y]; go(shop); assert.ok(Math.hypot(p.x - a[0], p.y - a[1]) > 500);
});

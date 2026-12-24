import test from 'node:test';
import assert from 'node:assert/strict';
import { createZombieMatch, zombieCount, zombieOver, zombiesLeft, ZOMBIE, ZOMBIE_MAPS } from '../src/game/zombie.js';
import { createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { TICK, MAPS } from '../src/game/config.js';

const run = (match, seconds, each = () => {}) => {
  const inputs = createInputs(match.players), out = [];
  for (let i = 0; i < seconds / TICK && match.phase !== 'result'; i++) { each(match); out.push(...step(match, inputs, TICK)); }
  return out;
};

test('좀비 수는 웨이브마다 3마리씩 늘고 인원수에 비례한다', () => {
  assert.deepEqual([1, 2, 3].map((w) => zombieCount(w, 1)), [3, 6, 9]);
  assert.deepEqual([1, 2, 3, 4].map((n) => zombieCount(1, n)), [3, 6, 9, 12]);
  assert.equal(zombieCount(5, 4), 60);
});

test('1~4명이 한 팀으로 시작하고 좀비는 체력 50이다', () => {
  for (const n of [1, 2, 3, 4]) {
    const m = createZombieMatch(Array.from({ length: n }, () => ({})), { seed: 3 });
    m.phase = 'playing';
    assert.equal(m.players.length, n);
    assert.ok(m.players.every((p) => p.team === 'earth'));
    run(m, 9);
    const z = m.players.filter((p) => p.zombie);
    assert.ok(z.length > 0 && z.every((p) => p.maxHp === 50 && p.team === 'isb'));
    assert.equal(m.zombie.total, 3 * n);
  }
});

test('좀비는 가까이에서 할퀴기만 하고 총알을 쏘지 않는다', () => {
  const m = createZombieMatch([{}], { seed: 8 });
  m.phase = 'playing';
  const me = m.players[0], events = run(m, 25, () => { me.hp = me.maxHp; });
  assert.ok(events.some((e) => e.type === 'zombie-claw'));
  assert.ok(events.some((e) => e.type === 'hit' && e.weapon === 'zombie'));
  assert.ok(!events.some((e) => e.type === 'fire'));
});

test('웨이브를 막으면 총알·체력이 차고 쓰러진 동료가 일어나며, 모두 쓰러지면 끝난다', () => {
  const m = createZombieMatch([{}, {}], { seed: 5 });
  m.phase = 'playing';
  run(m, 4);
  const [a, b] = m.players;
  a.reserve = { pistol: 0 }; a.ammo = { pistol: 0 }; a.hp = 40; b.hp = 0; b.alive = false;
  run(m, 40, () => { a.hp = Math.max(a.hp, 40); for (const z of m.players) if (z.zombie && z.alive) { z.hp = 0; z.alive = false; } if (m.zombie.cleared) m.stop = true; });
  assert.ok(m.zombie.cleared >= 1);
  assert.ok(b.alive);
  assert.equal(a.ammo.pistol ?? 12, 12);
  a.alive = b.alive = false;
  assert.ok(zombieOver(m));
  step(m, createInputs(m.players), TICK);
  assert.equal(m.phase, 'result');
  assert.ok(zombiesLeft(m) >= 0 && ZOMBIE.perWave === 3);
});

test('좀비 모드는 고속도로와 2인 대결의 모든 맵에서 할 수 있고, 어디서나 좀비가 사람을 찾아온다', () => {
  assert.deepEqual(ZOMBIE_MAPS.map((m) => m.id).sort(), ['highway', ...Object.keys(MAPS)].sort());
  for (const { id } of ZOMBIE_MAPS) {
    const m = createZombieMatch([{}], { seed: 3, map: id }), inputs = createInputs(m.players); let hurt = false;
    for (let i = 0; i < 40 / TICK && !hurt; i++) hurt = step(m, inputs, TICK).some((e) => e.type === 'hit' && e.weapon === 'zombie');
    assert.ok(hurt, id);
  }
});

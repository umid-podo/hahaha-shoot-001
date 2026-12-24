// 2026-12-22 손글씨 메모의 무기 규칙
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, createInputs, defaultLoadout, createPlayer } from '../src/game/state.js';
import { step, falloffDamage, spent, refillAmmo } from '../src/game/update.js';
import { WEAPONS, TICK, SECONDARY_IDS, PRIMARY_IDS, RULES, NOT_HITSCAN } from '../src/game/config.js';
import { createModStore } from '../src/game/mods.js';

const UP = -Math.PI / 2;
function playing(p1 = {}, p2 = {}) {
  const base = defaultLoadout();
  const match = createMatch({ P1: { ...base.P1, ...p1 }, P2: { ...base.P2, ...p2 } }, 7);
  match.phase = 'playing';
  match.jetTimer = Infinity;
  match.covers = []; match.highs = [];
  const inputs = createInputs(match.players);
  const [P1, P2] = match.players;
  P1.x = P1.previousX = 800; P1.y = P1.previousY = 900; P2.x = P2.previousX = 800; P2.y = P2.previousY = 400;
  inputs.P1.aim = UP; inputs.P2.aim = Math.PI / 2;
  return { match, inputs, P1, P2 };
}
function run(match, inputs, seconds) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / TICK); i++) events.push(...step(match, inputs));
  return events;
}
const shots = (ev, id = 'P1') => ev.filter((e) => e.type === 'fire' && e.playerId === id).length;
function hold(match, inputs, slot, id = 'P1') { inputs[id].select = slot; run(match, inputs, RULES.swapTime + 0.1); }

test('보조무기에 권총·리볼버·우지·스프레이·그래플러가 있고, 같은 총을 두 자리에 들지 않는다', () => {
  for (const id of ['pistol', 'revolver', 'uzi', 'spray', 'grappler']) assert.ok(SECONDARY_IDS.includes(id), id);
  const p = createPlayer({ id: 'P1', team: 'earth', characterId: 'earth-arrow', weapon: 'rifle' }, { weapon: 'pistol', secondaries: ['pistol', 'uzi'] });
  assert.deepEqual(p.secondaries, ['uzi']);
});

test('모든 총에 한 판 총알 수가 있고, 다 쓰면 그 판에는 못 쓰며 새 판에 다시 찬다', () => {
  for (const id of [...PRIMARY_IDS, ...SECONDARY_IDS]) {
    const w = WEAPONS[id];
    if (w.hitscan && !w.wave || NOT_HITSCAN.includes(id)) assert.ok(w.total > 0 && w.total >= w.mag, id);
  }
  const { match, inputs, P1, P2 } = playing({ weapon: 'rifle', secondaries: ['uzi'] });
  P2.hp = P2.maxHp = 1e9;
  P1.ammo.rifle = 2; P1.reserve.rifle = 3;
  inputs.P1.aiming = true;
  const ev = run(match, inputs, 5);
  assert.equal(ev.filter((e) => e.type === 'fire' && e.weapon === 'rifle').length, 5, '남은 5발만');
  assert.ok(spent(P1, WEAPONS.rifle));
  assert.equal(P1.weapon, 'uzi', '저절로 다음 무기로');
  inputs.P1.aiming = false;
  refillAmmo(P1);
  assert.ok(!spent(P1, WEAPONS.rifle));
});

test('리볼버: 줌인한 채로 누르고 있으면 남은 총알을 빠르게 연사하고, 장전은 총알을 하나씩 넣는다', () => {
  const { match, inputs } = playing({ weapon: 'revolver' });
  inputs.P1.aiming = true;
  assert.equal(shots(run(match, inputs, 1)), 1, '줌인 없이 누르고 있으면 한 발');
  const o = playing({ weapon: 'revolver' });
  o.inputs.P1.ads = true; o.inputs.P1.aiming = true;
  assert.equal(shots(run(o.match, o.inputs, 0.6)), 6, '6발을 0.6초 안에');
  o.inputs.P1.aiming = false;
  const rl = run(o.match, o.inputs, WEAPONS.revolver.reload + 0.1);
  assert.deepEqual(rl.filter((e) => e.type === 'reload-round').map((e) => e.n), [1, 2, 3, 4, 5, 6]);
});

test('카타나: 조준키를 누르면 1초 동안 총알을 튕겨 피해를 돌려주고, 4초 뒤 다시 쓴다. 스프레이는 반사와 방패를 무시한다', () => {
  const w = WEAPONS.katana.reflect;
  assert.deepEqual([w.time, w.cooldown], [1, 4]);
  const setup = (weapon) => {
    const o = playing({ secondaries: ['katana'] }, { weapon: 'rifle', secondaries: [weapon] });
    hold(o.match, o.inputs, 'secondary');
    if (weapon !== 'uzi') hold(o.match, o.inputs, 'secondary', 'P2');
    o.inputs.P1.ads = true;
    return o;
  };
  const a = setup('uzi');
  a.inputs.P2.aiming = true;
  const ev = run(a.match, a.inputs, 0.9);
  assert.ok(ev.filter((e) => e.type === 'reflect').length >= 3, '총알마다 튕김');
  assert.equal(a.P1.hp, a.P1.maxHp);
  assert.ok(a.P2.hp < a.P2.maxHp, '쏜 사람이 맞음');
  run(a.match, a.inputs, 1);
  assert.ok(a.P1.hp < a.P1.maxHp, '1초가 지나면 맞음');
  const b = setup('spray');
  b.inputs.P2.aiming = true;
  run(b.match, b.inputs, 0.8);
  assert.ok(b.P1.hp < b.P1.maxHp && b.P2.hp === b.P2.maxHp, '스프레이는 못 튕김');
  const c = playing({ secondaries: ['spray'] });
  hold(c.match, c.inputs, 'secondary');
  c.P2.shield = { hp: 500, t: 6, max: 500 };
  c.inputs.P1.aiming = true;
  run(c.match, c.inputs, 0.5);
  assert.ok(c.P2.hp < c.P2.maxHp && c.P2.shield.hp === 500, '방패 무시');
});

test('만년서리: 2점사, 맞으면 0.5초 동안 절반으로 느려지고, 조준키 얼음광선은 2초 못 움직이게 한다(쿨타임 4초)', () => {
  const { match, inputs, P2 } = playing({ weapon: 'frostburst' });
  inputs.P1.aiming = true;
  assert.equal(shots(run(match, inputs, 0.1)), 2);
  inputs.P1.aiming = false;
  assert.ok(P2.slowed > 0 && P2.slowed <= 0.5 && P2.slowFactor === 0.5);
  const x0 = P2.x;
  inputs.P2.moveAxis = 1;
  step(match, inputs);
  assert.ok(Math.abs((P2.x - x0) - P2.speed * 0.5 * TICK) < 1e-6, '절반 속도');
  P2.x = P2.previousX = 800; inputs.P2.moveAxis = 0;
  inputs.P1.ads = true;
  assert.ok(step(match, inputs).some((e) => e.type === 'frozen'));
  assert.ok(P2.freeze > 1.9);
  inputs.P1.ads = false; run(match, inputs, 2.5); inputs.P1.ads = true;
  assert.ok(!step(match, inputs).some((e) => e.weapon === 'frostbeam'), '아직 쿨타임');
  inputs.P1.ads = false; run(match, inputs, 1.6); inputs.P1.ads = true;
  assert.ok(step(match, inputs).some((e) => e.weapon === 'frostbeam'));
});

test('점사소총은 가까이에서도 피해가 줄지 않고 멀수록 세다', () => {
  const w = WEAPONS.burstrifle;
  assert.ok(falloffDamage(w, w.damage, 100) === w.damage && falloffDamage(w, w.damage, 3000) > w.damage);
  assert.ok(falloffDamage(w, w.damage, 900) < falloffDamage(w, w.damage, 1500));
});

test('그래플러: 맞은 자리로 빠르게 끌려가고 쿨타임 4초, 하늘에는 걸리지 않는다', () => {
  const { match, inputs, P1 } = playing({ secondaries: ['grappler'] });
  match.wide = true; match.bounds = { minX: -3000, maxX: 3000, minY: -3000, maxY: 3000 };
  match.highs = [{ id: 'w', x: 800, y: -400, w: 400, h: 400, height: 700, kind: 'tower' }];
  hold(match, inputs, 'secondary');
  inputs.P1.pitch = 1.3; inputs.P1.firePress = true;
  assert.ok(step(match, inputs).some((e) => e.type === 'grapple-miss'), '하늘');
  run(match, inputs, 0.4);
  inputs.P1.pitch = 0.4; inputs.P1.firePress = true;
  assert.ok(step(match, inputs).some((e) => e.type === 'grapple'));
  assert.ok(P1.cooldowns.grappler > 3.9);
  for (let i = 0; i < 90 && P1.grapple; i++) step(match, inputs);
  assert.ok(P1.y < -100 && P1.z > 300, `벽 가까이, 높이 ${P1.y} ${P1.z}`);
});

test('에너지 RPG를 샀던 저장은 150코인을 돌려받는다', () => {
  const mem = new Map([['haha2.mods.v1', JSON.stringify({ items: [], coins: 5, starter: 50, owned: ['legend-energyrpg'] })]]);
  const store = createModStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  assert.equal(store.coins, 155);
  assert.equal(createModStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }).coins, 155, '한 번만');
});

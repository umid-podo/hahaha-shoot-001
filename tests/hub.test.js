import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub, hubSave, hourOf, isNight, answerDuel, refit, DAY, HUB } from '../src/game/hub.js';
import { lobbyPlan, ARMORIES, RACK_WEAPONS, POSTERS } from '../src/game/lobby.js';
import { cityPlan } from '../src/game/city.js';
import { createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { TICK, WEAPONS } from '../src/game/config.js';

const start = (kind, opts) => { const m = createHub(kind, [{}], { seed: 4, duels: false, ...opts }); return { m, me: m.players[0], inputs: createInputs(m.players) }; };
const run = (g, seconds, each = () => {}) => { const out = []; for (let i = 0; i < Math.round(seconds / TICK); i++) { each(g); out.push(...step(g.m, g.inputs, TICK)); } return out; };
const put = (g, x, y, aim, z = 0) => { Object.assign(g.me, { x, y, z, previousX: x, previousY: y, aim, vz: 0 }); g.inputs.P1.aim = aim; };

test('로비에는 무기고 네 개, 벽에 걸린 무기 열 가지, 모드마다 그림 간판이 있다', () => {
  const p = lobbyPlan();
  assert.equal(p.spots.filter((s) => s.kind === 'armory').length, 4);
  assert.equal(ARMORIES.length, 4);
  assert.equal(RACK_WEAPONS.length, 10);
  assert.ok(RACK_WEAPONS.every((id) => WEAPONS[id]));
  assert.deepEqual(p.signs.map((s) => s.poster).sort(), POSTERS.map((q) => q.mode).sort());
  for (const kind of ['statue', 'door', 'workshop', 'menu']) assert.ok(p.spots.some((s) => s.kind === kind));
});

test('샌드백은 한 발 피해와 초당 피해를 잰다', () => {
  const g = start('lobby'), bag = g.m.hub.bags[0];
  g.m.players = [g.me, ...g.m.hub.bags]; // 앞을 가로막는 사람이 없게
  refit(g.m, 'P1', { weapon: 'rifle' }); g.me = g.m.players.find((p) => p.id === 'P1');
  put(g, bag.x - 300, bag.y, 0);
  run(g, 2, () => { g.inputs.P1.aiming = true; });
  assert.equal(bag.meter.last, WEAPONS.rifle.damage);
  assert.ok(Math.abs(bag.meter.dps - WEAPONS.rifle.damage / WEAPONS.rifle.interval) < 1, `DPS ${bag.meter.dps}`);
  assert.ok(bag.alive);
});

test('AI 플레이어의 대결 신청은 끌 수 있고, 켜면 신청이 와서 수락·거절할 수 있다', () => {
  const off = start('lobby');
  assert.ok(!run(off, 70).some((e) => e.type === 'duel-ask'));
  const g = start('lobby', { duels: true });
  assert.ok(run(g, 40, () => { if (g.m.hub.ask) g.m.hub.ask.t = 5; }).some((e) => e.type === 'duel-ask'));
  assert.equal(answerDuel(g.m, false), null);
  assert.equal(g.m.hub.ask, null);
  g.m.hub.askTimer = 0; run(g, 0.1);
  const foe = answerDuel(g.m, true);
  assert.ok(foe.name && WEAPONS[foe.weapon]);
});

test('도시의 하루는 10분이고 밤과 낮이 있다', () => {
  assert.equal(DAY, 600);
  assert.equal(hourOf(0), 6);
  assert.ok(!isNight(DAY / 4) && isNight(DAY * 0.75));
  const g = start('city', { saved: { clock: 599.9 } });
  run(g, 0.5);
  assert.ok(g.m.hub.clock < 1);
});

test('도시에는 집·쇼핑몰·소방서·경찰서·공항·호텔이 있고, 로비는 가장자리 구역에 있다', () => {
  const p = cityPlan();
  for (const id of ['home', 'mall', 'fire', 'police', 'airport', 'hotel', 'lobby']) assert.ok(p.landmarks[id], id);
  assert.equal(p.spots.filter((s) => s.kind === 'bed').length, 4);
  assert.ok(p.pool && p.carHome && p.props.some((q) => q.kind === 'tv' && q.home));
  assert.ok(p.landmarks.lobby.x < 5000 && p.landmarks.lobby.y > 15000);
  assert.ok(p.signs.some((s) => s.poster));
});

test('도시에서는 총을 쏠 수 없고, 가져간 음식은 다시 생기며 먹으면 배고픔이 찬다', () => {
  const g = start('city'), s = g.m.hub.plan.spots.find((q) => q.kind === 'item' && q.item === 'burger');
  g.me.needs.hunger = 30;
  put(g, s.x + 80, s.y, Math.PI, Math.max(0, s.z - 112));
  run(g, 0.1);
  // 놓인 자리에 따라 옆 물건이 더 가까울 수 있어 바로 그 물건을 겨눈다
  g.m.hub.plan.spots.filter((q) => q.kind === 'item' && q !== s && Math.hypot(q.x - s.x, q.y - s.y) < 400).forEach((q) => g.m.hub.taken.set(q.id, 99));
  put(g, s.x + 80, s.y, Math.PI, Math.max(0, s.z - 112));
  g.inputs.P1.item = true;
  const events = run(g, 0.05);
  assert.ok(events.some((e) => e.type === 'take' && e.item === 'burger'), JSON.stringify(g.m.hub.near.P1));
  assert.ok(g.m.hub.taken.has(s.id));
  g.inputs.P1.aiming = g.inputs.P1.firePress = true;
  const shot = run(g, 0.3);
  assert.ok(shot.some((e) => e.type === 'eat') && !shot.some((e) => e.type === 'fire'));
  assert.ok(g.me.needs.hunger > 60);
  run(g, HUB.respawn + 0.5);
  assert.ok(!g.m.hub.taken.has(s.id));
});

test('차는 도로에서 부르고, 최대 네 명이 타며, 내리면 1초 뒤 집으로 돌아간다', () => {
  const g = start('city'), car = g.m.hub.car, home = { ...g.m.hub.plan.carHome };
  put(g, 4100, 3000, Math.PI / 2); g.inputs.P1.keyAds = true; g.inputs.P1.ads = true;
  assert.ok(run(g, 0.05).some((e) => e.type === 'car-call'));
  g.inputs.P1.keyAds = g.inputs.P1.ads = false;
  g.inputs.P1.item = true; run(g, 0.05);
  assert.equal(g.me.ride, car);
  g.inputs.P1.moveY = 1; run(g, 1.5, () => { g.inputs.P1.moveY = 1; }); g.inputs.P1.moveY = 0;
  assert.ok(car.y > 3800, `y ${car.y}`);
  assert.equal(HUB.car.seats, 4);
  g.inputs.P1.item = true; run(g, 0.05);
  assert.equal(g.me.ride, null);
  assert.notEqual(car.x, home.x);
  run(g, 1.1);
  assert.deepEqual([car.x, car.y], [home.x, home.y]);
});

test('떠났다 돌아오면 자리·시각·가방이 이어진다', () => {
  const g = start('city'); g.me.bag = ['apple']; put(g, 9300, 9300, 1); g.m.hub.clock = 222;
  const back = start('city', { saved: hubSave(g.m) });
  assert.deepEqual([back.me.x, back.me.y, back.me.bag[0], back.m.hub.clock], [9300, 9300, 'apple', 222]);
});

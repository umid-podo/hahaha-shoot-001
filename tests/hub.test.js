import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub, hubSave, heldItem, hourOf, isNight, answerDuel, refit, tryGun, DAY, HUB } from '../src/game/hub.js';
import { lobbyPlan, ARMORIES, ARMORY_SLOTS, RACK_WEAPONS, RACKS, RACK_SIZE, ALL_WEAPONS, POSTERS, RANGE, TARGETS, RANGE_GUNS } from '../src/game/lobby.js';
import { cityPlan, onRoad, SHORE, COLS, ROWS } from '../src/game/city.js';
import { createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { TICK, WEAPONS, PRIMARY_IDS, SECONDARY_IDS } from '../src/game/config.js';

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

test('무기고 네 벽을 합치면 게임의 모든 무기가 걸려 있고, 보관함에도 모두 전시할 수 있다', () => {
  assert.deepEqual([...new Set(RACKS.flat())].sort(), [...new Set([...PRIMARY_IDS, ...SECONDARY_IDS])].sort());
  assert.ok(RACKS.every((r) => r.length === RACK_SIZE && new Set(r).size === RACK_SIZE));
  assert.ok(ARMORY_SLOTS * ARMORIES.length >= ALL_WEAPONS.length);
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

test('도시는 300칸(예전 30칸의 10배)이고 집·쇼핑몰·항구·수목원·대형 카페·학교·대형 빌딩이 있으며 로비는 외곽에 있다', () => {
  const p = cityPlan();
  assert.equal(COLS * ROWS, 300);
  assert.equal(p.lots.reduce((n, l) => n + l.span, 0), 300);
  for (const id of ['home', 'mall', 'fire', 'police', 'airport', 'hotel', 'hospital', 'lobby', 'harbor', 'arboretum', 'grandcafe', 'school', 'skytower']) assert.ok(p.landmarks[id], id);
  assert.equal(p.spots.filter((s) => s.kind === 'bed').length, 4);
  assert.ok(p.pool && p.carHome && p.tv && p.runway);
  assert.ok(p.landmarks.lobby.x < 5000, '서쪽 끝');
  assert.ok(p.landmarks.harbor.y > SHORE, '바닷가');
  assert.equal(new Set(p.spots.map((s) => s.id)).size, p.spots.length, '자리 번호는 겹치지 않는다');
});

test('도시에서는 점프할 수 없고, 로비에서는 할 수 있다', () => {
  for (const [kind, jumps] of [['city', false], ['lobby', true]]) {
    const g = start(kind); let top = 0;
    run(g, 1, () => { g.inputs.P1.jump = g.inputs.P1.jumpHeld = g.inputs.P1.touchJump = true; top = Math.max(top, g.me.z ?? 0); });
    assert.equal(top > 50, jumps, `${kind} ${top}`);
  }
});

test('대형 빌딩 엘리베이터로 옥상 전망대까지 올라가고, 여객선 갑판에는 걸어서 오른다', () => {
  const g = start('city'), lift = (to) => { const s = g.m.hub.plan.spots.find((q) => q.kind === 'lift' && q.label.endsWith(to)); put(g, s.x, s.y + 40, -Math.PI / 2, s.z); run(g, 0.05); g.inputs.P1.item = true; run(g, 0.3); };
  lift('하늘 사무실'); assert.equal(g.me.z, 2600);
  lift('옥상 전망대'); assert.equal(g.me.z, 5400);
  const h = g.m.hub.plan.landmarks.harbor;
  const ramp = g.m.hub.plan.highs.find((q) => q.ramp && q.height === 150 && Math.abs(q.x - h.x) < 2500);
  put(g, ramp.x + 190, ramp.y, Math.PI);
  run(g, 0.5, () => { g.inputs.P1.moveAxis = -1; });
  assert.equal(g.me.z, 150);
});

test('도시에서는 총을 쏠 수 없고, 발사 키를 한 번 누르면 물건을 들고 한 번 더 누르면 먹는다. 가져간 물건은 다시 생긴다', () => {
  const g = start('city'), s = g.m.hub.plan.spots.find((q) => q.kind === 'item' && q.item === 'burger');
  g.me.needs.hunger = 30;
  // 놓인 자리에 따라 옆 물건이 더 가까울 수 있어 바로 그 물건만 남긴다
  g.m.hub.plan.spots.filter((q) => q.kind === 'item' && q !== s && Math.hypot(q.x - s.x, q.y - s.y) < 400).forEach((q) => g.m.hub.taken.set(q.id, 99));
  put(g, s.x + 80, s.y, Math.PI, Math.max(0, s.z - 112));
  run(g, 0.1);
  const press = () => { g.inputs.P1.aiming = g.inputs.P1.firePress = true; const out = run(g, 0.1); g.inputs.P1.aiming = false; out.push(...run(g, 0.1)); return out; };
  const first = press();
  assert.ok(first.some((e) => e.type === 'take' && e.item === 'burger') && !first.some((e) => e.type === 'eat'), JSON.stringify(g.m.hub.near.P1));
  assert.equal(heldItem(g.me), 'burger');
  assert.ok(g.m.hub.taken.has(s.id) && g.me.needs.hunger < 31);
  const second = press();
  assert.ok(second.some((e) => e.type === 'eat') && ![...first, ...second].some((e) => e.type === 'fire'));
  assert.equal(heldItem(g.me), null);
  assert.ok(g.me.needs.hunger > 60 && !g.me.bag.length);
  // 상호작용 키로 가방에 넣어 둔 것도 발사 키로 들고 먹는다
  g.me.bag = ['water']; g.m.hub.taken.set(s.id, 99); run(g, 0.05);
  press(); assert.equal(heldItem(g.me), 'water');
  assert.ok(press().some((e) => e.type === 'drink'));
  g.m.hub.taken.set(s.id, HUB.respawn);
  run(g, HUB.respawn + 0.5);
  assert.ok(!g.m.hub.taken.has(s.id));
});

test('차와 주민은 사람을 따라 가까운 구역으로 옮겨 오고, 건물 안에는 점원이 선다', () => {
  const g = start('city'), hub = g.m.hub, near = (list, r) => list.filter((q) => Math.hypot(q.x - g.me.x, q.y - g.me.y) < r).length;
  for (const id of ['harbor', 'airport', 'mall']) {
    const m = hub.plan.landmarks[id]; put(g, m.x, m.y, 0); run(g, 1);
    assert.ok(near(hub.cars, HUB.carSight) > 20, `${id} 차 ${near(hub.cars, HUB.carSight)}`);
    assert.ok(near(hub.npcs.filter((q) => q.loop), HUB.walkSight) > 30, `${id} 주민`);
    assert.ok(hub.npcs.some((q) => q.post && !q.off), `${id} 점원`);
  }
});

test('차는 도로에서 부르고, 최대 네 명이 타며, 내리면 1초 뒤 집으로 돌아간다', () => {
  const g = start('city'), car = g.m.hub.car, home = { ...g.m.hub.plan.carHome };
  const road = [4100, 3000]; assert.ok(onRoad(...road)); put(g, ...road, Math.PI / 2); g.inputs.P1.keyAds = true; g.inputs.P1.ads = true;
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

test('로비 사격장: 과녁 여섯 개, 가운데를 맞히면 10점, 움직이는 과녁은 빠르기가 셋이다', () => {
  const g = start('lobby'), { targets } = g.m.hub;
  assert.deepEqual(TARGETS.filter((t) => !t.move).map((t) => t.far), [10, 20, 30]);
  const speeds = TARGETS.filter((t) => t.move).map((t) => t.move[2]);
  assert.ok(speeds.length === 3 && speeds[0] < speeds[1] && speeds[1] < speeds[2]);
  g.m.players = [g.me, ...targets];
  // 문으로 걸어 들어가 쏘는 자리에 선다. 그 앞으로는 나가지 못한다
  put(g, 1850, 0, 0); run(g, 8, () => { g.inputs.P1.moveAxis = 1; }); g.inputs.P1.moveAxis = 0;
  assert.ok(g.me.x > RANGE.line - 120 && g.me.x < RANGE.line, `${g.me.x}`);
  tryGun(g.m, 'P1', {}, 'dmr'); g.me = g.m.players.find((p) => p.id === 'P1');
  assert.equal(g.me.weapon, 'dmr');
  for (const t of targets.slice(0, 3)) {
    put(g, g.me.x, t.y, 0); g.inputs.P1.pitch = Math.atan2(RANGE.mid - 128, t.x - g.me.x);
    run(g, 0.3); g.inputs.P1.ads = true; run(g, 0.5); g.inputs.P1.firePress = true; run(g, 0.4); g.inputs.P1.ads = false;
    assert.ok(t.score.shots >= 1 && t.score.last >= 8, `${t.board.name} ${JSON.stringify(t.score)}`);
  }
  const y0 = targets[5].y; run(g, TICK); assert.ok(Math.abs(targets[5].y - y0) > 5);
  // 나가면 원래 총으로 돌아가라고 알린다
  put(g, 1900, 0, Math.PI); assert.ok(run(g, 0.1).some((e) => e.type === 'range-exit'));
});

test('사격장에서 고를 수 있는 총은 모두 쏠 수 있다', () => {
  const g = start('lobby');
  for (const id of RANGE_GUNS) {
    tryGun(g.m, 'P1', {}, id); g.me = g.m.players.find((p) => p.id === 'P1'); assert.equal(g.me.weapon, id);
    put(g, RANGE.line - 90, -640, 0); g.m.players = [g.me, ...g.m.hub.targets]; g.inputs.P1.aiming = false; run(g, 0.2);
    const events = run(g, 2.2, () => { g.inputs.P1.aiming = true; });
    g.inputs.P1.aiming = false; events.push(...run(g, 0.2)); // 샷건처럼 떼면 쏘는 것
    assert.ok(events.some((e) => e.playerId === 'P1' || e.ownerId === 'P1'), id);
  }
});

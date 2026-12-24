// 12월 24일 손글씨: 수동 장전, 와일드캣, 산탄총, 터렛, 창, 연막탄, 섬광탄 권총
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { TICK, WEAPONS, PRIMARY_IDS, SECONDARY_IDS } from '../src/game/config.js';
import { smokeBetween, spearTop, canSee } from '../src/game/gadgets.js';
import { footing } from '../src/game/update.js';

const UP = -Math.PI / 2;
function playing(weapon, secondaries = ['pistol']) {
  const match = createMatch({ P1: { weapon, secondary: secondaries[0], secondaries }, P2: { weapon: 'pistol' } }, 1);
  match.phase = 'playing'; match.jetTimer = Infinity; match.covers = []; match.highs = [];
  const inputs = createInputs(match.players);
  const [P1, P2] = match.players;
  P2.hp = P2.maxHp = 1e6;
  P1.x = P1.previousX = P2.x = P2.previousX = 640;
  inputs.P1.aim = P1.aim = UP;
  return { match, inputs, P1, P2 };
}
function run(g, seconds) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += TICK) events.push(...step(g.match, g.inputs));
  return events;
}
const press = (g) => { g.inputs.P1.aiming = true; g.inputs.P1.firePress = true; };
const release = (g) => { g.inputs.P1.aiming = false; };

test('수동 장전: 총알이 남아 있어도 장전키로 장전하고 남은 총알은 버리지 않는다', () => {
  const g = playing('rifle'), w = WEAPONS.rifle;
  g.P1.ammo = { rifle: 10 };
  g.inputs.P1.reload = true;
  const ev = run(g, w.reload + 0.1);
  assert.ok(ev.some((e) => e.type === 'reload' && e.manual) && ev.some((e) => e.type === 'reloaded'));
  assert.equal(g.P1.ammo.rifle, w.mag);
  assert.equal(g.P1.reserve.rifle, w.total - w.mag - (w.mag - 10));
  g.inputs.P1.reload = true;
  assert.ok(!run(g, 0.1).some((e) => e.type === 'reload'), '가득 차 있으면 장전하지 않음');
});

test('와일드캣: 스코프 없는 매우 빠른 주무기, 수동 장전하면 2초 동안 공격력 30% 증가(다 써서 하는 장전은 아님)', () => {
  const w = WEAPONS.wildcat;
  assert.ok(PRIMARY_IDS.includes('wildcat') && w.mag >= 60 && !w.scoped && w.interval <= WEAPONS.ak47.interval / 1.8 && w.reload > WEAPONS.rifle.reload);
  const g = playing('wildcat');
  g.P1.ammo = { wildcat: 5 };
  g.inputs.P1.reload = true;
  assert.ok(run(g, w.reload + 2 * TICK).some((e) => e.type === 'rage'));
  assert.ok(g.P1.rage > 1.9);
  const hurt = (time) => { press(g); g.inputs.P1.aim = UP; const ev = run(g, time); release(g); return ev.filter((e) => e.type === 'hit').map((e) => e.damage); };
  assert.ok(hurt(0.5).includes(Math.round(w.damage * 1.3)));
  run(g, 2);
  assert.ok(!hurt(0.5).includes(Math.round(w.damage * 1.3)), '2초가 지나면 원래대로');
  const h = playing('wildcat');
  h.P1.ammo = { wildcat: 0 };
  assert.ok(!run(h, w.reload + 0.1).some((e) => e.type === 'rage'));
});

test('산탄총: 9발 중 3발은 조준점, 조준하면 가로 한 줄, 장전은 한 발씩이고 장전 중에도 쏜다', () => {
  const g = playing('pumpshotgun'), w = WEAPONS.pumpshotgun;
  assert.equal(w.pellets, 9); assert.equal(w.mag, 4);
  const shoot = (ads) => {
    g.P1.cooldown = 0; g.P1.ammo = { pumpshotgun: 4 }; g.inputs.P1.ads = ads; press(g);
    const t = step(g.match, g.inputs).filter((e) => e.type === 'tracer');
    release(g); run(g, 1.2);
    return t.map((e) => ({ yaw: Math.atan2(e.y2 - e.y1, e.x2 - e.x1) - UP, rise: (e.z2 ?? 0) - (e.z1 ?? 0) }));
  };
  const hip = shoot(false), aimed = shoot(true);
  assert.equal(hip.length, 9);
  assert.ok(hip.filter((p) => Math.abs(p.yaw) < 1e-6).length >= 3);
  assert.equal(aimed.length, 9);
  assert.ok(aimed.every((p) => Math.abs(p.rise) < 1e-6), '조준하면 위아래로 흩어지지 않음');
  g.P1.ammo = { pumpshotgun: 0 }; g.P1.reload = null;
  const ev = run(g, w.reload * 0.55);
  assert.ok(ev.some((e) => e.type === 'reload-round') && g.P1.reload && g.P1.ammo.pumpshotgun > 0);
  g.P1.cooldown = 0; press(g);
  assert.equal(step(g.match, g.inputs).filter((e) => e.type === 'fire').length, 1, '장전 중에도 발사');
});

test('터렛: 체력 300, 세우면 적을 쏘고 부서진다', () => {
  assert.equal(WEAPONS.turret.turret.hp, 300);
  const g = playing('rifle', ['turret']);
  g.inputs.P1.select = 'secondary'; run(g, 0.5);
  press(g); const ev = run(g, 0.1); release(g);
  assert.ok(ev.some((e) => e.type === 'turret-up'));
  const t = g.match.turrets[0];
  assert.equal(t.hp, 300);
  const before = g.P2.hp;
  run(g, 3);
  assert.ok(g.P2.hp < before, '적을 쏜다');
  assert.ok(g.match.stats.P1.weapons.turretshot.damage > 0, '세운 사람의 피해로 센다');
  t.hp = 0;
  assert.ok(run(g, 0.1).some((e) => e.type === 'turret-down'));
  assert.equal(g.match.turrets.length, 0);
});

test('창: 빠르게 3번 찌르고, 던지면 박히고, 벽에 박힌 창 위에는 우리 편만 올라가며, 주울 수 있다', () => {
  const w = WEAPONS.spear, g = playing('rifle', ['spear']);
  assert.equal(w.mag, 3);
  g.inputs.P1.select = 'secondary'; run(g, 0.5);
  g.P2.y = g.P2.previousY = g.P1.y - w.thrust.range + 20;
  press(g); const ev = run(g, 0.5); release(g);
  assert.equal(ev.filter((e) => e.type === 'thrust').length, 3);
  assert.equal(ev.filter((e) => e.type === 'hit' && e.weapon === 'spear').length, 3);
  assert.equal(g.P1.ammo?.spear ?? 3, 3, '찌르기는 창을 쓰지 않는다');
  g.P2.x = g.P2.previousX = 200; run(g, 0.6);
  g.inputs.P1.ads = true; press(g); const th = run(g, 3); release(g); g.inputs.P1.ads = false;
  assert.ok(th.some((e) => e.type === 'fire' && e.weapon === 'spearthrow') && th.some((e) => e.type === 'spear-stick'));
  assert.ok(g.match.spears.length >= 1 && g.P1.ammo.spear < 3);
  const s = Object.assign(g.match.spears[0], { wall: true, x: 640, y: 300, h: 150, aim: UP });
  g.match.spears = [s];
  const on = (p) => footing(g.match, { ...p, x: 640, y: 380, z: 160 });
  assert.ok(on(g.P1) >= 150 && on(g.P2) < 150);
  assert.ok(spearTop(g.match, { ...g.P1, x: 640, y: 380, z: 0 }) === 0, '밑에서는 바닥이 아니다');
  Object.assign(g.P1, { x: 640, y: 400, previousX: 640, previousY: 400, z: 0 });
  const left = g.P1.ammo.spear;
  g.inputs.P1.reload = true;
  assert.ok(run(g, 0.05).some((e) => e.type === 'spear-pick'));
  assert.equal(g.P1.ammo.spear, left + 1);
});

test('연막탄: 연기 너머는 보이지 않고, 섬광탄 권총 범위는 5배(2100)', () => {
  assert.equal(WEAPONS.flaregun.flash.radius, 420 * 5);
  for (const id of ['smokebomb', 'throwknives', 'spear', 'turret']) assert.ok(SECONDARY_IDS.includes(id), id);
  const g = playing('rifle', ['smokebomb']);
  g.inputs.P1.select = 'secondary'; run(g, 0.5);
  press(g); run(g, 0.1); release(g);
  assert.ok(run(g, 2).some((e) => e.type === 'smoke-cloud'));
  const s = g.match.smokes[0];
  assert.ok(smokeBetween(g.match, s.x, s.y + 900, s.x, s.y - 900));
  assert.ok(!canSee(g.match, s.x, s.y + 900, 80, s.x, s.y - 900, 80));
  run(g, WEAPONS.smokebomb.smoke.life);
  assert.equal(g.match.smokes.length, 0);
});

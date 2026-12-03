// 랭크전(2:2): 탱크 쟁탈전·모함 점령전·단검 배틀, 다시 살아나기, 랭크 레벨 2배·코인 없음
import './legacy.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputs } from '../src/game/state.js';
import { step } from '../src/game/update.js';
import { createAI, updateAI } from '../src/game/ai.js';
import { createRankedMatch, RANKED_IDS, rankedGoal } from '../src/game/ranked.js';
import { addWin } from '../src/game/rank.js';
import { TICK, RANKED, WEAPONS } from '../src/game/config.js';

function ranked(kind, opts = {}) {
  const match = createRankedMatch(kind, { characterId: 'earth-arrow', weapon: 'rifle' }, { seed: 7, ...opts });
  match.phase = 'playing';
  const inputs = createInputs(match.players);
  return { match, inputs, P1: match.players[0], r: match.ranked };
}
function run(match, inputs, seconds, brains = []) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9 && match.phase === 'playing'; t += TICK) {
    for (const b of brains) updateAI(b, match, inputs);
    events.push(...step(match, inputs));
  }
  return events;
}
/** 사람 자리(P1)도 AI가 조작해 끝까지 돌린다 */
function auto(match) {
  const me = createAI('P1', 'hard', 3);
  me.goal = (m, p) => rankedGoal(m, p);
  return [...match.ranked.brains, me];
}

test('랭크전: 2:2(나 + AI 동료 vs AI 둘), 공격·수비 팀은 무작위', () => {
  const seen = new Set();
  for (let seed = 1; seed < 12; seed++) {
    const { match } = ranked('capture', { seed });
    assert.deepEqual(match.players.map((p) => [p.id, p.team, p.ai]), [['P1', 'earth', false], ['A1', 'earth', true], ['E1', 'isb', true], ['E2', 'isb', true]]);
    seen.add(match.ranked.attack);
  }
  assert.deepEqual([...seen].sort(), ['earth', 'isb']);
  assert.deepEqual(RANKED_IDS, ['tank', 'capture', 'dagger']);
});

test('랭크전 승리는 랭크 레벨 2배, 승급해도 코인은 없음', () => {
  const r = addWin({ tier: 0, level: 5, wins: 0 }, { levels: RANKED.levels, coins: false });
  assert.equal(r.rank.level, 7);
  const up = addWin({ tier: 0, level: 29, wins: 0 }, { levels: 2, coins: false });
  assert.ok(up.promoted && up.coins === 0, '승급 코인 없음');
});

test('탱크 쟁탈전: 수비팀이 둘레에 있으면 탱크가 움직이고, 없으면 멈춘다. 쓰러지면 다시 살아난다', () => {
  const { match, inputs, r } = ranked('tank');
  const tank = r.tank;
  assert.equal(tank.hp, 3000);
  for (const p of match.players) if (p.team === r.defense) { p.x = tank.x - 1000; p.previousX = p.x; }
  const x0 = tank.x;
  run(match, inputs, 1);
  assert.equal(tank.x, x0, '수비팀이 없으면 멈춤');
  const d = match.players.find((p) => p.team === r.defense);
  d.x = d.previousX = tank.x; d.y = d.previousY = tank.y + 150;
  run(match, inputs, 1);
  assert.ok(Math.abs(tank.x - x0 - RANKED.tank.speed) < 3, `천천히 앞으로 ${tank.x - x0}`);
  // 쓰러져도 RANKED.respawn초 뒤 시작 자리에서 다시
  d.hp = 0;
  const ev = run(match, inputs, RANKED.respawn + 0.2);
  assert.ok(ev.some((e) => e.type === 'down'));
  assert.ok(ev.some((e) => e.type === 'respawn' && e.playerId === d.id));
  assert.ok(d.alive && d.hp === d.maxHp);
  assert.equal(match.phase, 'playing', '전멸해도 끝나지 않음');
});

test('탱크 쟁탈전: 포탑은 가까운 공격팀에게 피해 20짜리 유도 없는 미사일을 쏜다. 탱크는 공격팀 탄에만 깎인다', () => {
  const { match, inputs, r } = ranked('tank');
  const a = match.players.find((p) => p.team === r.attack);
  for (const p of match.players) if (p !== a) { p.x = p.previousX = 4000; p.y = p.previousY = -100; }
  a.x = a.previousX = r.tank.x + 600; a.y = a.previousY = r.tank.y;
  const ev = run(match, inputs, RANKED.tank.interval + 0.6);
  assert.ok(ev.some((e) => e.type === 'tank-fire'));
  assert.ok(ev.some((e) => e.type === 'hit' && e.victimId === a.id && e.damage === 20));
});

test('탱크 쟁탈전: 숨겨진 폭탄 2개 + 수비팀에게 300씩 피해를 줘 얻은 폭탄 2개를 대포에 넣으면 탱크가 부서져 공격팀 승리', () => {
  const { match, inputs, r } = ranked('tank');
  assert.equal(r.bombs.length, 2);
  const [a1, a2] = match.players.filter((p) => p.team === r.attack);
  const defenders = match.players.filter((p) => p.team === r.defense);
  for (const d of defenders) { d.x = d.previousX = -2400; d.y = d.previousY = -150; d.hp = d.maxHp = 1e6; }
  // 숨겨진 폭탄 줍기
  for (const b of [...r.bombs]) { a1.x = a1.previousX = b.x; a1.y = a1.previousY = b.y; run(match, inputs, 2 * TICK); }
  assert.equal(a1.bombs, 2);
  // 수비팀에게 600 피해 → 폭탄 2개
  for (let i = 0; i < 2; i++) {
    match.projectiles.push({ id: 9000 + i, ownerId: a2.id, team: a2.team, weapon: 'rifle', x: defenders[0].x + 60, y: defenders[0].y, previousX: defenders[0].x + 60, previousY: defenders[0].y, vx: -3000, vy: 0, life: 1, damage: 300, connected: false });
    run(match, inputs, 2 * TICK);
  }
  assert.equal(a2.bombs, 2, '피해 300마다 폭탄');
  // 대포에 넣기
  a1.x = a1.previousX = r.cannon.x; a1.y = a1.previousY = r.cannon.y;
  run(match, inputs, 2 * TICK);
  assert.equal(r.cannon.bombs, 2);
  a2.x = a2.previousX = r.cannon.x; a2.y = a2.previousY = r.cannon.y;
  const ev = run(match, inputs, 2 * TICK);
  assert.ok(ev.some((e) => e.type === 'cannon-fire'));
  assert.equal(match.phase, 'result');
  assert.equal(match.winner, r.attack);
});

test('탱크 쟁탈전: 탱크가 공격팀 시작 자리까지 가면 수비팀 승리', () => {
  const { match, inputs, r } = ranked('tank');
  r.tank.x = r.goalX - 5;
  const d = match.players.find((p) => p.team === r.defense);
  d.x = d.previousX = r.tank.x - 100; d.y = d.previousY = r.tank.y + 150;
  run(match, inputs, 1);
  assert.equal(match.winner, r.defense);
});

test('모함 점령전: 공격팀만 있으면 게이지가 차고, 수비팀이 있으면 멈추고, 없으면 줄어든다. 점령은 되돌릴 수 없고 2개면 공격팀 승리', () => {
  const { match, inputs, r } = ranked('capture');
  assert.deepEqual(r.markers.map((m) => m.id), ['A', 'B', 'C']);
  assert.equal(r.timeLeft, 180);
  const [A, B] = r.markers;
  const atk = match.players.filter((p) => p.team === r.attack), def = match.players.filter((p) => p.team === r.defense);
  const put = (p, x, y) => { p.x = p.previousX = x; p.y = p.previousY = y; };
  for (const p of [...atk, ...def]) put(p, 800, 1800);
  put(atk[0], A.x, A.y);
  run(match, inputs, RANKED.capture.fill / 2);
  assert.ok(Math.abs(A.gauge - 0.5) < 0.02, `반쯤 ${A.gauge}`);
  put(def[0], A.x + 50, A.y);
  run(match, inputs, 1);
  assert.ok(Math.abs(A.gauge - 0.5) < 0.02, '수비팀이 있으면 멈춤');
  put(atk[0], 800, 1800); put(def[0], 800, 1800);
  run(match, inputs, 1);
  assert.ok(A.gauge < 0.5, '공격팀이 없으면 줄어듦');
  put(atk[0], A.x, A.y);
  const ev = run(match, inputs, RANKED.capture.fill);
  assert.ok(A.captured && ev.some((e) => e.type === 'marker-captured' && e.marker === 'A'));
  put(atk[0], 800, 1800);
  run(match, inputs, 3);
  assert.ok(A.captured && A.gauge === 1, '되돌릴 수 없음');
  put(atk[1], B.x, B.y);
  run(match, inputs, RANKED.capture.fill + 0.1);
  assert.equal(match.winner, r.attack);
});

test('모함 점령전: 제한시간(조절 가능)이 지나면 수비팀 승리', () => {
  const { match, inputs, r } = ranked('capture', { captureTime: 30 });
  assert.equal(r.timeLeft, 30);
  for (const p of match.players) { p.x = p.previousX = 800; p.y = p.previousY = 1800; }
  run(match, inputs, 31);
  assert.equal(match.winner, r.defense);
});

test('단검 배틀: 투척 단검·단검 돌진만(쿨타임 1초), 다시 살아나지 않고 전멸하면 패배', () => {
  const { match, inputs, P1, r } = ranked('dagger');
  assert.ok(!r.respawn);
  for (const p of match.players) {
    assert.equal(p.primary, 'rknife');
    assert.deepEqual(p.secondaries, ['rdash']);
    assert.ok(p.noItem);
  }
  assert.equal(WEAPONS.rknife.interval, 1);
  assert.equal(WEAPONS.rdash.interval, 1);
  inputs.P1.aiming = true;
  const ev = run(match, inputs, 2.05);
  assert.equal(ev.filter((e) => e.type === 'fire' && e.playerId === 'P1').length, 3, '1초마다 한 번');
  for (const p of match.players.filter((q) => q.team === 'isb')) p.hp = 0;
  run(match, inputs, 0.1);
  assert.equal(match.winner, 'earth');
  assert.ok(P1.alive);
});

for (const kind of RANKED_IDS) {
  test(`랭크전 ${kind}: AI끼리 끝까지 하면 승패가 난다`, () => {
    const { match, inputs } = ranked(kind, { captureTime: 120 });
    const brains = auto(match);
    run(match, inputs, 400, brains);
    assert.equal(match.phase, 'result', `${kind}: 끝남`);
    assert.ok(['earth', 'isb', 'draw'].includes(match.winner));
  });
}

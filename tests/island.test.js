import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub, hubSave } from '../src/game/hub.js';
import { step } from '../src/game/update.js';
import { TICK } from '../src/game/config.js';
import { ISLE } from '../src/game/city.js';
import { ISLAND, RIDES, TRACK, KART, CIRCUIT, onCircuit } from '../src/game/island.js';
import { onSea } from '../src/game/fun.js';

/** 도시에 들어가 사람 한 명을 움직이는 도우미 */
function enter(at) {
  const m = createHub('city', [{}], { seed: 5, at, duels: false }), p = m.players[0], f = { moveAxis: 0, moveY: 0, aim: 0, pitch: 0 };
  const run = (t, each) => { const events = []; for (let i = 0; i < t / TICK; i++) { each?.(i); events.push(...(step(m, { P1: f }, TICK) ?? m.events ?? [])); } return events; };
  const put = (x, y, aim = 0) => { Object.assign(p, { x, y, previousX: x, previousY: y, z: 0 }); f.aim = aim; run(0.1); };
  const press = () => { f.item = true; run(TICK * 2); };
  return { m, p, f, run, put, press, hub: m.hub };
}

test('항구에 보트 네 대가 있고, 타고 바다를 건너 섬에 내린다', () => {
  const g = enter('harbor');
  assert.equal(g.hub.boats.length, 4);
  for (const b of g.hub.boats) assert.ok(onSea(g.hub, b.x, b.y), '보트는 물 위에 있다');
  const b = g.hub.boats[1];
  g.put(b.x - 320, b.y, 0);
  assert.equal(g.hub.near.P1.kind, 'boat');
  g.press(); assert.equal(g.p.ride, b);
  // 부두 끝에서 동쪽으로 빠져나와 섬 부두로
  const goal = g.hub.docks.island.moor[3], way = [[b.x + 700, b.y + 200], [b.x + 700, b.y + 3200], [goal.x + 300, goal.y - 1200], [goal.x + 60, goal.y]];
  let sea = true, t = 0;
  while (way.length && t < 60) {
    const [x, y] = way[0], d = Math.hypot(x - b.x, y - b.y), want = Math.atan2(y - b.y, x - b.x);
    const off = Math.atan2(Math.sin(want - b.dir), Math.cos(want - b.dir)), slow = d < 900 && way.length < 2 ? 0.25 : Math.abs(off) > 0.5 ? 0.3 : 1, side = Math.max(-1, Math.min(1, off * 2)), c = Math.cos(g.f.aim), s = Math.sin(g.f.aim);
    g.f.moveAxis = slow * c - side * s; g.f.moveY = slow * s + side * c;
    g.run(TICK); t += TICK; sea &&= onSea(g.hub, b.x, b.y);
    if (d < 260) way.shift();
  }
  assert.ok(sea, '보트는 바다 밖으로 나가지 않는다');
  assert.equal(way.length, 0, `섬에 닿지 못했다: ${b.x - ISLE.x}, ${b.y - ISLE.y}`);
  g.f.moveAxis = g.f.moveY = 0;
  assert.equal(g.hub.near.P1.label, '보트에서 내리기');
  g.press(); assert.equal(g.p.ride, null);
  g.run(0.2); assert.ok(Math.abs(g.p.x - ISLE.x) < 230, '부두 위에 선다');
});

test('섬에 보트가 없으면 부두에서 부른다', () => {
  const g = enter('island'), m = g.hub.docks.island.moor[0];
  g.put(m.x + 320, m.y, Math.PI);
  assert.equal(g.hub.near.P1.kind, 'dock');
  g.press(); g.run(0.1);
  assert.equal(g.hub.near.P1.kind, 'boat');
});

test('섬에서는 바다로도 화산 울타리 안으로도 걸어 들어가지 못한다', () => {
  const g = enter('island');
  for (const [x, y, ax, ay] of [[4950, 4300, 1, 1], [2300, 2300, -1, -1]]) {
    g.put(ISLE.x + x, ISLE.y + y); g.f.moveAxis = ax * 0.7; g.f.moveY = ay * 0.7; g.run(5);
    const d = Math.hypot(g.p.x - ISLE.x, g.p.y - ISLE.y);
    assert.ok(d < ISLAND.r && d > ISLAND.keep, `${d}`);
  }
});

test('놀이기구 다섯 가지를 타면 한 바퀴 돌고 내려 준다', () => {
  const g = enter('island');
  assert.deepEqual(RIDES.map((r) => r.name).sort(), ['대관람차', '롤러코스터', '바이킹', '자이로드롭', '회전목마'].sort());
  for (const r of RIDES) {
    const s = g.hub.plan.spots.find((q) => q.ride === r.id), clear = !g.hub.plan.highs.some((h) => Math.abs(h.x - s.x) < h.w / 2 + 20 && Math.abs(h.y - s.y) < h.h / 2 + 20 && !h.base);
    assert.ok(clear, `${r.name} 타는 곳이 막혀 있다`);
    g.put(s.x, s.y, 0);
    for (let a = 0; a < 7 && g.hub.near.P1?.kind !== 'ride'; a++) { g.f.aim = a; g.run(TICK * 2); }
    assert.equal(g.hub.near.P1?.ride, r.id);
    g.press(); assert.equal(g.p.fun?.id, r.id);
    let low = Infinity, high = -Infinity, far = 0; const x0 = g.p.x, y0 = g.p.y;
    g.run(r.T + 4, () => { if (g.p.fun) { low = Math.min(low, g.p.z); high = Math.max(high, g.p.z); far = Math.max(far, Math.hypot(g.p.x - x0, g.p.y - y0)); assert.ok(g.p.z > -5); } });
    assert.equal(g.p.fun, null, `${r.name}에서 내린다`); assert.ok(g.p.z < 5);
    assert.ok(high - low > { viking: 400, drop: 2200, wheel: 2000, carousel: 30, coaster: 1500 }[r.id], `${r.name} 높이 ${high - low}`);
    if (r.id === 'coaster') assert.ok(far > 5000);
  }
});

test('롤러코스터 길은 닫혀 있고 갑자기 꺾이지 않는다', () => {
  const { points, tangent, up, N } = TRACK;
  for (let i = 0; i < N; i++) {
    const a = tangent[i], b = tangent[(i + 1) % N], u = up[i], w = up[(i + 1) % N];
    assert.ok(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.93, `${i}번 점`);
    assert.ok(u[0] * w[0] + u[1] * w[1] + u[2] * w[2] > 0.85, `${i}번 점에서 기울기가 튄다`);
    assert.ok(points[i][2] > 40 && points[i][2] < 2000);
  }
  assert.ok(up.some((u) => u[2] < -0.8), '고리에서 거꾸로 뒤집힌다');
});

test('미니카트는 경주장 밖으로 나가지 못하고 한 바퀴 시간을 잰다', () => {
  const g = enter('island'), k = g.hub.karts[0];
  g.put(k.x + 60, k.y + 130, -Math.PI / 2); g.press();
  assert.equal(g.p.ride, k);
  const inside = () => assert.ok(onCircuit(k.x - ISLE.x, k.y - ISLE.y).dist < KART.half - 40);
  // 벽을 향해 계속 달려도 길 안에 남는다
  g.f.moveAxis = 0; g.f.moveY = 0;
  g.run(12, () => { const c = Math.cos(g.f.aim), s = Math.sin(g.f.aim); g.f.moveAxis = c - 0.3 * s; g.f.moveY = s + 0.3 * c; inside(); });
  // 가운데 줄을 따라 두 바퀴
  g.run(80, () => {
    const q = onCircuit(k.x - ISLE.x, k.y - ISLE.y), t = CIRCUIT[(q.n + 7) % CIRCUIT.length], off = Math.atan2(t.y + ISLE.y - k.y, t.x + ISLE.x - k.x) - k.dir, side = Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 2.5)), c = Math.cos(g.f.aim), s = Math.sin(g.f.aim), go = k.v > 900 ? 0 : 1;
    g.f.moveAxis = go * c - side * s; g.f.moveY = go * s + side * c; inside();
  });
  assert.ok(g.hub.kartBest > 5 && g.hub.kartBest < 40, `${g.hub.kartBest}`);
  g.f.moveAxis = g.f.moveY = 0; g.press(); g.run(1.5);
  assert.equal(g.p.ride, null); assert.ok(onCircuit(g.p.x - ISLE.x, g.p.y - ISLE.y).dist > KART.half);
  assert.ok(hubSave(g.m).people[0].pos);
});

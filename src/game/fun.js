import { SHORE, ISLE } from './city.js';
import { ISLAND, DOCK, MOORINGS, RIDES, RIDE, CIRCUIT, KART, KART_GATE, onCircuit, kartSlot, onDock } from './island.js';

/**
 * 항구의 보트 네 대, 화산 섬의 놀이기구, 미니카트. 도시(hub.js)가 매 틱 부른다.
 * 보트와 카트는 자동차처럼 p.ride에 두고(kind로 구분), 놀이기구는 p.fun에 둔다.
 */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const BOAT = { top: 2300, back: -500, push: 850, drag: 0.5, turn: 1.25, seats: 4, reach: 680 };
export const KARTS = { top: 1650, back: -380, push: 1150, brake: 2400, drag: 0.7, turn: 3.1, rivals: 4 };
/** 화면 가운데 잠깐 뜨는 안내 */
export const tell = (hub, p, text, t = 2.6) => { hub.note[p.id] = { text, t }; };
const secs = (t) => `${t.toFixed(1)}초`;

/** 항구의 보트 부두(1번 부두 동쪽)와 섬의 부두: 네모와 보트를 대는 자리 */
export function docksOf(plan) {
  const h = plan.boatDock, isle = { x: ISLE.x, y: ISLE.y + (DOCK.from + DOCK.to) / 2, w: DOCK.w, h: DOCK.from - DOCK.to };
  return { harbor: { ...h, moor: [0, 1, 2, 3].map((i) => ({ x: h.x + h.w / 2 + 235, y: h.y - h.h / 2 + 330 + i * 460, dir: 0 })) }, island: { ...isle, moor: MOORINGS.map((m) => ({ x: ISLE.x + m.x, y: ISLE.y + m.y, dir: m.dir })) } };
}

export function setupFun(hub) {
  hub.docks = docksOf(hub.plan);
  hub.boats = hub.docks.harbor.moor.map((m, i) => ({ kind: 'boat', n: i, ...m, v: 0, riders: [], steer: 0, look: 0 }));
  hub.karts = Array.from({ length: KART.slots }, (_, i) => ({ kind: 'kart', n: i, ...slotOf(i), v: 0, riders: [], steer: 0, look: 0, roll: 0, leave: 0, lap: null }));
  hub.rivals = Array.from({ length: KARTS.rivals }, (_, i) => ({ kind: 'kart', at: 60 + i * 45, off: (i - 1.5) * 70, v: 0, roll: 0, x: 0, y: 0, dir: 0, pace: 0.86 + i * 0.05 }));
  for (const r of hub.rivals) placeRival(r);
  hub.funClock = 0; hub.kartBest = null;
  hub.fun = Object.fromEntries(RIDES.map((r) => [r.id, { t: 0, on: false, riders: [] }]));
}
const slotOf = (i) => { const s = kartSlot(i); return { x: ISLE.x + s.x, y: ISLE.y + s.y, dir: s.dir }; };
export const nearIsland = (p, r = 11000) => Math.hypot(p.x - ISLE.x, p.y - ISLE.y) < r;

// ── 할 수 있는 일 ──
/** 타고 있을 때 보이는 말 */
export function rideLabel(hub, p) {
  if (p.fun) return '그만 타고 내리기';
  if (p.ride.kind === 'kart') return '카트에서 내리기';
  if (p.ride.kind === 'boat') return landing(hub, p.ride) ? '보트에서 내리기' : null;
  return null;
}
/** 둘레에서 탈 수 있는 보트와 카트를 look(x, y, z, r, spot)에 알린다 */
export function funSpots(hub, p, look) {
  for (const b of hub.boats) if (b.riders.length < BOAT.seats && Math.hypot(b.x - p.x, b.y - p.y) < BOAT.reach) look(b.x, b.y, 0, 360, { kind: 'boat', boat: b, label: b.riders.length ? '보트에 함께 타기' : '보트 타기' });
  if (!nearIsland(p)) return;
  for (const k of hub.karts) if (!k.riders.length && !(k.leave > 0)) look(k.x, k.y, 0, 210, { kind: 'kart', kart: k, label: '미니카트 타기' });
}
/** 가까이에 빈 보트가 있으면 부를 필요가 없다 */
export const dockUseful = (hub, s) => { const m = hub.docks[s.side].moor[s.moor]; return !hub.boats.some((b) => Math.hypot(b.x - m.x, b.y - m.y) < 420); };

/** 상호작용. 여기 것이 아니면 false */
export function useFun(match, hub, p, s, events) {
  if (s.kind === 'boat') return boardBoat(hub, p, s.boat, events);
  if (s.kind === 'dock') {
    const b = hub.boats.filter((q) => !q.riders.length).sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
    if (!b) { tell(hub, p, '보트를 모두 다른 사람이 타고 있어요'); return true; }
    Object.assign(b, hub.docks[s.side].moor[s.moor], { v: 0 });
    tell(hub, p, '보트가 왔어요'); events.push({ type: 'boat-horn', playerId: p.id }); return true;
  }
  if (s.kind === 'kart') return boardKart(hub, p, s.kart, events);
  if (s.kind === 'ride') return boardRide(hub, p, RIDE[s.ride], events);
  if (s.kind === 'board') { tell(hub, p, hub.kartBest ? `가장 빠른 한 바퀴: ${secs(hub.kartBest)}` : '아직 기록이 없어요. 카트를 타고 한 바퀴 달려 봐요', 4); events.push({ type: 'click', playerId: p.id }); return true; }
  return false;
}
const settle = (p, x, y, aim) => { Object.assign(p, { x, y, previousX: x, previousY: y, z: 0, vz: 0, ride: null, fun: null, view: null, sit: false }); if (aim !== undefined) p.turnTo = aim; };

// ── 보트 ──
function boardBoat(hub, p, b, events) {
  if (b.riders.length >= BOAT.seats) return true;
  b.riders.push(p.id); p.ride = b; p.sit = true; p.seated = null; b.look = 0;
  if (b.riders[0] === p.id) p.turnTo = b.dir;
  tell(hub, p, b.riders[0] === p.id ? '이동 키로 운전 · 남쪽 섬으로 가 봐요' : '보트에 함께 탔어요', 3.5);
  events.push({ type: 'boat-horn', playerId: p.id });
  return true;
}
/** 내릴 수 있는 부두의 자리. 멀면 null */
function landing(hub, b) {
  for (const d of Object.values(hub.docks)) {
    const x = Math.max(d.x - d.w / 2 + 70, Math.min(d.x + d.w / 2 - 70, b.x)), y = Math.max(d.y - d.h / 2 + 70, Math.min(d.y + d.h / 2 - 70, b.y));
    if (Math.hypot(b.x - x, b.y - y) < BOAT.reach) return [x, y];
  }
  return null;
}
/** 물 위인지: 바닷가·부두·정박한 배·섬에 닿으면 false */
export function onSea(hub, x, y) {
  if (y < SHORE + 60) return false;
  for (const r of [...hub.plan.seaWalls, ...Object.values(hub.docks)]) if (Math.abs(x - r.x) < r.w / 2 + 8 && Math.abs(y - r.y) < r.h / 2 + 8) return false;
  return Math.hypot(x - ISLE.x, y - ISLE.y) > ISLAND.r + 40;
}
function boatFits(match, hub, b, x, y, dir) {
  const B = match.bounds, c = Math.cos(dir), s = Math.sin(dir);
  for (const [u, v] of [[250, 0], [140, 82], [140, -82], [-200, 82], [-200, -82], [0, 88], [0, -88]]) { const px = x + u * c - v * s, py = y + u * s + v * c; if (px < B.minX || px > B.maxX || py > B.maxY || !onSea(hub, px, py)) return false; }
  return !hub.boats.some((q) => q !== b && Math.hypot(q.x - x, q.y - y) < 300);
}
/** 이동 키를 탈것의 앞뒤·좌우로. 고개는 살짝 돌릴 수 있다 */
function steer(q, p, f, dt, ease) {
  if (!f) return [0, 0];
  const c = Math.cos(f.aim), s = Math.sin(f.aim);
  q.look = Math.max(-2.4, Math.min(2.4, q.look + wrap(f.aim - p.aim)));
  if (Math.abs(q.v) > 200) q.look *= Math.exp(-dt * ease);
  f.evade = f.jump = f.jumpHeld = false;
  return [f.moveAxis * c + f.moveY * s, -f.moveAxis * s + f.moveY * c];
}
const drive = (q, K, fwd, dt) => { const want = fwd > 0 ? K.top * fwd : -K.back * fwd, rate = fwd * q.v < -1 ? K.brake ?? K.push * 1.6 : fwd ? K.push : Math.max(140, Math.abs(q.v) * K.drag); q.v += Math.max(-rate * dt, Math.min(rate * dt, want - q.v)); if (!fwd && Math.abs(q.v) < 2) q.v = 0; };
const sitIn = (match, q, id, x, y, z, i, inputs) => {
  const p = match.players.find((v) => v.id === id), g = inputs?.[id];
  if (!p) return;
  p.previousX = p.x; p.previousY = p.y; p.x = x; p.y = y; p.z = z; p.vz = 0;
  if (i === 0) { p.aim = wrap(q.dir + q.look); if (g) g.aim = p.aim; } else p.aim = g?.aim ?? q.dir;
  p.pitch = g?.pitch ?? 0;
};
function updateBoats(match, hub, inputs, dt, events) {
  for (const b of hub.boats) {
    if (!b.riders.length) { b.v = 0; continue; }
    const p = match.players.find((q) => q.id === b.riders[0]), f = p && inputs?.[p.id];
    const [fwd, side] = p ? steer(b, p, f, dt, 1.4) : [0, 0];
    drive(b, BOAT, fwd, dt);
    b.steer += (side - b.steer) * Math.min(1, dt * 4);
    // 멈춰 있어도 조금은 돌 수 있다
    const go = Math.max(-1, Math.min(1, b.v / 600)), dir = wrap(b.dir + b.steer * BOAT.turn * (Math.abs(go) > 0.25 ? go : 0.25) * dt), x = b.x + Math.cos(dir) * b.v * dt, y = b.y + Math.sin(dir) * b.v * dt;
    if (boatFits(match, hub, b, x, y, dir)) { b.x = x; b.y = y; b.dir = dir; } else if (boatFits(match, hub, b, b.x, b.y, dir)) { b.dir = dir; if (Math.abs(b.v) > 250) events.push({ type: 'car-bump', x: b.x, y: b.y }); b.v *= -0.25; } else {
      if (Math.abs(b.v) > 250) events.push({ type: 'car-bump', x: b.x, y: b.y });
      b.v *= -0.25;
    }
    b.riders.forEach((id, i) => { const u = i < 2 ? -10 : -110, v = i % 2 ? 34 : -34, c = Math.cos(b.dir), s = Math.sin(b.dir); sitIn(match, b, id, b.x + u * c - v * s, b.y + u * s + v * c, 20, i, inputs); });
  }
}

// ── 미니카트 ──
function boardKart(hub, p, k, events) {
  k.riders = [p.id]; k.look = 0; k.v = 0; k.lap = { t: null, half: false, n: 0 };
  p.ride = k; p.sit = true; p.turnTo = k.dir;
  tell(hub, p, '이동 키로 운전 · 출발선을 지나면 시간을 재요', 3.5);
  events.push({ type: 'kart-start', playerId: p.id });
  return true;
}
/** 카트를 길 안쪽으로 되돌린다. 벽에 닿았으면 true */
export function keepOnTrack(k) {
  const q = onCircuit(k.x - ISLE.x, k.y - ISLE.y), room = KART.half - 85;
  k.near = q.n;
  if (q.dist <= room) return false;
  const c = CIRCUIT[q.n], x = ISLE.x + c.x, y = ISLE.y + c.y, r = room / q.dist;
  k.x = x + (k.x - x) * r; k.y = y + (k.y - y) * r;
  return true;
}
function placeRival(r) {
  const i = Math.floor(r.at) % 260, t = r.at % 1, a = CIRCUIT[i], b = CIRCUIT[(i + 1) % 260], x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, dir = a.dir + wrap(b.dir - a.dir) * t;
  r.x = ISLE.x + x - Math.sin(dir) * r.off; r.y = ISLE.y + y + Math.cos(dir) * r.off; r.dir = dir;
}
function updateKarts(match, hub, inputs, dt, events) {
  const step = 10524 / 260;
  for (const r of hub.rivals) { // 혼자 도는 카트: 굽은 길 앞에서 줄이고, 앞에 다른 카트가 있으면 따라간다
    const i = Math.floor(r.at), bend = Math.abs(wrap(CIRCUIT[(i + 9) % 260].dir - CIRCUIT[i % 260].dir));
    let want = (1350 - Math.min(1, bend) * 620) * r.pace;
    for (const q of [...hub.rivals, ...hub.karts]) { if (q === r) continue; const dx = q.x - r.x, dy = q.y - r.y, u = dx * Math.cos(r.dir) + dy * Math.sin(r.dir), v = Math.abs(-dx * Math.sin(r.dir) + dy * Math.cos(r.dir)); if (u > 0 && u < 260 && v < 95) want = Math.min(want, Math.max(0, q.v) * 0.9 + (u > 170 ? 60 : 0)); }
    for (const p of hub.people) if (!p.ride && !p.fun) { const dx = p.x - r.x, dy = p.y - r.y, u = dx * Math.cos(r.dir) + dy * Math.sin(r.dir), v = Math.abs(-dx * Math.sin(r.dir) + dy * Math.cos(r.dir)); if (u > 0 && u < 330 && v < 110) want = 0; }
    r.v += Math.max(-2200 * dt, Math.min(800 * dt, want - r.v)); r.at = (r.at + (r.v * dt) / step) % 260; r.roll += r.v * dt;
    placeRival(r);
  }
  for (const k of hub.karts) {
    if (k.leave > 0 && (k.leave -= dt) <= 0) Object.assign(k, slotOf(k.n), { v: 0, leave: 0 });
    if (!k.riders.length) { k.v = 0; continue; }
    const p = match.players.find((q) => q.id === k.riders[0]), f = p && inputs?.[p.id];
    if (!p) continue;
    const [fwd, side] = steer(k, p, f, dt, 3), before = k.near ?? onCircuit(k.x - ISLE.x, k.y - ISLE.y).n;
    drive(k, KARTS, fwd, dt);
    k.steer += (side - k.steer) * Math.min(1, dt * 9);
    k.dir = wrap(k.dir + k.steer * KARTS.turn * Math.min(1, Math.abs(k.v) / 380) * Math.sign(k.v) * (1 - 0.42 * Math.min(1, Math.abs(k.v) / KARTS.top)) * dt);
    k.x += Math.cos(k.dir) * k.v * dt; k.y += Math.sin(k.dir) * k.v * dt; k.roll += k.v * dt;
    // 다른 카트와는 서로 밀어낸다
    for (const q of [...hub.karts, ...hub.rivals]) { if (q === k) continue; const dx = k.x - q.x, dy = k.y - q.y, d = Math.hypot(dx, dy) || 1; if (d < 125) { k.x += (dx / d) * (125 - d); k.y += (dy / d) * (125 - d); if (Math.abs(k.v) > 500 && !(k.bump > 0)) { events.push({ type: 'car-bump', x: k.x, y: k.y }); k.bump = 0.5; } k.v *= 0.97; } }
    k.bump = Math.max(0, (k.bump ?? 0) - dt);
    if (keepOnTrack(k)) { // 타이어 벽: 길을 따라 미끄러지고 느려진다
      if (Math.abs(k.v) > 600 && !(k.bump > 0)) { events.push({ type: 'car-bump', x: k.x, y: k.y }); k.bump = 0.6; }
      const along = CIRCUIT[k.near].dir, turn = wrap(along - k.dir), back = Math.abs(turn) > Math.PI / 2;
      k.dir = wrap(k.dir + wrap((back ? along + Math.PI : along) - k.dir) * Math.min(1, dt * 5)); k.v *= Math.exp(-dt * 1.7);
    }
    lapOf(hub, p, k, before, dt, events);
    sitIn(match, k, p.id, k.x - Math.cos(k.dir) * 18, k.y - Math.sin(k.dir) * 18, 6, 0, inputs);
  }
}
function lapOf(hub, p, k, before, dt, events) {
  const L = k.lap;
  if (L.t !== null) L.t += dt;
  if (k.near > 110 && k.near < 150) L.half = true;
  if (!(before > 200 && k.near < 60)) return;
  if (L.t === null) { L.t = 0; L.half = false; events.push({ type: 'click', playerId: p.id }); return; }
  if (!L.half) return;
  const t = L.t, best = hub.kartBest === null || t < hub.kartBest;
  L.n++; L.last = t; L.t = 0; L.half = false;
  if (best) hub.kartBest = t;
  tell(hub, p, `${L.n}바퀴 ${secs(t)}${best ? ' · 최고 기록!' : ''}`, 3.5); events.push({ type: 'lap', playerId: p.id, best });
}

// ── 놀이기구 ──
function boardRide(hub, p, ride, events) {
  const s = hub.fun[ride.id];
  if (s.on && s.t >= 0) { tell(hub, p, `지금 돌고 있어요. ${Math.ceil(ride.T - s.t)}초 뒤에 탈 수 있어요`); return true; }
  const free = Array.from({ length: ride.seats }, (_, i) => i).filter((i) => !s.riders.some((r) => r.seat === i));
  if (!free.length) { tell(hub, p, '자리가 없어요'); return true; }
  // 늘 도는 것은 타는 곳에 가장 가까운 자리에 앉는다
  const from = (i) => { const [x, y, z] = ride.pose(hub.funClock, i).at; return ride.id === 'wheel' ? z : Math.hypot(ISLE.x + x - p.x, ISLE.y + y - p.y); };
  const seat = ride.always ? free.reduce((a, i) => (from(i) < from(a) ? i : a)) : free[0];
  s.riders.push({ id: p.id, seat, left: ride.T });
  if (!ride.always && !s.on) { s.on = true; s.t = -2.5; }
  const pose = ride.pose(ride.always ? hub.funClock : 0, seat);
  p.fun = { id: ride.id, seat }; p.sit = true; p.seated = null; p.vz = 0; p.turnTo = Math.atan2(pose.f[1], pose.f[0]); p.levelTo = true;
  tell(hub, p, ride.always ? `${ride.name}에 탔어요` : '안전바를 내렸어요. 곧 출발해요!', 2.6);
  events.push({ type: 'ride-bar', playerId: p.id });
  return true;
}
function exitRide(hub, p) {
  const ride = RIDE[p.fun.id], s = hub.fun[ride.id];
  s.riders = s.riders.filter((r) => r.id !== p.id);
  settle(p, ISLE.x + ride.x + ride.exit[0], ISLE.y + ride.y + ride.exit[1]);
  if (!s.riders.length && !ride.always) { s.on = false; s.t = 0; }
}
function updateRides(match, hub, inputs, dt, events) {
  hub.funClock += dt;
  for (const ride of RIDES) {
    const s = hub.fun[ride.id];
    if (s.on) {
      const before = s.t; s.t += dt;
      if (before < 0 && s.t >= 0) events.push({ type: 'ride-start', ride: ride.id });
      if (ride.id === 'drop' && before < 18 && s.t >= 18) events.push({ type: 'ride-fall' });
      if (ride.id === 'coaster' && before < 12.6 && s.t >= 12.6) events.push({ type: 'ride-fall' });
    }
    const t = ride.always ? hub.funClock : Math.max(0, Math.min(s.t, ride.T));
    for (const r of [...s.riders]) {
      const p = match.players.find((q) => q.id === r.id), f = inputs?.[r.id];
      if (!p) { s.riders.splice(s.riders.indexOf(r), 1); continue; }
      if (ride.always ? (r.left -= dt) <= 0 : s.t >= ride.T) { exitRide(hub, p); tell(hub, p, `${ride.name} 재밌었죠?`); events.push({ type: 'ride-bar', playerId: p.id }); continue; }
      const { at, f: fwd, u } = ride.pose(t, r.seat), head = Math.atan2(fwd[1], fwd[0]);
      p.x = p.previousX = ISLE.x + at[0]; p.y = p.previousY = ISLE.y + at[1]; p.z = at[2]; p.vz = 0;
      // 고개는 탈것을 기준으로 돌린다: p.look = [좌우, 위아래]
      if (f) { if (p.levelTo) { p.levelTo = false; r.base = p.turnTo ?? f.aim; f.aim = r.base; f.pitch = 0; p.turnTo = undefined; } r.base ??= f.aim; f.evade = f.jump = f.jumpHeld = false; }
      const yaw = f ? wrap(f.aim - r.base) : 0;
      p.view = { f: fwd, u, yaw, pitch: f?.pitch ?? 0 }; p.aim = wrap(head + yaw); p.pitch = f?.pitch ?? 0;
    }
    if (s.on && !ride.always && s.t >= ride.T) { s.on = false; s.t = 0; s.riders = []; }
  }
}

/** 타고 있는 것에서 내린다 */
export function leaveFun(match, hub, p, events) {
  if (p.fun) { exitRide(hub, p); events.push({ type: 'ride-bar', playerId: p.id }); return; }
  const q = p.ride;
  if (q.kind === 'boat') {
    const at = landing(hub, q);
    if (!at) return;
    q.riders = q.riders.filter((id) => id !== p.id); if (!q.riders.length) q.v = 0;
    settle(p, ...at); events.push({ type: 'car-door', playerId: p.id });
  } else {
    q.riders = []; q.leave = 1; q.v = 0; q.near = undefined;
    settle(p, ISLE.x + KART_GATE.x, ISLE.y + KART_GATE.y); events.push({ type: 'car-door', playerId: p.id });
  }
}
/** 순간이동할 때: 어디서든 탈것과 놀이기구에서 바로 내린다 */
export function quitFun(hub, p) {
  if (p.fun) { exitRide(hub, p); return; }
  const q = p.ride;
  q.riders = q.riders.filter((id) => id !== p.id);
  if (!q.riders.length) { q.v = 0; if (q.kind === 'kart') { q.leave = 1; q.near = undefined; } }
  settle(p, p.x, p.y);
}
/** 걷는 사람은 섬 밖(바다)과 화산 울타리 안으로 나가지 못한다 */
export function keepOnLand(p) {
  const x = p.x - ISLE.x, y = p.y - ISLE.y, d = Math.hypot(x, y);
  if (p.y < ISLE.y - 9500 || p.ride || p.fun) return;
  const edge = ISLAND.r - 90;
  let nx = x, ny = y;
  if (y < -edge + 60 && Math.abs(x) < DOCK.w / 2 + 60) { nx = Math.max(-DOCK.w / 2 + 45, Math.min(DOCK.w / 2 - 45, x)); ny = Math.max(DOCK.to + 45, y); } else if (onDock(x, y)) return;
  else if (d > edge) { nx = (x * edge) / d; ny = (y * edge) / d; } else if (d < ISLAND.keep + 40) { const k = (ISLAND.keep + 40) / (d || 1); nx = x * k; ny = y * k; }
  p.x = ISLE.x + nx; p.y = ISLE.y + ny;
}
export function updateFun(match, hub, inputs, dt, events) {
  updateBoats(match, hub, inputs, dt, events);
  if (hub.people.some((p) => nearIsland(p, 15000))) { updateKarts(match, hub, inputs, dt, events); updateRides(match, hub, inputs, dt, events); }
  for (const p of hub.people) keepOnLand(p);
}
/** 저장할 자리: 탈것에 타고 있으면 내릴 곳 */
export function restPlace(hub, p) {
  if (p.fun) { const r = RIDE[p.fun.id]; return [ISLE.x + r.x + r.exit[0], ISLE.y + r.y + r.exit[1], -Math.PI / 2]; }
  if (p.ride?.kind === 'kart') return [ISLE.x + KART_GATE.x, ISLE.y + KART_GATE.y, Math.PI / 2];
  return null;
}

/**
 * 로비와 도시: 싸우지 않고 돌아다니는 곳. 경기(match)와 같은 틀(step·3D 화면·조작)을 쓰고 match.hub에 이곳만의 상태를 둔다.
 *  - 로비: 무기고 네 개, 석상(모드·맵), 샌드백(피해·초당 피해), 돌아다니는 AI 플레이어와 대결.
 *  - 도시: 10분마다 도는 밤낮, 자동차, 집, 쇼핑몰과 물건, 배고픔·목마름. 총은 쓸 수 없다.
 * 상호작용은 수류탄(아이템) 키, 물건 들기·먹기는 발사 키, 가방 고르기는 무기 전환 키, 차 부르기는 조준 키를 쓴다. 도시에서는 점프할 수 없다.
 * 도시가 넓어서 차·걷는 주민·점원은 정해진 수만 두고, 사람에게서 멀어지면 가까운 구역으로 옮겨 다시 쓴다.
 */
import { createPlayer, createMatchWith, createRng } from './state.js';
import { move, updateJump } from './update.js';
import { TICK, WEAPONS, MAX_HP, PRIMARY_IDS } from './config.js';
import { groundAt, ceilingAt } from './terrain.js';
import { lobbyPlan, LOBBY, BAGS, RANGE, TARGETS } from './lobby.js';
import { cityPlan, CITY, CELL, laneOf, onLoop, onRoad, WALK, PITCH, ROAD, VEHICLES } from './city.js';
import { CAR_COLORS } from './vehicles.js';
import { ITEMS } from './plan.js';
import { citizenName } from './names.js';
import { arrival } from './teleport.js';
import { setupFun, updateFun, funSpots, rideLabel, dockUseful, useFun, leaveFun, quitFun, restPlace, tell } from './fun.js';

/** 하루의 길이(초): 10분에 낮과 밤이 한 바퀴 돈다 */
export const DAY = 600;
export const NEEDS = { hunger: 420, thirst: 330, slow: 0.55, low: 25 }; // 가득에서 0까지 걸리는 초, 다 떨어지면 걷는 속도 배율
export const HUB = {
  walkers: 60, clerks: 30, cars: 46, near: 26, sight: 3600, carSight: 9500, walkSight: 5400, bagSize: 6, respawn: 20, askEvery: [28, 50], askTime: 14, dpsWindow: 3,
  car: { top: 2600, back: -800, push: 1500, brake: 3200, drag: 0.55, turn: 2.1, seats: 4, home: 1 },
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 시계(0~DAY) → 시각(0~24). 0초는 아침 6시 */
export const hourOf = (clock) => (6 + (clock / DAY) * 24) % 24;
export const isNight = (clock) => { const h = hourOf(clock); return h >= 19 || h < 5.6; };
export const clockText = (clock) => { const h = hourOf(clock); return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, '0')}`; };

const NPC_GUNS = ['rifle', 'ak47', 'burstrifle', 'pistol', 'dual', 'lmg', 'smg', 'uzi', 'spray', 'shotgun', 'sniper', 'revolver'].filter((id) => WEAPONS[id]);
function makeNpc(n, extra) {
  const p = createPlayer({ id: `N${n}`, team: 'earth', characterId: 'earth-arrow', weapon: 'pistol' }, { ai: true, name: citizenName(n), primaryOnly: true });
  return Object.assign(p, { npc: true, design: n, characterId: `citizen:${n}`, scale: 0.9 + ((n * 37) % 23) / 100, say: '', sayT: 0 }, extra);
}

/**
 * @param {'lobby'|'city'} kind
 * @param {object[]} picks 사람 1~4명의 선택
 * @param {{ seed?: number, saved?: object, at?: string, duels?: boolean }} opts saved: 지난번 hubSave의 값(자리·시각·가방), at: 도시에서 시작할 자리(landmarks의 이름, 없으면 지난번 자리)
 */
export function createHub(kind, picks = [{}], { seed = Date.now(), saved = {}, at = null, duels = true } = {}) {
  const city = kind === 'city', plan = city ? cityPlan() : lobbyPlan(), rng = createRng(seed);
  const start = city ? plan.landmarks[at] ?? plan.landmarks.lobby : { x: 0, y: 900 };
  const players = picks.map((pick, i) => {
    const p = createPlayer({ id: `P${i + 1}`, team: 'earth', characterId: 'earth-arrow', weapon: 'pistol' }, { ...pick, endless: true });
    p.x = p.previousX = start.x + (i - (picks.length - 1) / 2) * 110; p.y = p.previousY = start.y; p.aim = city ? (start === plan.landmarks.lobby ? -Math.PI / 4 : -Math.PI / 2) : -Math.PI / 2;
    const old = saved.people?.[i];
    if (old?.pos && !at) { [p.x, p.y, p.aim] = old.pos; p.previousX = p.x; p.previousY = p.y; }
    if (city) Object.assign(p, { unarmed: true, needs: { hunger: 100, thirst: 100, ...old?.needs }, bag: [...(old?.bag ?? [])], pick: 0 });
    return p;
  });
  const match = createMatchWith(players, seed);
  Object.assign(match, {
    phase: 'playing', countdown: 0, jet: null, jetTimer: Infinity, wide: true, map: kind, covers: [], pads: [], highs: plan.highs, solidCeilings: city,
    ceiling: city ? null : LOBBY.height, bounds: city ? { ...CITY } : { minX: LOBBY.minX + 40, maxX: RANGE.x1 - 40, minY: LOBBY.minY + 40, maxY: LOBBY.maxY - 40 },
  });
  const hub = match.hub = {
    kind, plan, rng, clock: saved.clock ?? DAY / 12, near: {}, duels, ask: null, askTimer: HUB.askEvery[0] * 0.6, taken: new Map(), tv: true, npcs: [], bags: [], cars: [], car: null, note: {}, picks,
  };
  hub.spots = plan.spots;
  if (city) setupCity(match, hub); else setupLobby(match, hub);
  return match;
}

function setupLobby(match, hub) {
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, n = i * 5 + 2, weapon = NPC_GUNS[i % NPC_GUNS.length];
    hub.npcs.push(makeNpc(n, { x: Math.cos(a) * 1150, y: Math.sin(a) * 560 - 260, primary: weapon, weapon, goal: null, rest: hub.rng() * 3, speed: 145 + hub.rng() * 110 }));
  }
  hub.bags = BAGS.map((b, i) => {
    const p = createPlayer({ id: `BAG${i + 1}`, team: 'isb', characterId: 'earth-arrow', weapon: 'pistol' }, { ai: true, name: '샌드백', radius: 40 });
    return Object.assign(p, { ...b, npc: true, dummy: true, characterId: 'bag', unarmed: true, meter: { hits: [], last: 0, total: 0, dps: 0, best: 0, swing: 0, dir: 0 }, previousX: b.x, previousY: b.y });
  });
  hub.targets = TARGETS.map((t, i) => {
    const p = createPlayer({ id: `TARGET${i + 1}`, team: 'isb', characterId: 'earth-arrow', weapon: 'pistol' }, { ai: true, name: t.name, radius: 46 });
    return Object.assign(p, { x: t.x, y: t.y, z: t.z, npc: true, dummy: true, board: t, characterId: 'bag', unarmed: true, meter: { hits: [] }, way: 1, previousX: t.x, previousY: t.y, score: { shots: 0, total: 0, last: null, marks: [] } });
  });
  match.players = [...match.players, ...hub.npcs, ...hub.bags, ...hub.targets];
}

const TRAFFIC = ['sedan', 'taxi', 'suv', 'bus', 'sport', 'sedan', 'truck', 'suv', 'police'];
const PAINT_OF = { taxi: '#F2C23A', police: '#F2F4F8', bus: '#3E8A5A', truck: '#3A5C8C' };
const farFrom = (people, x, y) => Math.min(...people.map((p) => Math.hypot(p.x - x, p.y - y)));
/** 구역 둘레의 찻길과 인도(한 번만 만들어 같은 길의 차끼리 서로 알아본다) */
const laneFor = (lot) => (lot.lane ??= laneOf(lot));
function walkFor(lot, out) { const k = `walk${out}`; if (!lot[k]) { const a = lot.w / 2 + out, b = lot.h / 2 + out; lot[k] = { x: lot.x, y: lot.y, a, b, length: (a + b) * 4 }; } return lot[k]; }
/** 사람에게서 min~max 떨어진 길 위의 자리 하나. 못 찾으면 null */
function findRoute(hub, loopOf, min, max) {
  const lots = hub.plan.lots.filter((l) => farFrom(hub.people, l.x, l.y) < max + 1800);
  for (let i = 0; i < 24 && lots.length; i++) {
    const loop = loopOf(lots[Math.floor(hub.rng() * lots.length)]), s = hub.rng() * loop.length, [x, y] = onLoop(loop, s), d = farFrom(hub.people, x, y);
    if (d >= min && d <= max) return { loop, s, x, y };
  }
  return null;
}
/** 화산 섬의 둥근 산책길 위의 자리 하나 */
function findStroll(hub, min, max) {
  for (let i = 0; i < 12; i++) { const loop = hub.plan.strolls[Math.floor(hub.rng() * hub.plan.strolls.length)], s = hub.rng() * loop.length, [x, y] = onLoop(loop, s), d = farFrom(hub.people, x, y); if (d >= min && d <= max) return { loop, s, x, y }; }
  return null;
}
function placeCar(hub, c, min) {
  const at = findRoute(hub, laneFor, min, HUB.carSight - 800);
  if (!at || hub.cars.some((q) => q !== c && q.loop && Math.hypot(q.x - at.x, q.y - at.y) < 1100)) return;
  Object.assign(c, at, { v: c.cruise, dir: onLoop(at.loop, at.s)[2] });
}
function placeWalker(hub, q, min) {
  const at = findRoute(hub, (lot) => walkFor(lot, hub.rng() < 0.5 ? 14 : 164), min, HUB.walkSight - 400) ?? findStroll(hub, Math.min(min, 1200), HUB.walkSight - 400);
  if (at) Object.assign(q, at, { previousX: at.x, previousY: at.y, z: 0 });
}

function setupCity(match, hub) {
  const { plan, rng } = hub;
  hub.people = match.players;
  let n = 1;
  for (let i = 0; i < HUB.walkers; i++) {
    const q = makeNpc(n++, { unarmed: true, loop: null, s: 0, way: rng() < 0.5 ? 1 : -1, pace: 105 + rng() * 110, x: -1e5, y: -1e5 });
    hub.npcs.push(q); placeWalker(hub, q, 0);
  }
  for (let i = 0; i < HUB.clerks; i++) hub.npcs.push(makeNpc(n++, { unarmed: true, clerk: '가게', post: null, off: true, x: -1e5, y: -1e5 }));
  for (let i = 0; i < HUB.cars; i++) {
    const kind = TRAFFIC[(i * 2) % 9], c = { kind, color: PAINT_OF[kind] ?? CAR_COLORS[(i * 3) % CAR_COLORS.length], loop: null, s: 0, v: 0, cruise: 520 + rng() * 260, x: -1e5, y: -1e5, dir: 0, roll: 0 };
    hub.cars.push(c); placeCar(hub, c, 500);
  }
  const h = plan.carHome;
  hub.car = { kind: 'cabrio', x: h.x, y: h.y, dir: h.turn, v: 0, riders: [], leave: 0, steer: 0, roll: 0, look: 0 };
  setupFun(hub);
  nearby(match, hub);
}

/** 점원 서른 명을 사람과 가까운 가게 자리에 세운다. 이미 선 자리는 그대로 둔다 */
function postClerks(hub) {
  const posts = hub.plan.clerks.map((c) => ({ c, d: Math.min(...hub.people.map((p) => Math.hypot(p.x - c.x, p.y - c.y) + Math.abs((p.z ?? 0) - (c.z ?? 0)) * 2)) })).filter((o) => o.d < HUB.sight).sort((a, b) => a.d - b.d).slice(0, HUB.clerks).map((o) => o.c);
  const want = new Set(posts), idle = [];
  for (const q of hub.npcs) {
    if (q.post === undefined || q.ride || q.follow) continue;
    if (q.post && want.has(q.post)) want.delete(q.post); else { q.post = null; q.off = true; idle.push(q); }
  }
  for (const c of want) { const q = idle.pop(); if (!q) break; Object.assign(q, { post: c, off: false, clerk: c.at, x: c.x, y: c.y, previousX: c.x, previousY: c.y, z: c.z ?? 0, turn: c.turn, aim: c.turn, say: '', sayT: 0 }); }
}

/** 사람들 둘레의 벽과 물건만 match.highs·hub.spots에, 가까운 주민만 match.players에 */
function nearby(match, hub) {
  const key = hub.people.map((p) => `${Math.floor(p.x / 400)},${Math.floor(p.y / 400)}`).join('|');
  if (key !== hub.highKey) {
    hub.highKey = key;
    const gather = (grid, r) => { const out = new Set(); for (const p of hub.people) for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++) for (let j = Math.floor((p.y - r) / CELL); j <= Math.floor((p.y + r) / CELL); j++) for (const g of grid.get(`${i},${j}`) ?? []) out.add(g); return [...out]; };
    match.highs = gather(hub.plan.grid, 1500); hub.spots = gather(hub.plan.spotGrid, 1000);
  }
  hub.gather = (hub.gather ?? 0) - 1;
  if (hub.gather > 0) return;
  hub.gather = 20;
  postClerks(hub);
  for (const q of hub.npcs) if (q.loop !== undefined && !q.ride && !q.follow && !q.wantsDuel && farFrom(hub.people, q.x, q.y) > HUB.walkSight) placeWalker(hub, q, q.loop ? 2600 : 0);
  for (const c of hub.cars) if (farFrom(hub.people, c.x, c.y) > HUB.carSight) placeCar(hub, c, 5500);
  const list = hub.npcs.filter((q) => !q.off).map((q) => ({ q, d: q.ride ? 0 : Math.min(...hub.people.map((p) => Math.hypot(p.x - q.x, p.y - q.y) + Math.abs((p.z ?? 0) - (q.z ?? 0)) * 2)) })).filter((o) => o.d < HUB.sight).sort((a, b) => a.d - b.d).slice(0, HUB.near);
  match.players = [...hub.people, ...list.map((o) => o.q)];
}

export const say = (npc, text, t = 3) => { npc.say = text; npc.sayT = t; };
const humansOf = (match) => match.players.filter((p) => !p.npc);

/** 매 틱(step 앞부분) */
export function updateHub(match, inputs, dt, events) {
  const hub = match.hub, city = hub.kind === 'city', people = humansOf(match);
  for (const n of Object.values(hub.note)) n.t -= dt;
  if (city) {
    hub.clock = (hub.clock + dt) % DAY;
    nearby(match, hub);
    updateTraffic(match, hub, dt, people);
    updateOwnCar(match, hub, inputs, dt, events);
    updateFun(match, hub, inputs, dt, events);
    for (const [id, t] of hub.taken) if (t - dt <= 0) hub.taken.delete(id); else hub.taken.set(id, t - dt);
  }
  for (const q of hub.npcs) { if (q.sayT > 0 && (q.sayT -= dt) <= 0) q.say = ''; q.wave = Math.max(0, (q.wave ?? 0) - dt); q.previousX = q.x; q.previousY = q.y; if (q.ride || q.off) continue; if (q.follow) followPlayer(match, hub, q, dt); else if (city) walkCity(hub, q, dt, people); else walkLobby(match, hub, q, dt, people); }
  for (const b of hub.bags) updateBag(match, b, dt);
  for (const t of hub.targets ?? []) updateTarget(hub, t, dt, events, people);
  updateAsk(match, hub, dt, events, people);
  for (const p of people) {
    const f = inputs?.[p.id];
    if (!f) continue;
    if (city) cityPerson(match, hub, p, f, dt, events);
    else { p.hp = p.maxHp; if (p.x > RANGE.x0) p.x = Math.min(p.x, RANGE.line - 80); else if (p.trial && p.x < LOBBY.maxX) { p.trial = false; tell(hub, p, '사격장 총을 돌려주고 내 총을 들었어요'); events.push({ type: 'range-exit', playerId: p.id }); } }
    hub.near[p.id] = findSpot(match, hub, p);
    const press = f.item; f.item = false; f.itemHeld = f.touchItem = f.padItem = false;
    if (press) interact(match, hub, p, events);
  }
}

/** 가까이 있는 것 중 바라보는 쪽에 있는 하나 */
function findSpot(match, hub, p) {
  if (p.fun || p.ride?.kind === 'boat' || p.ride?.kind === 'kart') { const label = rideLabel(hub, p); return label && { kind: 'leave', label }; }
  if (p.ride) return { kind: 'leave', label: p.ride.riders[0] === p.id ? '차에서 내리기' : '내리기' };
  if (p.seated) return { kind: 'stand', label: '일어나기' };
  let best = null, score = Infinity;
  const look = (x, y, z, r, spot) => {
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d > r || Math.abs(z - (p.z ?? 0)) > 200) return;
    const off = d < 30 ? 0 : Math.abs(wrap(Math.atan2(dy, dx) - p.aim)), s = d / r + off * 0.9 + (spot.kind === 'npc' ? 0.35 : 0);
    if (off > 1.35 || s >= score) return;
    score = s; best = spot;
  };
  for (const s of hub.spots) {
    if (s.kind === 'dock' && !dockUseful(hub, s)) continue;
    if (Math.abs(s.x - p.x) > s.r || Math.abs(s.y - p.y) > s.r) continue;
    if (s.kind === 'item') { if (!hub.taken.has(s.id)) look(s.x, s.y, s.z - 80, s.r + 40, { ...s, label: `${ITEMS[s.item].name} 가져가기` }); } else look(s.x, s.y, s.z, s.r, s);
  }
  for (const q of match.players) if (q.npc && !q.dummy && !q.ride) look(q.x, q.y, q.z ?? 0, 190, { kind: 'npc', npc: q.id, label: `${q.name}에게 말 걸기` });
  if (hub.car && hub.car.riders.length < HUB.car.seats && !(hub.car.leave > 0)) look(hub.car.x, hub.car.y, 0, 330, { kind: 'car', label: hub.car.riders.length ? '차에 함께 타기' : '내 차 타기' });
  if (hub.boats) funSpots(hub, p, look);
  return best;
}

function interact(match, hub, p, events) {
  const s = hub.near[p.id];
  if (!s) return;
  if (s.kind === 'item') {
    take(hub, p, s, events);
  } else if (s.kind === 'seat') {
    p.seated = { x: p.x, y: p.y }; p.sit = true; p.x = p.previousX = s.x; p.y = p.previousY = s.y; p.z = s.z; p.vz = 0; p.turnTo = s.turn;
  } else if (s.kind === 'stand') standUp(p);
  else if (s.kind === 'tv') { hub.tv = !hub.tv; events.push({ type: 'click', playerId: p.id }); } else if (s.kind === 'bed') {
    hub.clock = DAY / 24; // 아침 7시
    tell(hub, p, '푹 잤어요. 아침이에요!'); events.push({ type: 'sleep', playerId: p.id });
  } else if (s.kind === 'lift') {
    Object.assign(p, { x: s.to.x, y: s.to.y, previousX: s.to.x, previousY: s.to.y, z: s.to.z, vz: 0 });
    tell(hub, p, s.text); events.push({ type: 'lift', playerId: p.id });
  } else if (s.kind === 'car') board(match, hub, p, events);
  else if (s.kind === 'leave' && p.ride !== hub.car) leaveFun(match, hub, p, events);
  else if (hub.boats && useFun(match, hub, p, s, events)) return;
  else if (s.kind === 'leave') leaveCar(match, hub, p, events);
  else events.push({ type: 'use', playerId: p.id, spot: s });
}
/** 놓인 물건을 집어 가방에 넣고 고른다. 가방이 가득 찼으면 false */
function take(hub, p, s, events) {
  if (p.bag.length >= HUB.bagSize) { tell(hub, p, '가방이 가득 찼어요. 먹으면 자리가 나요'); return false; }
  p.bag.push(s.item); p.pick = p.bag.length - 1;
  hub.taken.set(s.id, HUB.respawn);
  events.push({ type: 'take', playerId: p.id, item: s.item, x: s.x, y: s.y });
  return true;
}
/** 발사 키 한 번: 앞의 물건(없으면 가방에서 고른 것)을 손에 든다. 들고 있을 때 한 번 더: 먹거나 마신다 */
function useHand(hub, p, events) {
  const s = hub.near[p.id];
  if (p.holding) { useItem(hub, p, events); return; }
  if (s?.kind === 'item' && !hub.taken.has(s.id)) { if (!take(hub, p, s, events)) return; } else if (!p.bag.length) return; else events.push({ type: 'click', playerId: p.id });
  p.holding = true;
}
/** 지금 손에 든 물건의 이름(없으면 null) */
export const heldItem = (p) => (p.holding ? p.bag?.[p.pick] ?? null : null);
export function standUp(p) { if (!p.seated) return; Object.assign(p, { x: p.seated.x, y: p.seated.y, previousX: p.seated.x, previousY: p.seated.y, seated: null, sit: false }); }

/** 도시에서 사람 한 명: 총 대신 가방, 배고픔·목마름, 차 부르기 */
function cityPerson(match, hub, p, f, dt, events) {
  p.hp = p.maxHp;
  if (p.turnTo !== undefined && !p.fun) { f.aim = p.turnTo; p.turnTo = undefined; }
  const press = f.firePress || (f.aiming && !p.usedHeld);
  p.usedHeld = f.aiming;
  f.firePress = false; f.aiming = false;
  const summon = f.ads && !p.callHeld;
  p.callHeld = f.ads; f.ads = false;
  if (f.swap) { f.swap = false; if (p.bag.length) p.pick = (p.pick + 1) % p.bag.length; }
  if (f.select) { const i = ['primary', 'secondary', 'secondary2', 'secondary3'].indexOf(f.select); f.select = null; if (i >= 0 && i < p.bag.length) p.pick = i; }
  for (const k of ['hunger', 'thirst']) p.needs[k] = Math.max(0, p.needs[k] - (100 / NEEDS[k]) * dt);
  const weak = p.needs.hunger <= 0 || p.needs.thirst <= 0;
  if (weak) { p.slowed = 0.2; p.slowFactor = NEEDS.slow; }
  if (weak && !p.weak) tell(hub, p, p.needs.hunger <= 0 ? '배가 너무 고파요. 쇼핑몰에서 음식을 찾아 먹어요' : '목이 너무 말라요. 쇼핑몰에서 음료를 마셔요', 4);
  p.weak = weak;
  if (p.seated && (Math.hypot(f.moveAxis, f.moveY) > 0.4 || f.jump)) standUp(p);
  else if (f.jump && !p.ride && !p.fun) tell(hub, p, '도시에서는 점프할 수 없어요', 1.4);
  f.jump = f.jumpHeld = false;
  if (press && p.ride?.riders[0] === p.id) { if (p.ride === hub.car) honk(match, hub, p, events); else events.push({ type: p.ride.kind === 'boat' ? 'boat-horn' : 'honk', playerId: p.id }); }
  else if (press) useHand(hub, p, events);
  if (summon && !p.ride && !p.fun) callCar(match, hub, p, events);
  // 달리는 차에 부딪히면 옆으로 밀려난다
  if (!p.ride && !p.fun && (p.z ?? 0) < 120) for (const c of [...hub.cars, hub.car, ...hub.karts, ...hub.rivals]) {
    const v = VEHICLES[c.kind] ?? VEHICLES.sport, dx = p.x - c.x, dy = p.y - c.y;
    if (Math.abs(dx) > 600 || Math.abs(dy) > 600) continue;
    const co = Math.cos(c.dir), si = Math.sin(c.dir), u = dx * co + dy * si, w = -dx * si + dy * co, U = v.w / 2 + 30, W = v.h / 2 + 30;
    if (Math.abs(u) >= U || Math.abs(w) >= W) continue;
    const nu = U - Math.abs(u) < W - Math.abs(w) ? Math.sign(u || 1) * U : u, nw = nu === u ? Math.sign(w || 1) * W : w;
    p.x = c.x + nu * co - nw * si; p.y = c.y + nu * si + nw * co;
  }
}

function useItem(hub, p, events) {
  const id = p.bag[p.pick], it = ITEMS[id];
  p.holding = false;
  if (!it) return;
  if (!it.food && !it.drink) { tell(hub, p, `${it.name}을(를) 가방에 넣었어요`); events.push({ type: 'click', playerId: p.id }); return; }
  p.bag.splice(p.pick, 1); p.pick = Math.max(0, Math.min(p.pick, p.bag.length - 1));
  p.needs.hunger = Math.min(100, p.needs.hunger + (it.food ?? 0)); p.needs.thirst = Math.min(100, p.needs.thirst + (it.drink ?? 0));
  tell(hub, p, `${it.name} ${it.food ? `배고픔 +${it.food}` : ''}${it.food && it.drink ? ' · ' : ''}${it.drink ? `목마름 +${it.drink}` : ''}`, 1.8);
  events.push({ type: it.food >= (it.drink ?? 0) ? 'eat' : 'drink', playerId: p.id });
}

// ── 자동차 ──
function board(match, hub, p, events) {
  const car = hub.car;
  if (car.riders.length >= HUB.car.seats) return;
  car.riders.push(p.id); car.leave = 0;
  // 운전은 사람이 먼저
  car.riders.sort((a, b) => (a[0] === 'N') - (b[0] === 'N'));
  p.ride = car; p.sit = true; p.seated = null;
  events.push({ type: 'car-door', playerId: p.id });
  if (car.riders[0] === p.id) tell(hub, p, '이동 키로 운전 · 발사 키는 경적', 3);
}
function leaveCar(match, hub, p, events) {
  const car = hub.car, seat = car.riders.indexOf(p.id);
  car.riders = car.riders.filter((id) => id !== p.id);
  p.ride = null; p.sit = false;
  for (const side of [-1, 1, -2, 2]) { // 문 옆의 빈 자리
    const a = car.dir + Math.PI / 2, x = car.x + Math.cos(a) * side * 150 + Math.cos(car.dir) * (seat > 1 ? -60 : 40), y = car.y + Math.sin(a) * side * 150 + Math.sin(car.dir) * (seat > 1 ? -60 : 40);
    p.x = p.previousX = x; p.y = p.previousY = y; p.z = 0;
    if (groundAt(match, x, y, 0) < 20) break;
  }
  events.push({ type: 'car-door', playerId: p.id });
  // 사람이 모두 내리면 태운 주민도 내리고, 1초 뒤 차는 집으로 돌아간다
  if (car.riders.some((id) => id[0] !== 'N')) return;
  for (const id of car.riders) { const q = hub.npcs.find((n) => n.id === id); if (q) dropNpc(hub, q); }
  car.riders = []; car.leave = HUB.car.home; car.v = 0;
}
function dropNpc(hub, q) {
  const lot = hub.plan.lots.reduce((a, l) => (Math.hypot(l.x - q.x, l.y - q.y) < Math.hypot(a.x - q.x, a.y - q.y) ? l : a));
  const loop = { x: lot.x, y: lot.y, a: lot.w / 2 + 14, b: lot.h / 2 + 14 }; loop.length = (loop.a + loop.b) * 4;
  let best = Infinity;
  for (let s = 0; s < loop.length; s += 100) { const [x, y] = onLoop(loop, s), d = Math.hypot(x - q.x, y - q.y); if (d < best) { best = d; q.s = s; } }
  Object.assign(q, { ride: null, sit: false, loop, z: 0 }); say(q, '태워 줘서 고마워!');
}
function honk(match, hub, p, events) {
  events.push({ type: 'honk', playerId: p.id });
  const car = hub.car;
  if (Math.abs(car.v) > 160) return;
  for (const q of match.players) {
    if (car.riders.length >= HUB.car.seats) break;
    if (!q.npc || q.ride || q.clerk || Math.hypot(q.x - car.x, q.y - car.y) > 650) continue;
    car.riders.push(q.id); q.ride = car; q.sit = true; say(q, '신난다!');
  }
}
function callCar(match, hub, p, events) {
  const car = hub.car;
  if (car.riders.length) { tell(hub, p, '차에 다른 사람이 타고 있어요'); return; }
  if (!onRoad(p.x, p.y) || (p.z ?? 0) > 60) { tell(hub, p, '도로 위에서만 차를 부를 수 있어요'); return; }
  // 도로를 따라 가까운 방향으로 앞에 놓는다
  const along = ((p.x % PITCH) + PITCH) % PITCH < ROAD ? 'y' : 'x', dir = along === 'x' ? (Math.cos(p.aim) >= 0 ? 0 : Math.PI) : Math.sin(p.aim) >= 0 ? Math.PI / 2 : -Math.PI / 2;
  Object.assign(car, { x: p.x + Math.cos(dir) * 330, y: p.y + Math.sin(dir) * 330, dir, v: 0, leave: 0, look: 0 });
  events.push({ type: 'car-call', playerId: p.id, x: car.x, y: car.y });
}
/** 자리(0 운전석, 1 조수석, 2·3 뒷자리)의 차 안 위치 */
export const seatAt = (car, i) => { const u = i < 2 ? -8 : -108, v = i % 2 ? 42 : -42, c = Math.cos(car.dir), s = Math.sin(car.dir); return [car.x + u * c - v * s, car.y + u * s + v * c]; };

function updateOwnCar(match, hub, inputs, dt, events) {
  const car = hub.car, K = HUB.car;
  if (car.leave > 0 && (car.leave -= dt) <= 0) { const h = hub.plan.carHome; events.push({ type: 'car-home', x: car.x, y: car.y }); Object.assign(car, { x: h.x, y: h.y, dir: h.turn, v: 0, leave: 0 }); }
  const driver = match.players.find((p) => p.id === car.riders[0]), f = driver && inputs?.[driver.id];
  let fwd = 0, side = 0;
  if (f && !driver.npc) {
    const c = Math.cos(f.aim), s = Math.sin(f.aim);
    fwd = f.moveAxis * c + f.moveY * s; side = -f.moveAxis * s + f.moveY * c;
    // 고개는 살짝 돌려 볼 수 있고 놓으면 앞을 본다
    car.look = Math.max(-2.4, Math.min(2.4, car.look + wrap(f.aim - driver.aim)));
    if (Math.abs(car.v) > 200) car.look *= Math.exp(-dt * 1.6);
    f.evade = false; f.jump = false; f.jumpHeld = false;
  }
  const target = fwd > 0 ? K.top * fwd : fwd < 0 ? -K.back * fwd : 0;
  const rate = fwd * car.v < -1 ? K.brake : fwd ? K.push : Math.max(260, Math.abs(car.v) * K.drag);
  car.v += Math.max(-rate * dt, Math.min(rate * dt, target - car.v));
  car.steer += (side - car.steer) * Math.min(1, dt * 7);
  const turn = car.steer * K.turn * Math.min(1, Math.abs(car.v) / 520) * Math.sign(car.v) * (1 - 0.45 * Math.min(1, Math.abs(car.v) / K.top)) * dt;
  const nx = car.x + Math.cos(car.dir + turn) * car.v * dt, ny = car.y + Math.sin(car.dir + turn) * car.v * dt;
  if (Math.abs(car.v) > 1) {
    if (carFits(match, hub, nx, ny, car.dir + turn)) { car.x = nx; car.y = ny; car.dir = wrap(car.dir + turn); } else { if (Math.abs(car.v) > 300) events.push({ type: 'car-bump', x: car.x, y: car.y }); car.v *= -0.3; }
  } else car.v = 0;
  car.roll += car.v * dt;
  car.riders.forEach((id, i) => {
    const p = match.players.find((q) => q.id === id) ?? hub.npcs.find((q) => q.id === id);
    if (!p) return;
    const [x, y] = seatAt(car, i);
    p.previousX = p.x; p.previousY = p.y; p.x = x; p.y = y; p.z = 34; p.vz = 0;
    const g = inputs?.[id];
    if (i === 0 && g && !p.npc) { p.aim = g.aim = wrap(car.dir + car.look); } else if (g) p.aim = g.aim; else p.aim = car.dir;
    p.pitch = g?.pitch ?? 0;
  });
}
function carFits(match, hub, x, y, dir) {
  const B = match.bounds, c = Math.cos(dir), s = Math.sin(dir);
  for (const [u, v] of [[195, 80], [195, -80], [-195, 80], [-195, -80], [205, 0], [-205, 0], [0, 85], [0, -85]]) {
    const px = x + u * c - v * s, py = y + u * s + v * c;
    if (px < B.minX || px > B.maxX || py < B.minY || py > B.maxY) return false;
    for (const g of match.highs) { if (g.bridge || (g.base ?? 0) > 150 || g.height < 20) continue; if (Math.abs(px - g.x) < g.w / 2 && Math.abs(py - g.y) < g.h / 2 && (!g.ramp || ceilingAt(match, px, py, 0) === Infinity)) return false; }
  }
  return !hub.cars.some((q) => Math.hypot(q.x - x, q.y - y) < 230);
}

/** 도로를 도는 차: 앞에 사람이나 차가 있으면 멈춘다 */
function updateTraffic(match, hub, dt, people) {
  for (const c of hub.cars) {
    if (!c.loop) continue;
    const len = VEHICLES[c.kind].w / 2, co = Math.cos(c.dir), si = Math.sin(c.dir);
    let gap = Infinity;
    const see = (x, y, r) => { const dx = x - c.x, dy = y - c.y; if (Math.abs(dx) > 1100 || Math.abs(dy) > 1100) return; const u = dx * co + dy * si, v = Math.abs(-dx * si + dy * co); if (u > 0 && v < 120 + r) gap = Math.min(gap, u - len - r); };
    for (const p of people) if (!p.ride && (p.z ?? 0) < 200) see(p.x, p.y, 40);
    if (hub.car) see(hub.car.x, hub.car.y, 150);
    for (const q of hub.cars) if (q !== c && q.loop === c.loop) see(q.x, q.y, 200);
    const want = gap < 120 ? 0 : gap < 700 ? c.cruise * ((gap - 120) / 580) : c.cruise;
    c.v += Math.max(-1800 * dt, Math.min(500 * dt, want - c.v));
    if (c.v < 1 && want === 0) c.v = 0;
    c.s = (c.s + c.v * dt) % c.loop.length; c.roll += c.v * dt;
    const [x, y, dir] = onLoop(c.loop, c.s), [ax, ay] = onLoop(c.loop, c.s + 170), [bx, by] = onLoop(c.loop, c.s - 170);
    c.x = (x * 2 + ax + bx) / 4; c.y = (y * 2 + ay + by) / 4; c.dir = Math.atan2(ay - by, ax - bx); void dir;
  }
}

// ── AI 플레이어 ──
const HELLO = ['안녕!', '오늘 날씨 좋다', '좀비 모드 해 봤어?', '쇼핑몰 버거 최고야', '어디 가?', '내 총 멋지지?', '랭크 몇이야?', '같이 놀자!', '집에 수영장 있다며?', '점프 패드 재밌어'];
export function greet(match, npc) { npc.wave = 1.6; say(npc, HELLO[Math.floor(match.hub.rng() * HELLO.length)]); }
function walkCity(hub, q, dt, people) {
  const p = people.find((v) => Math.hypot(v.x - q.x, v.y - q.y) < 150 && Math.abs((v.z ?? 0) - (q.z ?? 0)) < 200);
  if (p) { q.aim += wrap(Math.atan2(p.y - q.y, p.x - q.x) - q.aim) * Math.min(1, dt * 6); if (!q.met) { q.met = 12; if (hub.rng() < 0.5) { q.wave = 1.2; say(q, HELLO[Math.floor(hub.rng() * HELLO.length)], 2.2); } } }
  q.met = Math.max(0, (q.met ?? 0) - dt) || 0;
  if (p || q.clerk) { if (!p && q.clerk) q.aim += wrap(q.turn - q.aim) * Math.min(1, dt * 3); return; }
  if (!q.loop) return;
  q.s += q.way * q.pace * dt;
  const [x, y, dir] = onLoop(q.loop, q.s);
  q.x = x; q.y = y; q.aim += wrap((q.way > 0 ? dir : dir + Math.PI) - q.aim) * Math.min(1, dt * 6);
}
function walkLobby(match, hub, q, dt, people) {
  const p = people.find((v) => Math.hypot(v.x - q.x, v.y - q.y) < 170);
  if (q.asking || p) { const t = p ?? people[0]; if (t) q.aim += wrap(Math.atan2(t.y - q.y, t.x - q.x) - q.aim) * Math.min(1, dt * 6); if (p) { updateJump(match, q, false, dt, []); return; } }
  if (q.rest > 0) { q.rest -= dt; updateJump(match, q, false, dt, []); return; }
  if (!q.goal) q.goal = { x: (hub.rng() - 0.5) * 3300, y: (hub.rng() - 0.5) * 2200, t: 9 };
  const dx = q.goal.x - q.x, dy = q.goal.y - q.y, d = Math.hypot(dx, dy), ox = q.x, oy = q.y;
  if (d < 60 || (q.goal.t -= dt) < 0) { q.goal = null; q.rest = 0.6 + hub.rng() * 3.5; if (hub.rng() < 0.25) say(q, HELLO[Math.floor(hub.rng() * HELLO.length)]); return; }
  q.aim += wrap(Math.atan2(dy, dx) - q.aim) * Math.min(1, dt * 5);
  move(match, q, dx / d, dy / d, dt, q.speed);
  if (Math.hypot(q.x - ox, q.y - oy) < q.speed * dt * 0.4) q.goal.t -= dt * 12;
  updateJump(match, q, false, dt, []);
}
/** 대결을 신청하러 사람에게 걸어온다 */
function followPlayer(match, hub, q, dt) {
  const p = match.players.find((v) => v.id === q.follow), dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
  q.aim += wrap(Math.atan2(dy, dx) - q.aim) * Math.min(1, dt * 6);
  if (d > 190) move(match, q, dx / d, dy / d, dt, 440);
  updateJump(match, q, false, dt, []);
}

/** AI 플레이어의 대결 신청: 켜 두었을 때만 가끔 한 명이 다가와 묻는다. 수락·거절은 answerDuel */
function updateAsk(match, hub, dt, events, people) {
  if (hub.ask) {
    if ((hub.ask.t -= dt) <= 0) { answerDuel(match, false); events.push({ type: 'duel-end' }); }
    return;
  }
  if (!hub.duels || (hub.askTimer -= dt) > 0) return;
  const p = people[0], near = match.players.filter((q) => q.npc && !q.dummy && !q.ride && !q.clerk && Math.hypot(q.x - p.x, q.y - p.y) < 1800 && Math.abs((q.z ?? 0) - (p.z ?? 0)) < 60);
  hub.askTimer = HUB.askEvery[0] + hub.rng() * (HUB.askEvery[1] - HUB.askEvery[0]);
  if (!near.length || p.ride || p.seated || p.fun) return;
  const q = near[Math.floor(hub.rng() * near.length)];
  q.follow = p.id; q.wantsDuel = true; say(q, '나랑 한판 붙자!', HUB.askTime);
  hub.ask = { npc: q.id, name: q.name, design: q.design, weapon: npcGun(q), t: HUB.askTime };
  events.push({ type: 'duel-ask', ...hub.ask });
}
export const npcGun = (q) => (q.unarmed ? NPC_GUNS[q.design % NPC_GUNS.length] : q.primary);
/** 사람의 대답. 수락하면 상대 정보를 돌려준다 */
export function answerDuel(match, yes) {
  const hub = match.hub, ask = hub?.ask;
  if (!ask) return null;
  const q = hub.npcs.find((n) => n.id === ask.npc);
  hub.ask = null;
  if (q) { q.follow = null; q.wantsDuel = false; say(q, yes ? '좋아, 가자!' : '알았어, 다음에 하자!'); if (q.loop) dropNpc(hub, q), say(q, '알았어, 다음에 하자!'); }
  return yes ? ask : null;
}

/** 샌드백: 마지막 한 방과 연달아 때린 동안의 합·초당 피해 */
function updateBag(match, b, dt) {
  const m = b.meter, now = match.tick * TICK, last = m.hits.at(-1);
  b.hp = MAX_HP; b.maxHp = MAX_HP; b.hurt = 0; b.x = b.previousX; b.y = b.previousY; b.freeze = b.shock = 0;
  m.swing = Math.max(0, m.swing - dt);
  if (!last) return;
  if (now - last.t > HUB.dpsWindow) { m.hits = []; return; }
  if (m.seen === last) return;
  m.seen = last; m.last = last.amount; m.swing = 1; m.dir = last.from ?? 0; m.head = last.head;
  m.total = m.hits.reduce((s, h) => s + h.amount, 0);
  // 첫 발부터 마지막 발까지의 시간에 한 발 간격을 더해 나눈다
  const n = new Set(m.hits.map((h) => h.t)).size, span = last.t - m.hits[0].t;
  m.dps = n > 1 ? m.total / (span + span / (n - 1)) : m.total;
  m.best = Math.max(m.best, m.dps); m.weapon = last.weapon;
}

/** 과녁판: 정해진 빠르기로 오가고, 맞은 자리가 가운데에 가까울수록 높은 점수(1~10)를 준다 */
function updateTarget(hub, t, dt, events, people) {
  const { move: m } = t.board, s = t.score;
  t.hp = t.maxHp = MAX_HP; t.hurt = 0; t.freeze = t.shock = 0; t.x = t.board.x; t.z = t.board.z; t.vz = 0;
  if (m) { t.at = (t.at ?? t.board.y) + t.way * m[2] * dt; if (t.at > m[1]) { t.at = m[1] * 2 - t.at; t.way = -1; } else if (t.at < m[0]) { t.at = m[0] * 2 - t.at; t.way = 1; } }
  t.y = t.at ?? t.board.y; t.swing = Math.max(0, (t.swing ?? 0) - dt);
  for (const h of t.meter.hits) {
    t.swing = 0.5;
    if (!h.spot) continue; // 폭발처럼 맞은 자리가 없는 것은 점수가 없다
    const off = Math.hypot(h.spot[0], h.spot[1] - RANGE.mid), points = Math.max(0, 10 - Math.floor((off / RANGE.board) * 10));
    s.shots++; s.total += points; s.last = points; s.marks = [...s.marks, [h.spot[0], h.spot[1]]].slice(-10);
    const p = people.find((q) => q.id === h.owner); if (p) tell(hub, p, points ? `${t.board.name} ${points}점${points === 10 ? '! 정중앙' : ''}` : `${t.board.name} 가장자리`, 1.1);
    if (points === 10) events.push({ type: 'bullseye', playerId: h.owner });
  }
  t.meter.hits = [];
}
/** 사격장에서만 쓰는 총으로 바꿔 든다. 사격장을 나가면 'range-exit'가 나고 원래 총으로 돌아간다 */
export function tryGun(match, id, pick, weapon) {
  const main = PRIMARY_IDS.includes(weapon); // 보조무기는 보조무기 칸에 들고 바로 꺼낸다
  refit(match, id, { ...pick, characterId: undefined, ...(main ? { weapon } : { weapon: 'pistol', secondaries: [weapon] }) }); // 전용 무기 캐릭터도 빌린 총을 들게 기본 몸으로
  const p = match.players.find((q) => q.id === id);
  if (!main) { p.slot = 'secondary'; p.weapon = weapon; }
  p.trial = true;
  for (const t of match.hub.targets) t.score = { shots: 0, total: 0, last: null, marks: [] };
}

/** 도시의 순간이동: 함께 다니는 사람 모두 dest(teleport.js의 장소)로 간다. 타고 있던 것에서는 내린다 */
export function teleport(match, dest) {
  const hub = match.hub, people = humansOf(match), to = arrival(dest, people[0]);
  people.forEach((p, i) => {
    if (p.ride === hub.car) leaveCar(match, hub, p, []); else if (p.ride || p.fun) quitFun(hub, p);
    standUp(p);
    // 옆 사람과 겹치지 않게 나란히 선다. 옆이 막혔으면 같은 자리에
    const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 90, x = to.x - Math.sin(to.aim) * side, y = to.y + Math.cos(to.aim) * side, ok = !hub.plan.highs.some((g) => (g.base ?? 0) < (to.z ?? 0) + 160 && g.height > (to.z ?? 0) + 20 && Math.abs(x - g.x) < g.w / 2 + 40 && Math.abs(y - g.y) < g.h / 2 + 40);
    Object.assign(p, { x: ok ? x : to.x, y: ok ? y : to.y, z: to.z ?? 0, vz: 0, evade: null, holding: false, turnTo: to.aim });
    p.previousX = p.x; p.previousY = p.y;
    tell(hub, p, `${dest.name}에 도착했어요`);
  });
  hub.highKey = null; hub.gather = 0;
  nearby(match, hub);
}

/** 다음에 돌아왔을 때 이어질 것(시각·가방·배고픔) */
export const hubSave = (match) => ({
  clock: match.hub.clock,
  people: humansOf(match).map((p) => ({ needs: p.needs, bag: p.bag, pos: p.fun || p.ride ? restPlace(match.hub, p) : (p.z ?? 0) > 60 ? null : [p.seated?.x ?? p.x, p.seated?.y ?? p.y, p.aim] })),
});
/** 무기고에서 장비를 바꿨을 때 그 자리에서 새 장비로 갈아 끼운다 */
export function refit(match, id, pick) {
  const old = match.players.find((p) => p.id === id);
  if (!old || match.hub.kind !== 'lobby') return;
  const p = createPlayer({ id, team: 'earth', characterId: 'earth-arrow', weapon: 'pistol' }, { ...pick, endless: true });
  for (const k of ['x', 'y', 'previousX', 'previousY', 'z', 'vz', 'aim', 'pitch']) if (old[k] !== undefined) p[k] = old[k];
  match.players = match.players.map((q) => (q === old ? p : q));
}
export { WALK };

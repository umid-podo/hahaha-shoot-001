/**
 * 좀비 모드(1~4인): 가로등이 켜진 밤 고속도로에서 몰려오는 좀비를 막는다.
 * 좀비는 체력 50, 근접 공격(할퀴기)만 한다. 웨이브마다 인원수 × 3마리씩 늘어난다(1명이면 3·6·9…마리, 4명이면 12·24·36…마리).
 * 웨이브 하나가 한 판이라 웨이브를 깨면 모든 총알이 다시 차고, 쓰러진 동료가 일어난다. 사람이 모두 쓰러지면 끝난다.
 */
import { createPlayer, createMatchWith, addStats } from './state.js';
import { createAI } from './ai.js';
import { move, updateJump } from './update.js';
import { groundAt } from './terrain.js';
import { navDir } from './nav.js';
import { refillAmmo } from './ammo.js';
import { VEHICLES, CAR_COLORS } from './vehicles.js';

export const ZOMBIE = {
  hp: 50, perWave: 3, crowd: 26, // crowd: 한꺼번에 서 있는 좀비 수(나머지는 쓰러지는 만큼 들어온다)
  radius: 30, reach: 118, rise: 170, damage: 14, swing: 0.32, rest: 0.95, // 할퀴기: 닿는 거리·높이 차, 피해, 휘두르는 시간, 다음까지
  speed: [280, 440], faster: 10, topSpeed: 645, // 걷는 속도(무작위)와 웨이브마다 빨라지는 정도
  breather: 5, corpse: 2.2, spawnGap: 0.32,
};
export const MAX_PARTY = 4;
/** 이번 웨이브에 나올 좀비 수 */
export const zombieCount = (wave, people) => ZOMBIE.perWave * wave * people;

const BOUNDS = { minX: -3800, maxX: 3800, minY: -760, maxY: 760 };
/** 버려진 차: [종류, x, y, 세로로 놓임, 연기] */
const CARS = [
  ['sedan', -3100, -470, 0], ['bus', -2350, 420, 0, 1], ['taxi', -1900, -300, 1], ['suv', -1450, 120, 0], ['truck', -900, -520, 0], ['sedan', -520, 330, 1, 1],
  ['police', 150, -160, 1], ['sport', 620, 470, 0], ['ambulance', 1050, -400, 0], ['taxi', 1550, 180, 0, 1], ['bus', 2250, -430, 0], ['suv', 2500, 300, 1], ['sedan', 3150, -60, 0], ['police', -2700, -40, 0],
];
function highwayLayout() {
  const highs = CARS.map(([car, x, y, turn, smoke], i) => {
    const v = VEHICLES[car];
    return { id: `hw-car${i}`, skin: 'car', car, x, y, w: turn ? v.h : v.w, h: turn ? v.w : v.h, height: v.height, turn: !!turn, smoke: !!smoke, color: CAR_COLORS[i % CAR_COLORS.length] };
  });
  // 가운데 중앙분리대(군데군데 끊김)
  for (const x of [-3300, -1150, 1900, 3450]) highs.push({ id: `hw-div${x}`, skin: 'concrete', x, y: 0, w: 420, h: 44, height: 84 });
  const covers = [[-250, -90], [-250, 560], [900, 60], [-1650, 560], [2850, -560], [1300, 600], [-3450, 300], [3400, 460]].map(([x, y], i) => ({ id: `hw-bag${i}`, x, y, w: 190, h: 48, kind: 'sandbag' }));
  return { highs, covers };
}

/**
 * @param {object[]} picks 사람(과 AI 동료) 1~4명의 선택. { characterId, weapon, secondaries, ai }
 */
export function createZombieMatch(picks = [{}], { seed = Date.now(), difficulty = 'normal' } = {}) {
  const team = picks.slice(0, MAX_PARTY);
  const players = team.map((pick, i) => {
    const p = createPlayer({ id: `P${i + 1}`, team: 'earth', characterId: 'earth-arrow', weapon: 'rifle' }, { ...pick, endless: false });
    p.x = p.previousX = (i - (team.length - 1) / 2) * 150; p.y = p.previousY = 200; p.aim = i % 2 ? 0 : Math.PI;
    return p;
  });
  const match = createMatchWith(players, seed);
  const { highs, covers } = highwayLayout();
  Object.assign(match, {
    jet: null, jetTimer: Infinity, wide: true, map: 'highway', bounds: { ...BOUNDS }, highs, pads: [], nav: { low: 400 },
    covers: covers.map((c) => ({ ...c, hp: 400 })),
  });
  match.zombie = {
    wave: 0, cleared: 0, people: team.length, phase: 'rest', timer: 2.5, waiting: 0, total: 0, kills: 0, spawnTimer: 0, serial: 0, down: {}, breather: ZOMBIE.breather,
    brains: players.filter((p) => p.ai).map((p, i) => createAI(p.id, difficulty, seed + i * 977)),
  };
  for (const b of match.zombie.brains) b.goal = (m, me) => regroup(m, me);
  return match;
}

/** AI 동료: 사람에게서 너무 멀어지지 않는다 */
function regroup(match, me) {
  const lead = match.players.find((p) => !p.ai && !p.zombie && p.alive);
  return lead && Math.hypot(lead.x - me.x, lead.y - me.y) > 700 ? { x: lead.x, y: lead.y } : null;
}

const people = (match) => match.players.filter((p) => !p.zombie);
const standing = (match) => match.players.filter((p) => p.zombie && p.alive).length;
/** 이번 웨이브에 남은 좀비(아직 안 나온 것까지) */
export const zombiesLeft = (match) => match.zombie.waiting + standing(match);

function startWave(match, events) {
  const z = match.zombie;
  z.wave++;
  z.total = z.waiting = zombieCount(z.wave, z.people);
  z.phase = 'fight'; z.spawnTimer = 0;
  events.push({ type: 'wave', wave: z.wave, zombie: z.wave, count: z.total });
}

/** 길 양 끝이나 갓길에서, 아무도 가까이 없는 자리로 들어온다 */
function spawnZombie(match) {
  const z = match.zombie, rng = match.rng, B = match.bounds, alive = people(match).filter((p) => p.alive);
  let spot = null, best = -1;
  for (let i = 0; i < 10; i++) {
    const near = alive[Math.floor(rng() * alive.length)] ?? { x: 0, y: 0 };
    const x = Math.max(B.minX + 40, Math.min(B.maxX - 40, near.x + (rng() < 0.5 ? -1 : 1) * (1300 + rng() * 900))), y = B.minY + 40 + rng() * (B.maxY - B.minY - 80);
    if (groundAt(match, x, y) > 0) continue;
    const gap = Math.min(...alive.map((p) => Math.hypot(p.x - x, p.y - y)));
    if (gap > best) { best = gap; spot = { x, y }; }
    if (gap > 1200) break;
  }
  if (!spot) return;
  // 쓰러져 사라진 좀비의 번호를 다시 쓴다(3D 모습을 새로 만들지 않게)
  let n = 0;
  const used = new Set(match.players.map((p) => p.id));
  while (used.has(`Z${n}`)) n++;
  const p = createPlayer({ id: `Z${n}`, team: 'isb', characterId: 'earth-arrow', weapon: 'pistol' }, { ai: true, name: '좀비', maxHp: ZOMBIE.hp, radius: ZOMBIE.radius, primaryOnly: true });
  const speed = Math.min(ZOMBIE.topSpeed, ZOMBIE.speed[0] + rng() * (ZOMBIE.speed[1] - ZOMBIE.speed[0]) + z.wave * ZOMBIE.faster);
  Object.assign(p, { ...spot, previousX: spot.x, previousY: spot.y, zombie: true, characterId: `zombie:${n % 24}`, speed, scale: 0.92 + rng() * 0.2, bite: 0, swipe: 0, targetId: null, think: 0, noItem: true, rising: 0.7, aim: rng() * 6.28 });
  match.players.push(p);
  delete match.stats[p.id];
  addStats(match, p);
}

/** 매 틱(step 앞부분): 웨이브 진행·좀비 들여보내기·쓰러진 좀비 치우기 */
export function updateZombies(match, dt, events) {
  const z = match.zombie;
  match.players = match.players.filter((p) => !p.zombie || p.alive || (p.gone = (p.gone ?? ZOMBIE.corpse) - dt) > 0);
  if (z.phase === 'rest') {
    z.timer -= dt;
    if (z.timer <= 0) startWave(match, events);
    return;
  }
  z.spawnTimer -= dt;
  if (z.waiting > 0 && z.spawnTimer <= 0 && standing(match) < ZOMBIE.crowd) {
    spawnZombie(match);
    z.waiting--;
    z.spawnTimer = ZOMBIE.spawnGap;
  }
  if (z.waiting > 0 || standing(match) > 0) return;
  // 웨이브(한 판)를 깼다: 총알과 체력을 채우고 쓰러진 사람이 일어난다
  z.cleared = z.wave; z.phase = 'rest'; z.timer = z.breather;
  for (const p of people(match)) {
    if (!p.alive) { p.alive = true; events.push({ type: 'respawn', playerId: p.id, x: p.x, y: p.y }); }
    p.hp = p.maxHp;
    refillAmmo(p);
  }
  events.push({ type: 'wave-clear', wave: z.wave, zombie: z.wave });
}

/** 좀비 하나: 가장 가까운 사람에게 걸어가 할퀸다. 막히면 뛰어넘는다 */
export function stepZombie(match, p, dt, events, hurt) {
  p.freeze = Math.max(0, (p.freeze ?? 0) - dt); p.shock = Math.max(0, (p.shock ?? 0) - dt); p.slowed = Math.max(0, (p.slowed ?? 0) - dt);
  p.bite = Math.max(0, p.bite - dt); p.swipe = Math.max(0, p.swipe - dt);
  if (p.rising > 0) { p.rising -= dt; return; }
  p.think -= dt;
  let target = match.players.find((q) => q.id === p.targetId && q.alive);
  if (!target || p.think <= 0) {
    let best = Infinity;
    for (const q of match.players) { if (q.zombie || !q.alive) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best) { best = d; target = q; } }
    p.targetId = target?.id ?? null; p.think = 0.6;
    p.heading = target && (best > 420 || (match.nav?.levels && Math.abs((target.z ?? 0) - (p.z ?? 0)) > 150)) ? navDir(match, p.x, p.y, target, p.z) : null;
  }
  const stuck = p.freeze > 0 || p.shock > 0;
  let jump = false;
  if (target && !stuck) {
    const dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy) || 1, up = (target.z ?? 0) - (p.z ?? 0);
    const near = d < ZOMBIE.reach + target.radius * 0.5 && Math.abs(up) < ZOMBIE.rise;
    p.aim = Math.atan2(dy, dx);
    // 휘두르는 가운데 순간에 아직 닿아 있으면 맞는다
    if (p.claw && p.swipe <= ZOMBIE.swing / 2) { p.claw = false; if (near) hurt(target, ZOMBIE.damage, p); }
    if (near && p.bite <= 0) { p.bite = ZOMBIE.rest; p.swipe = ZOMBIE.swing; p.claw = true; events.push({ type: 'zombie-claw', playerId: p.id, x: p.x, y: p.y }); }
    if (!near || d > 96) {
      let [ax, ay] = p.heading && (d > 420 || Math.abs(up) > 150) ? p.heading : [dx / d, dy / d];
      // 서로 겹치지 않게 밀어낸다
      for (const q of match.players) {
        if (q === p || !q.zombie || !q.alive) continue;
        const ex = p.x - q.x, ey = p.y - q.y, e = Math.hypot(ex, ey);
        if (e > 0.1 && e < 78) { ax += (ex / e) * (1 - e / 78) * 1.3; ay += (ey / e) * (1 - e / 78) * 1.3; }
      }
      const fromX = p.x, fromY = p.y, pace = p.speed * (p.slowed > 0 ? p.slowFactor ?? 0.5 : 1) * (p.swipe > 0 ? 0.35 : 1);
      move(match, p, ax, ay, dt, pace);
      p.blocked = Math.hypot(p.x - fromX, p.y - fromY) < pace * dt * 0.3 ? (p.blocked ?? 0) + dt : 0;
      jump = p.blocked > 0.22 || (up > 90 && d < 330);
      if (jump) p.blocked = 0;
    }
  }
  updateJump(match, p, jump, dt, []);
}

/** 사람이 모두 쓰러졌으면 끝 */
export const zombieOver = (match) => !match.players.some((p) => !p.zombie && !p.ai && p.alive);
export const zombieSummary = (match) => (match.zombie.cleared ? `${match.zombie.cleared}웨이브를 버텼다!` : '1웨이브에서 쓰러졌다…');

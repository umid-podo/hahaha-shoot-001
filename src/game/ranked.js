/**
 * 랭크전: 나(P1) + AI 동료(A1) vs AI 둘(E1·E2)의 2:2. 코인은 받지 않고, 이기면 랭크 레벨이 일반 전투의 RANKED.levels배로 오른다.
 * 세 가지 경기:
 *  - 탱크 쟁탈전(tank): 길쭉한 전용 맵. 공격·수비 팀은 무작위. 수비팀은 거대한 탱크를 공격팀 시작 자리까지 옮기고,
 *    공격팀은 숨겨진 폭탄 2개 + 수비팀에게 피해를 줘 얻은 폭탄 2개를 가운데 대포에 넣어 탱크를 부순다.
 *  - 모함 점령전(capture): 수비팀 시작 자리 둘레 마커 A·B·C 중 2개를 공격팀이 점령하면 공격팀 승리, 제한시간이 지나면 수비팀 승리.
 *  - 단검 배틀(dagger): 투척 단검·단검 돌진만으로 싸워 상대 팀을 모두 쓰러뜨리면 승리(다시 살아나지 않음).
 * 탱크 쟁탈전·모함 점령전은 쓰러지면 RANKED.respawn초 뒤 자기 팀 시작 자리에서 다시 살아난다(전멸해도 끝나지 않음).
 */
import { RANKED, CHARACTERS, ARENA_WIDTH, ARENA_HEIGHT, COVER, ARENA_BOUNDS, HIGHS } from './config.js';
import { createPlayer, createMatchWith, createRng, createCovers } from './state.js';
import { createAI } from './ai.js';
import { groundAt, hillHeight } from './terrain.js';

export const RANKED_MODES = {
  tank: { id: 'tank', name: '탱크 쟁탈전', info: '수비팀은 거대한 탱크를 상대 시작 자리까지, 공격팀은 폭탄 4개를 모아 대포로 탱크를 부순다' },
  capture: { id: 'capture', name: '모함 점령전', info: '공격팀은 수비팀 마커 A·B·C 중 2개를 점령, 수비팀은 제한시간 동안 지킨다' },
  dagger: { id: 'dagger', name: '단검 배틀', info: '2:2 · 오직 단검만(던지기·돌진) · 쿨타임 1초 · 상대 팀을 모두 쓰러뜨리면 승리' },
};
export const RANKED_IDS = Object.keys(RANKED_MODES);
export const TEAM_IDS = ['earth', 'isb'];
const other = (team) => (team === 'earth' ? 'isb' : 'earth');

// ── 전용 맵 ──
/** 탱크 쟁탈전 맵: 가로로 길쭉한 도로(가운데 탱크 길은 비우고 양옆에 엄폐물·건물). 시작 자리는 양 끝 */
const TANK_MAP = {
  bounds: { minX: -2600, maxX: 4200, minY: -200, maxY: 1200 },
  laneY: 500,
  spawns: { west: { x: -2300, y: 500 }, east: { x: 3900, y: 500 } },
  cannon: { x: 800, y: 1020 },
  // 숨겨진 폭탄 자리 후보(수비팀 쪽 절반의 건물 뒤·구석). 경기마다 2곳을 무작위로 — 공격팀은 수비팀 쪽으로 깊이 들어가야 한다
  bombSpots: [
    { x: -1800, y: -150 }, { x: -1500, y: 1150 }, { x: -1100, y: -150 }, { x: -600, y: 1150 }, { x: -200, y: -150 }, { x: 300, y: 1150 },
  ],
};
function tankLayout() {
  const highs = [], covers = [];
  // 길 양옆 건물(뒤에 숨은 폭탄 자리를 가린다)
  [-1800, -1500, -1100, -600, -200, 300, 1400, 2300, 3100].forEach((x, i) => {
    const north = i % 2 === 0;
    highs.push({ id: `tk-b${i}`, x, y: north ? 40 : 960, w: 300, h: 180, height: 220 + (i % 3) * 80, kind: 'tower' });
  });
  // 바닥의 고저차: 길 양옆 빈 바닥에 완만한 언덕(탱크 길 y 300~700은 평평하게 둔다)
  [[-2000, 160, 300, 260, 90], [-850, 1050, 360, 240, 120], [700, 170, 420, 240, 80], [1850, 1040, 360, 260, 110], [2750, 160, 380, 240, 100], [3600, 1060, 340, 240, 90]]
    .forEach(([x, y, w, h, height], i) => highs.push({ id: `tk-hill${i}`, x, y, w, h, height, hill: true }));
  // 길가 엄폐물(탱크 길 y 380~620은 비움)
  for (let i = 0; i < 14; i++) {
    const x = -2200 + i * 450;
    covers.push({ id: `tk-c${i}`, x, y: i % 2 ? 300 : 700, w: 180, h: 44 });
  }
  return { highs, covers };
}

/** 모함 점령전 맵: 거대한 모함 갑판. 수비팀은 위(북), 공격팀은 아래(남)에서 시작. 마커 A·B·C는 수비팀 시작 자리 둘레 */
const CAPTURE_MAP = {
  bounds: { minX: -1200, maxX: 2800, minY: -1000, maxY: 2000 },
  spawns: { north: { x: 800, y: -850 }, south: { x: 800, y: 1850 } },
  markers: [{ id: 'A', x: -500, y: -350 }, { id: 'B', x: 2100, y: -350 }, { id: 'C', x: 800, y: 50 }],
};
function captureLayout() {
  const highs = [
    { id: 'ms-tower-w', x: -700, y: 700, w: 300, h: 300, height: 360, kind: 'tower' },
    { id: 'ms-tower-e', x: 2300, y: 700, w: 300, h: 300, height: 360, kind: 'tower' },
    { id: 'ms-deck', x: 800, y: 900, w: 700, h: 160, height: 120, kind: 'container', color: '#5E6672' },
    { id: 'ms-bridge', x: 800, y: 1150, w: 900, h: 140, height: 260, bridge: true },
  ];
  // 바닥의 고저차: 갑판 곳곳의 완만한 언덕(마커·시작 자리는 평평하게)
  [[-800, 200, 500, 400, 120], [2400, 200, 500, 400, 120], [300, 650, 420, 360, 90], [1300, 650, 420, 360, 90], [-200, 1550, 520, 360, 140], [1800, 1550, 520, 360, 140]]
    .forEach(([x, y, w, h, height], i) => highs.push({ id: `ms-hill${i}`, x, y, w, h, height, hill: true }));
  const covers = [];
  const spots = [[-200, -50], [1800, -50], [300, -250], [1300, -250], [800, 400], [-400, 300], [2000, 300], [400, 1300], [1200, 1300], [-800, 1300], [2400, 1300], [800, 1600]];
  spots.forEach(([x, y], i) => covers.push({ id: `ms-c${i}`, x, y, w: i % 2 ? 44 : 200, h: i % 2 ? 200 : 44 }));
  return { highs, covers };
}

/** AI가 고를 수 있는 캐릭터(전용 무기 캐릭터 빼고)와 주무기 */
const AI_PICKS = () => CHARACTERS.filter((c) => !c.hidden && !c.weapon).map((c) => c.id);
const AI_WEAPONS = ['rifle', 'ak47', 'burstrifle', 'pistol', 'dual', 'lmg', 'smg'];

/**
 * 랭크전 경기를 만든다. kind: 'tank'·'capture'·'dagger', pick: P1(사람)의 선택, opts.difficulty: AI 난이도,
 * opts.captureTime: 모함 점령전 제한시간(초, 없으면 RANKED.capture.time).
 */
export function createRankedMatch(kind, pick = {}, { seed = Date.now(), difficulty = 'normal', captureTime = RANKED.capture.time } = {}) {
  const rng = createRng(seed ^ 0x51a7);
  const dagger = kind === 'dagger';
  const randomPick = () => {
    const chars = AI_PICKS();
    return { characterId: chars[Math.floor(rng() * chars.length)], weapon: AI_WEAPONS[Math.floor(rng() * AI_WEAPONS.length)] };
  };
  const daggerPick = (p) => ({ ...p, weapon: 'rknife', secondaries: ['rdash'] });
  const make = (id, team, p, ai) => {
    const base = dagger ? daggerPick(p) : p;
    const player = createPlayer({ id, team, characterId: 'earth-pizza', weapon: 'rifle' }, { ...base, ai },
      dagger ? ['rknife'] : undefined);
    if (dagger) {
      // 단검 배틀: 무기는 투척 단검·단검 돌진뿐, 수류탄 없음. 전용 무기 캐릭터(R-10)도 단검으로
      Object.assign(player, { primary: 'rknife', weapon: 'rknife', secondaries: ['rdash'], secondary: 'rdash', primaryOnly: false, noItem: true, slot: 'primary' });
    }
    return player;
  };
  const humanPick = CHARACTERS.find((c) => c.id === pick.characterId && !c.hidden) ? pick : { ...pick, characterId: 'earth-arrow' };
  const players = [
    make('P1', 'earth', humanPick, false),
    make('A1', 'earth', randomPick(), true),
    make('E1', 'isb', randomPick(), true),
    make('E2', 'isb', randomPick(), true),
  ];
  const match = createMatchWith(players, seed);
  match.jet = null;
  match.jetTimer = Infinity;
  const attack = rng() < 0.5 ? 'earth' : 'isb';
  const r = match.ranked = { kind, attack, defense: other(attack), respawn: !dagger, brains: [], difficulty };
  if (kind === 'tank') setupTank(match, rng);
  else if (kind === 'capture') setupCapture(match, captureTime);
  else setupDagger(match);
  // 맵 크기 3배(넓이): 자리를 가운데 기준으로 √3배 벌린다(건물·엄폐물·탱크·마커 크기는 그대로)
  scaleLayout(match, RANKED_MAP_SCALE);
  // 시작 자리에 세운다(같은 팀은 옆으로 나란히)
  for (const team of TEAM_IDS) {
    match.players.filter((p) => p.team === team).forEach((p, i) => {
      const s = r.spawns[team];
      p.x = p.previousX = s.x + (i - 0.5) * 120 * (r.spawnAxis === 'y' ? 0 : 1);
      p.y = p.previousY = s.y + (i - 0.5) * 120 * (r.spawnAxis === 'y' ? 1 : 0);
      p.aim = Math.atan2(r.spawns[other(team)].y - s.y, r.spawns[other(team)].x - s.x);
    });
  }
  // AI(동료·상대): 목표(탱크·마커·폭탄)를 향해 움직인다
  r.brains = match.players.filter((p) => p.ai).map((p) => {
    const brain = createAI(p.id, difficulty, Math.floor(rng() * 2 ** 32));
    brain.goal = (m, me) => rankedGoal(m, me);
    return brain;
  });
  return match;
}

/** 랭크전 맵 넓이 배율 3 → 가로·세로 √3배 */
export const RANKED_MAP_SCALE = Math.sqrt(3);
/**
 * 맵을 가운데 기준으로 k배 벌린다: 이동 범위, 고지대·언덕·엄폐물(탱크 포함)·시작 자리·대포·폭탄·마커의 자리와 탱크의 도착 지점.
 * 물체의 크기와 높이는 그대로다.
 */
function scaleLayout(match, k) {
  const r = match.ranked;
  const B = match.bounds;
  const cx = (B.minX + B.maxX) / 2, cy = (B.minY + B.maxY) / 2;
  const sx = (x) => cx + (x - cx) * k, sy = (y) => cy + (y - cy) * k;
  const move = (o) => { if (o) { o.x = sx(o.x); o.y = sy(o.y); } };
  match.bounds = { minX: sx(B.minX), maxX: sx(B.maxX), minY: sy(B.minY), maxY: sy(B.maxY) };
  for (const h of match.highs) if (h.hill) h.height = hillHeight(h.w, h.h, h.height);
  for (const o of [...match.highs, ...match.covers, ...(r.bombs ?? []), ...(r.unsearched ?? []), ...(r.markers ?? [])]) move(o);
  r.spawns = Object.fromEntries(Object.entries(r.spawns).map(([team, sp]) => [team, { x: sx(sp.x), y: sy(sp.y) }]));
  if (r.cannon) move(r.cannon);
  if (r.tank) { r.goalX = sx(r.goalX); r.startX = r.tank.x; }
}

function setupTank(match, rng) {
  const r = match.ranked;
  const cfg = RANKED.tank;
  const { highs, covers } = tankLayout();
  match.bounds = { ...TANK_MAP.bounds };
  match.wide = true;
  match.map = 'tankmap';
  match.highs = highs.map((h) => ({ ...h }));
  match.pads = [];
  // 수비팀은 서쪽 끝, 공격팀은 동쪽 끝에서 시작한다(맵은 좌우가 같은 모양)
  r.spawns = { [r.defense]: TANK_MAP.spawns.west, [r.attack]: TANK_MAP.spawns.east };
  r.spawnAxis = 'y';
  // 탱크: 수비팀 시작 자리 바로 앞. 부서지는 커다란 엄폐물(공격팀 탄만 깎는다)로 길을 막고 탄을 막는다
  const tank = { id: 'rank-tank', tank: true, x: TANK_MAP.spawns.west.x + 380, y: TANK_MAP.laneY, w: 240, h: 130, hp: cfg.hp, maxHp: cfg.hp };
  match.covers = [...covers.map((c) => ({ ...c, hp: COVER.hp })), tank];
  r.tank = tank;
  r.goalX = TANK_MAP.spawns.east.x - 300; // 여기까지 오면 수비팀 승리
  r.startX = tank.x;
  r.moving = false;
  r.fireTimer = cfg.interval;
  r.cannon = { ...TANK_MAP.cannon, bombs: 0 };
  // 숨겨진 폭탄 2개(후보 자리 중 무작위)
  const spots = TANK_MAP.bombSpots.map((s) => ({ ...s })).sort(() => rng() - 0.5).slice(0, cfg.hidden);
  r.bombs = spots.map((s, i) => ({ id: `bomb-${i}`, x: s.x, y: s.y, hidden: true }));
  // AI 공격팀이 아직 뒤져 보지 않은 폭탄 후보 자리(숨겨진 폭탄은 가까이 가야 찾는다)
  r.unsearched = TANK_MAP.bombSpots.map((s) => ({ ...s }));
  r.earned = 0;
  r.damagePool = 0;
}

function setupCapture(match, time) {
  const r = match.ranked;
  const { highs, covers } = captureLayout();
  match.bounds = { ...CAPTURE_MAP.bounds };
  match.wide = true;
  match.map = 'mothership';
  match.highs = highs.map((h) => ({ ...h }));
  match.pads = [];
  match.covers = covers.map((c) => ({ ...c, hp: COVER.hp }));
  r.spawns = { [r.defense]: CAPTURE_MAP.spawns.north, [r.attack]: CAPTURE_MAP.spawns.south };
  r.spawnAxis = 'x';
  r.markers = CAPTURE_MAP.markers.map((m) => ({ ...m, gauge: 0, captured: false }));
  r.timeLeft = Math.max(10, time);
  r.timeTotal = r.timeLeft;
}

function setupDagger(match) {
  const r = match.ranked;
  match.bounds = { ...ARENA_BOUNDS };
  // 단검 배틀 경기장: 원래 옥상 + 바닥의 작은 언덕 둘
  match.highs = [...HIGHS.map((h) => ({ ...h })),
    { id: 'dg-hill-a', x: 560, y: 330, w: 300, h: 220, height: 60, hill: true }, { id: 'dg-hill-b', x: 1040, y: 670, w: 300, h: 220, height: 60, hill: true }];
  match.covers = createCovers([]);
  r.spawns = { earth: { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT - 110 }, isb: { x: ARENA_WIDTH / 2, y: 110 } };
  r.spawnAxis = 'x';
}

// ── 경기 진행 ──
/** 사람·AI 모두: 그 팀이 공격팀인지 */
export const attacking = (match, p) => match.ranked?.attack === p.team;

/**
 * 피해를 줄 때마다(update.js의 damage): 탱크 쟁탈전에서 공격팀이 수비팀에게 준 피해가 bombDamage만큼 쌓일 때마다
 * 폭탄 하나를 그 공격팀 사람에게 준다(최대 earned개).
 */
export function rankedDamage(match, attacker, victim, dealt, events) {
  const r = match.ranked;
  if (r?.kind !== 'tank' || !attacker || attacker.team !== r.attack || victim.team !== r.defense || !(dealt > 0)) return;
  // 강습 건쉽으로 변신한 동안 깎인 체력(건쉽 체력)은 수비팀 체력이 아니라 세지 않는다
  if (victim.morph) return;
  const cfg = RANKED.tank;
  if (r.earned >= cfg.earned) return;
  r.damagePool += dealt;
  while (r.damagePool >= cfg.bombDamage && r.earned < cfg.earned) {
    r.damagePool -= cfg.bombDamage;
    r.earned++;
    attacker.bombs = (attacker.bombs ?? 0) + 1;
    events.push({ type: 'bomb-get', playerId: attacker.id, x: attacker.x, y: attacker.y, earned: true });
  }
}

/** 쓰러졌을 때(update.js): 다시 살아날 시간을 정하고, 들고 있던 폭탄은 그 자리에 떨어뜨린다 */
export function rankedDown(match, p) {
  const r = match.ranked;
  if (!r) return;
  if (r.respawn) p.respawnIn = RANKED.respawn;
  if (p.bombs > 0 && r.bombs) {
    for (let i = 0; i < p.bombs; i++) r.bombs.push({ id: `drop-${match.tick}-${p.id}-${i}`, x: p.x + i * 30, y: p.y, dropped: true });
    p.bombs = 0;
  }
}

/** 탱크 쟁탈전의 탱크는 공격팀 탄·폭발에만 깎인다 */
export const tankShield = (match, cover, shot) => !!cover?.tank && shot?.team !== match.ranked?.attack;

/** 한 틱: 다시 살아나기, 경기별 목표, 승패. 승패가 정해지면 match.phase = 'result' */
export function updateRanked(match, dt, events) {
  const r = match.ranked;
  if (!r || match.phase !== 'playing') return;
  if (r.respawn) respawn(match, dt, events);
  if (r.kind === 'tank') updateTank(match, dt, events);
  if (r.kind === 'capture') updateCapture(match, dt, events);
}

function respawn(match, dt, events) {
  const r = match.ranked;
  match.players.forEach((p) => {
    if (p.alive || !(p.respawnIn > 0)) return;
    p.respawnIn -= dt;
    if (p.respawnIn > 1e-9) return;
    p.respawnIn = 0;
    const s = r.spawns[p.team];
    const i = match.players.filter((q) => q.team === p.team).indexOf(p);
    Object.assign(p, {
      alive: true, hp: p.maxHp, x: s.x + (r.spawnAxis === 'y' ? 0 : (i - 0.5) * 120), y: s.y + (r.spawnAxis === 'y' ? (i - 0.5) * 120 : 0),
      z: 0, vz: 0, dash: null, evade: null, shock: 0, freeze: 0, blind: 0, shield: null, healing: null, burstLeft: 0, cooldown: 0.5,
      reload: null, ammo: {}, hurt: 0,
    });
    p.previousX = p.x; p.previousY = p.y;
    events.push({ type: 'respawn', playerId: p.id, x: p.x, y: p.y });
  });
}

function finish(match, winner, events, reason) {
  match.winner = winner;
  match.phase = 'result';
  match.projectiles = [];
  match.ranked.reason = reason;
  events.push({ type: 'result', winner, reason });
}

function updateTank(match, dt, events) {
  const r = match.ranked;
  const cfg = RANKED.tank;
  const tank = r.tank;
  // 공격팀이 탱크를 부수면(체력 0) 공격팀 승리
  if (tank.hp <= 0) { finish(match, r.attack, events, '탱크 파괴'); return; }
  // 수비팀이 탱크 둘레(radius) 안에 있으면 천천히 앞으로, 없으면 멈춤
  const near = match.players.some((p) => p.alive && p.team === r.defense && Math.hypot(p.x - tank.x, p.y - tank.y) <= cfg.radius);
  if (near !== r.moving) events.push({ type: near ? 'tank-go' : 'tank-stop', x: tank.x, y: tank.y });
  r.moving = near;
  if (near) {
    const step = cfg.speed * dt;
    // 앞을 가로막은 사람은 밀어낸다(탱크는 멈추지 않는다)
    tank.x = Math.min(r.goalX, tank.x + step);
    for (const p of match.players) {
      if (!p.alive || Math.abs(p.y - tank.y) > tank.h / 2 + p.radius || p.x < tank.x - tank.w / 2 - p.radius || p.x > tank.x + tank.w / 2 + p.radius) continue;
      p.x = tank.x + tank.w / 2 + p.radius + 1;
    }
  }
  if (tank.x >= r.goalX - 1e-6) { finish(match, r.defense, events, '탱크 도착'); return; }
  // 포탑: 가장 가까운 공격팀에게 유도 없는 미사일
  r.fireTimer -= dt;
  if (r.fireTimer <= 0) {
    r.fireTimer += cfg.interval;
    let target = null, best = cfg.range;
    for (const p of match.players) {
      if (!p.alive || p.team !== r.attack) continue;
      const d = Math.hypot(p.x - tank.x, p.y - tank.y);
      if (d < best) { best = d; target = p; }
    }
    if (target) {
      const a = Math.atan2(target.y - tank.y, target.x - tank.x);
      const x = tank.x + Math.cos(a) * 140, y = tank.y + Math.sin(a) * 90;
      match.projectiles.push({
        id: match.nextProjectileId++, ownerId: 'tank', team: r.defense, weapon: 'tank',
        x, y, previousX: x, previousY: y, startX: x, startY: y,
        vx: Math.cos(a) * cfg.missileSpeed, vy: Math.sin(a) * cfg.missileSpeed, z: 30, previousZ: 30,
        life: 2.2, damage: cfg.damage, splash: { ...cfg.splash }, connected: false,
      });
      events.push({ type: 'tank-fire', x: tank.x, y: tank.y });
    }
  }
  // 폭탄 줍기(공격팀만)·대포에 넣기. 숨겨진 폭탄은 공격팀이 sight 안으로 다가가야 찾은 것으로 친다(AI가 알게 됨)
  for (const p of match.players) {
    if (!p.alive || p.team !== r.attack) continue;
    for (const b of r.bombs) if (b.hidden && Math.hypot(p.x - b.x, p.y - b.y) <= cfg.sight) b.hidden = false;
    r.unsearched = r.unsearched.filter((sp) => Math.hypot(p.x - sp.x, p.y - sp.y) > cfg.sight * 0.6);
    r.bombs = r.bombs.filter((b) => {
      if (Math.hypot(p.x - b.x, p.y - b.y) > cfg.pickup + p.radius) return true;
      p.bombs = (p.bombs ?? 0) + 1;
      events.push({ type: 'bomb-get', playerId: p.id, x: b.x, y: b.y });
      return false;
    });
    if (p.bombs > 0 && Math.hypot(p.x - r.cannon.x, p.y - r.cannon.y) <= cfg.deposit) {
      r.cannon.bombs += p.bombs;
      events.push({ type: 'bomb-load', playerId: p.id, x: r.cannon.x, y: r.cannon.y, bombs: r.cannon.bombs, count: p.bombs });
      p.bombs = 0;
    }
  }
  if (r.cannon.bombs >= cfg.needed) {
    // 대포 발사: 탱크를 한 번에 부순다
    events.push({ type: 'cannon-fire', x1: r.cannon.x, y1: r.cannon.y, x2: tank.x, y2: tank.y });
    events.push({ type: 'explode', x: tank.x, y: tank.y, z: 0, radius: 320, weapon: 'tank' });
    tank.hp = 0;
    finish(match, r.attack, events, '대포로 탱크 파괴');
  }
}

function updateCapture(match, dt, events) {
  const r = match.ranked;
  const cfg = RANKED.capture;
  for (const m of r.markers) {
    if (m.captured) continue;
    const count = (team) => match.players.filter((p) => p.alive && p.team === team && Math.hypot(p.x - m.x, p.y - m.y) <= cfg.radius + p.radius).length;
    const atk = count(r.attack), def = count(r.defense);
    m.contested = atk > 0 && def > 0;
    if (atk > 0 && def === 0) m.gauge = Math.min(1, m.gauge + dt / cfg.fill);
    else if (atk === 0) m.gauge = Math.max(0, m.gauge - dt / cfg.decay);
    if (m.gauge >= 1 - 1e-9) {
      m.gauge = 1;
      m.captured = true;
      events.push({ type: 'marker-captured', marker: m.id, x: m.x, y: m.y });
    }
  }
  if (r.markers.filter((m) => m.captured).length >= cfg.win) { finish(match, r.attack, events, '마커 점령'); return; }
  r.timeLeft = Math.max(0, r.timeLeft - dt);
  if (r.timeLeft <= 0) finish(match, r.defense, events, '제한시간 종료');
}

// ── AI 목표 ──
/**
 * AI가 갈 곳 { x, y, r }(그 둘레 r 안 아무 데나) 또는 null(평소처럼 상대를 쫓음).
 * 탱크: 수비팀은 탱크 곁, 공격팀은 폭탄을 들었으면 대포, 아니면 가까운 폭탄(동료와 나눠서), 없으면 탱크 쪽 수비팀을 친다.
 * 점령전: 공격팀은 가장 가까운 남은 마커, 수비팀은 게이지가 가장 많이 찬(같으면 가까운) 남은 마커.
 */
export function rankedGoal(match, me) {
  const r = match.ranked;
  if (!r || r.kind === 'dagger') return null;
  const mates = match.players.filter((p) => p.team === me.team);
  const index = mates.indexOf(me);
  const dist = (o) => Math.hypot(o.x - me.x, o.y - me.y);
  const nearest = (list) => list.reduce((a, c) => (dist(c) < dist(a) ? c : a));
  if (r.kind === 'tank') {
    const tank = r.tank;
    if (me.team === r.defense) {
      // 수비팀: 첫째는 탱크 곁을 지켜 움직이게 하고, 둘째는 폭탄을 든 공격팀을 쫓거나 대포를 지킨다
      const carrier = match.players.find((p) => p.alive && p.team === r.attack && p.bombs > 0);
      if (index === 0 || !mates.some((p) => p !== me && p.alive)) return { x: tank.x + 60, y: tank.y + 190, r: 110 };
      if (carrier) return { x: carrier.x, y: carrier.y, r: 80 };
      return { x: r.cannon.x, y: r.cannon.y - 150, r: 220 };
    }
    if (me.bombs > 0) return { x: r.cannon.x, y: r.cannon.y, r: 60 };
    // 공격팀: 남은 폭탄을 나눠 줍고(가까운 것), 없으면 탱크 둘레의 수비팀을 친다(피해를 줘 폭탄을 얻음)
    const known = r.bombs.filter((b) => !b.hidden);
    const mine = known.filter((_, i) => i % mates.length === index);
    const list = mine.length ? mine : known;
    if (list.length) { const b = nearest(list); return { x: b.x, y: b.y, r: 20 }; }
    // 아직 못 찾은 숨겨진 폭탄: 뒤져 보지 않은 후보 자리를 돌아다닌다(동료와 나눠서)
    if (r.bombs.some((b) => b.hidden) && r.unsearched.length) {
      const spots = r.unsearched.filter((_, i) => i % mates.length === index);
      const sp = nearest(spots.length ? spots : r.unsearched);
      return { x: sp.x, y: sp.y, r: 40 };
    }
    return { x: tank.x + 450, y: tank.y + (index ? -260 : 260), r: 180 };
  }
  const left = r.markers.filter((m) => !m.captured);
  if (!left.length) return null;
  const near = (m, team) => match.players.filter((p) => p.alive && p.team === team && Math.hypot(p.x - m.x, p.y - m.y) <= RANKED.capture.radius * 1.6).length;
  let m;
  if (me.team === r.attack) {
    // 공격팀: 채우던 마커를 마저 채우고, 아니면 수비팀이 적고 가까운 마커로(동료와 갈라져 간다)
    const score = (c) => near(c, r.defense) * 900 - c.gauge * 1500 + dist(c) + (index && c === left[0] ? 300 : 0);
    m = left.reduce((a, c) => (score(c) < score(a) ? c : a));
  } else {
    // 수비팀: 공격팀이 채우고 있는 마커가 있으면 그리로, 아니면 맡은 마커(C·A·B 순)를 지킨다
    const threat = left.filter((c) => c.gauge > 0.02 || near(c, r.attack) > 0);
    const mine = left[(index === 0 ? left.length - 1 : index - 1) % left.length];
    m = threat.length ? threat.reduce((a, c) => (c.gauge > a.gauge ? c : a)) : mine;
  }
  return { x: m.x, y: m.y, r: RANKED.capture.radius * 0.6 };
}

/** 경기 결과 한 줄(결과 화면) */
export function rankedSummary(match) {
  const r = match.ranked;
  if (!r) return '';
  const role = (team) => (team === r.attack ? '공격팀' : '수비팀');
  const mode = RANKED_MODES[r.kind].name;
  return r.kind === 'dagger' ? `${mode}` : `${mode} · 우리 팀은 ${role('earth')}${r.reason ? ` · ${r.reason}` : ''}`;
}

/** 바닥 높이(맵에 숨긴 폭탄·마커를 그릴 때) */
export const floorAt = (match, x, y) => groundAt(match, x, y, 4000);

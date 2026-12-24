/**
 * 세우거나 남겨 두는 물건: 자동 포탑(터렛), 벽·바닥에 박힌 창, 연막.
 * match.turrets [{ id, team, ownerId, x, y, z, aim, pitch, hp, maxHp, alive, radius, cooldown, build }],
 * match.spears [{ id, team, ownerId, x, y, h(박힌 높이), aim, pitch, wall(벽에 박혔는지) }],
 * match.smokes [{ id, x, y, h, radius, spread, life, t }].
 */
import { WEAPONS, SHOT_HEIGHT, JUMP } from './config.js';
import { groundAt, lineBlocked } from './terrain.js';
import { ammoOf } from './ammo.js';

/** 탄·폭발·칼이 맞힐 수 있는 것 모두: 사람과 서 있는 터렛 */
export const targetsOf = (match) => (match.turrets?.length ? [...match.players, ...match.turrets] : match.players);

// ── 터렛 ──
const TURRET_RADIUS = 42;
/** 바라보는 쪽 바로 앞에 터렛을 세운다. 벽 속이나 턱 위라면 조금씩 당겨 놓는다 */
export function placeTurret(match, p, weapon, events) {
  const cfg = weapon.turret, z = p.z ?? 0;
  let x = p.x, y = p.y;
  for (const d of [150, 110, 70]) {
    const tx = p.x + Math.cos(p.aim) * d, ty = p.y + Math.sin(p.aim) * d;
    const B = match.bounds;
    if (B && (tx < B.minX || tx > B.maxX || ty < B.minY || ty > B.maxY)) continue;
    if (Math.abs(groundAt(match, tx, ty, z) - z) > JUMP.step + 60 || lineBlocked(match, p.x, p.y, z + 40, tx, ty, z + 40)) continue;
    x = tx; y = ty;
    break;
  }
  match.turrets ??= [];
  const id = `turret-${match.nextProjectileId++}`;
  match.turrets.push({
    id, turret: true, team: p.team, ownerId: p.id, x, y, previousX: x, previousY: y, z: groundAt(match, x, y, z), vz: 0, aim: p.aim, pitch: 0, scale: 0.7,
    hp: cfg.hp, maxHp: cfg.hp, alive: true, radius: TURRET_RADIUS, cooldown: cfg.build, build: cfg.build, hurt: 0, spin: 0, name: '터렛',
  });
  events.push({ type: 'fire', playerId: p.id, weapon: weapon.id });
  events.push({ type: 'turret-up', id, x, y });
}

/** 터렛 한 틱: 사거리 안에서 보이는 가장 가까운 적 쪽으로 돌아 쏜다. shoot(turret, aim, pitch)이 실제로 한 발을 만든다 */
export function updateTurrets(match, dt, events, shoot) {
  if (!match.turrets?.length) return;
  const cfg = WEAPONS.turret.turret;
  for (const t of match.turrets) {
    t.hurt = Math.max(0, t.hurt - dt);
    t.shock = Math.max(0, (t.shock ?? 0) - dt); t.freeze = Math.max(0, (t.freeze ?? 0) - dt);
    t.build = Math.max(0, t.build - dt);
    t.cooldown -= dt;
    if (t.hp <= 0) {
      t.alive = false;
      events.push({ type: 'turret-down', id: t.id, x: t.x, y: t.y, z: t.z });
      continue;
    }
    if (t.build > 0 || t.shock > 0 || match.phase !== 'playing') continue;
    let target = null, best = cfg.range;
    for (const q of targetsOf(match)) {
      if (!q.alive || q.team === t.team || q.entering || q.dash || q.npc) continue;
      const d = Math.hypot(q.x - t.x, q.y - t.y);
      if (d >= best || !canSee(match, t.x, t.y, t.z + 70, q.x, q.y, (q.z ?? 0) + 80)) continue;
      best = d; target = q;
    }
    if (!target) continue;
    const want = Math.atan2(target.y - t.y, target.x - t.x), diff = Math.atan2(Math.sin(want - t.aim), Math.cos(want - t.aim));
    t.aim += Math.max(-cfg.turn * dt, Math.min(cfg.turn * dt, diff));
    t.pitch = Math.atan2((target.z ?? 0) - t.z, Math.max(60, best));
    if (Math.abs(diff) > 0.12 || t.cooldown > 0) continue;
    t.cooldown = cfg.interval;
    shoot(t, t.aim, t.pitch);
    events.push({ type: 'turret-shot', id: t.id, x: t.x, y: t.y, h: t.z + 96, aim: t.aim });
  }
  match.turrets = match.turrets.filter((t) => t.alive);
}

// ── 연막 ──
export function spawnSmoke(match, b, x, y, events) {
  const s = { ...b.smoke, id: b.id, x, y, h: groundAt(match, x, y, (b.z ?? 0) + 200), t: 0 };
  (match.smokes ??= []).push(s);
  events.push({ type: 'smoke-cloud', x, y, h: s.h, radius: s.radius, life: s.life, spread: s.spread });
}
export function updateSmokes(match, dt) {
  if (!match.smokes?.length) return;
  for (const s of match.smokes) s.t += dt;
  match.smokes = match.smokes.filter((s) => s.t < s.life);
}
/** 시선이 연막을 지나가는지(연기 덩어리 가운데 쪽 0.8배 안을 스치면 가려진다) */
export function smokeBetween(match, x0, y0, x1, y1) {
  for (const s of match.smokes ?? []) {
    const r = s.radius * 0.8 * Math.min(1, s.t / Math.max(0.01, s.spread)) * (s.t > s.life - 1.5 ? 0.5 : 1);
    const dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1;
    const k = Math.max(0, Math.min(1, ((s.x - x0) * dx + (s.y - y0) * dy) / len));
    if (Math.hypot(x0 + dx * k - s.x, y0 + dy * k - s.y) < r) return true;
  }
  return false;
}
/** 벽에도 연막에도 가리지 않고 보이는지 */
export const canSee = (match, x0, y0, h0, x1, y1, h1) => !smokeBetween(match, x0, y0, x1, y1) && !lineBlocked(match, x0, y0, h0, x1, y1, h1);

// ── 박힌 창 ──
/** 벽에 박힌 창에서 디딜 수 있는 길이와 너비 */
export const SPEAR_REACH = 190, SPEAR_WIDE = 46;
const PICK_RANGE = 130;
/** 창이 닿은 자리에 박는다. 벽·엄폐물 옆면이면 벽에 박힌 창, 바닥·지붕이거나 사람을 맞혔으면 그 자리 바닥에 꽂힌 창 */
export function stickSpear(match, b, { x, y, z, wall, victim, cover }, events) {
  const side = !victim && ((wall && wall.axis !== 'h') || cover);
  const h = side ? z + SHOT_HEIGHT : groundAt(match, x, y, z + SHOT_HEIGHT);
  (match.spears ??= []).push({ id: b.id, team: b.team, ownerId: b.ownerId, x, y, h, aim: Math.atan2(b.vy, b.vx), wall: !!side, coverId: cover?.id ?? null });
  events.push({ type: 'spear-stick', x, y, h, wall: !!side });
}
/** 벽에 박힌 창 위의 높이(그 창 주인 팀에게만). 창 밑에 있으면 바닥이 아니다 */
export function spearTop(match, p) {
  let top = 0;
  for (const s of match.spears) {
    if (!s.wall || s.team !== p.team || (p.z ?? 0) < s.h - JUMP.step) continue;
    const dx = p.x - s.x, dy = p.y - s.y, along = -(dx * Math.cos(s.aim) + dy * Math.sin(s.aim)), side = Math.abs(-dx * Math.sin(s.aim) + dy * Math.cos(s.aim));
    if (along > -30 && along < SPEAR_REACH && side < SPEAR_WIDE) top = Math.max(top, s.h);
  }
  return top;
}
/** 창 줍기: 바닥의 창은 다가가면, 벽의 창은 장전키(byKey)를 누르면(AI는 알아서) 뽑는다. 자기 팀 창만 */
export function pickSpears(match, p, byKey, events) {
  const w = WEAPONS.spear;
  if (!p.alive || !(p.secondaries ?? [p.secondary]).includes('spear')) return;
  const got = match.spears.find((s) => s.team === p.team && Math.hypot(s.x - p.x, s.y - p.y) < (s.wall ? SPEAR_REACH + 40 : PICK_RANGE)
    && Math.abs(s.h - (p.z ?? 0)) < (s.wall ? 330 : 120) && (s.wall ? byKey || p.ai : true));
  const have = ammoOf(p, w);
  if (!got || have >= w.mag) return;
  match.spears = match.spears.filter((s) => s !== got);
  p.ammo ??= {};
  p.ammo.spear = Math.max(0, have) + 1;
  p.spearSpin = 0.6; // 주울 때 창을 빠르게 돌린다
  events.push({ type: 'spear-pick', playerId: p.id, x: p.x, y: p.y, left: p.ammo.spear });
}

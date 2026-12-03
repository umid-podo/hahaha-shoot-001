import { MORPH, FLIGHT, CHARACTERS } from './config.js';
import { groundAt } from './terrain.js';

/**
 * 강습 건쉽 변신(MORPH): 상대에게 준 피해가 MORPH.damage만큼 쌓일 때마다 MORPH.time초 동안 강습 건쉽으로 바뀐다.
 * 변신하는 동안 원래 모습·무기·체력은 p.morph.saved에 두었다가, 시간이 다 되거나 건쉽 체력이 다 깎이면 그대로 되돌린다
 * (건쉽이 맞은 피해는 원래 체력에 옮겨 가지 않는다). 공중에서 돌아오면 그 높이에서 떨어져 내려온다.
 */
const GUNSHIP_ID = 'assault-gunship';
/** 변신하는 동안 바뀌는 플레이어 값(되돌릴 때 이 값들을 그대로 돌려놓는다) */
const KEYS = ['primary', 'secondary', 'secondaries', 'weapon', 'slot', 'item', 'primaryOnly', 'noItem', 'flier', 'drone', 'jetpack',
  'radius', 'speed', 'maxHp', 'hp', 'scale', 'cooldown', 'cooldowns', 'reload', 'battery', 'shield'];

/** 이 플레이어가 변신할 수 있는지: 이미 나는 것(건쉽·비행기·공중전)·보스·스토리 적·전용 무기 캐릭터·연출 중인 요원은 안 된다 */
export function canMorph(match, p) {
  if (!p?.alive || p.morph || p.flier || p.plane || p.boss || p.scripted || p.entering || match.training) return false;
  // 전용 무기 하나만 쓰는 캐릭터(R-10·제작자·보스)는 변신하지 않는다
  if (p.primaryOnly) return false;
  if (match.story?.stage === 'sky' || match.ranked?.kind === 'dagger') return false;
  if (match.story && p.team !== 'earth') return false;
  return true;
}

/** 준 피해를 쌓는다. 다 차면 변신 준비(남는 피해는 다음 변신으로 넘어간다) */
export function addMorphDamage(match, p, dealt) {
  if (!(dealt > 0) || !p || p.morph || !canMorph(match, p)) return;
  p.morphMeter = (p.morphMeter ?? 0) + dealt;
  // 변신은 그 사람의 다음 틱 처음에 한다(쏘는 도중에 무기가 바뀌지 않게)
  if (p.morphMeter >= MORPH.damage) {
    p.morphMeter -= MORPH.damage;
    p.morphReady = true;
  }
}

/** 강습 건쉽으로 변신 */
export function startMorph(match, p, events) {
  const gs = CHARACTERS.find((c) => c.id === GUNSHIP_ID);
  if (!gs) return;
  const saved = Object.fromEntries(KEYS.map((k) => [k, p[k]]));
  p.morphReady = false;
  p.morph = { t: MORPH.time, total: MORPH.time, saved };
  const ground = groundAt(match, p.x, p.y, p.z ?? 0);
  Object.assign(p, {
    flier: true, drone: false, jetpack: null, primaryOnly: false, noItem: false, scale: gs.scale ?? 1,
    primary: gs.loadout.primary, weapon: gs.loadout.primary, secondaries: [...gs.loadout.secondaries], secondary: gs.loadout.secondaries[0],
    item: gs.item, slot: 'primary', radius: gs.radius, speed: gs.speed, maxHp: gs.maxHp, hp: gs.maxHp,
    cooldown: 0, cooldowns: {}, reload: null, shield: null, burstLeft: 0, charge: 0,
    z: Math.max(p.z ?? 0, ground + FLIGHT.minAlt + 60), vz: 0, jumpHold: 0, jumpCharge: 0, evade: null,
  });
  p.autoCooldown = 0;
  events.push({ type: 'morph', playerId: p.id, x: p.x, y: p.y, h: p.z });
}

/** 변신 풀기: 원래 모습·무기·체력으로 돌아온다 */
export function endMorph(p, events) {
  if (!p.morph) return;
  Object.assign(p, p.morph.saved);
  p.morph = null;
  p.vz = 0; p.burstLeft = 0; p.charge = 0; p.autoBurst = 0; p.itemBurst = 0;
  p.cooldown = Math.max(p.cooldown ?? 0, 0.3);
  events?.push({ type: 'unmorph', playerId: p.id, x: p.x, y: p.y, h: p.z ?? 0 });
}

/** 변신 시간 한 틱: 다 되면 돌아온다 */
export function updateMorph(p, dt, events) {
  if (!p.morph) return;
  p.morph.t -= dt;
  if (p.morph.t <= 1e-9) endMorph(p, events);
}

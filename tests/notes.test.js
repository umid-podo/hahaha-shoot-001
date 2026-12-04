// 손글씨 메모(2026-12) 개선: 강습 건쉽 변신·헤드샷·탄퍼짐·빛의 무기·총칼·개틀링 충전·무기 해금·뽑기 전설 무기
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, createInputs } from '../src/game/state.js';
import { step, spawnProjectile } from '../src/game/update.js';
import { createModStore, GACHA_CHANCE, GACHA_LEGENDS, LEGEND_PRICE, STARTER_COINS, needsUnlock, seededRng } from '../src/game/mods.js';
import {
  TICK, WEAPONS, RULES, MORPH, JET, PRIMARY_IDS, FREE_WEAPONS, UNLOCK_PRICE, CHARACTERS, SHOT_HEIGHT,
} from '../src/game/config.js';

const UP = -Math.PI / 2;
function playing(P1 = {}, P2 = {}) {
  const match = createMatch({ P1: { weapon: 'rifle', ...P1 }, P2: { weapon: 'pistol', ...P2 } }, 1);
  match.phase = 'playing';
  match.jetTimer = Infinity;
  match.covers = []; match.highs = [];
  const inputs = createInputs(match.players);
  const [a, b] = match.players;
  a.x = a.previousX = 300; b.x = b.previousX = 300;
  return { match, inputs, P1: a, P2: b };
}
function run(match, inputs, seconds) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += TICK) events.push(...step(match, inputs));
  return events;
}
/** 규칙 하나를 잠깐 바꿔 fn을 돌린다 */
function withRule(obj, key, value, fn) {
  const before = obj[key];
  obj[key] = value;
  try { return fn(); } finally { obj[key] = before; }
}
const noSpread = (fn) => withRule(RULES, 'spreadScale', 0, fn);

test('강습 건쉽 변신: 상대에게 피해를 100 줄 때마다 5초 동안 건쉽으로 바뀌었다가 원래 캐릭터·무기·체력으로 돌아온다', () => noSpread(() => {
  assert.deepEqual(MORPH, { damage: 100, time: 5 });
  assert.ok(CHARACTERS.find((c) => c.id === 'assault-gunship').hidden, '캐릭터 선택에는 없음');
  const { match, inputs, P1, P2 } = playing({ weapon: 'pistol' });
  P2.hp = P2.maxHp = 1e6;
  P1.hp = 321;
  // 권총 20 × 5발 = 100
  for (let i = 0; i < 5; i++) {
    spawnProjectile(match, P1, UP).y = P2.y + 60;
    step(match, inputs);
  }
  assert.ok(!P1.morph, '아직 이번 틱');
  const ev = step(match, inputs);
  assert.ok(ev.some((e) => e.type === 'morph' && e.playerId === 'P1'));
  assert.ok(P1.flier && P1.morph);
  assert.equal(P1.primary, 'gsrockets');
  assert.equal(P1.hp, 3000, '건쉽 체력');
  run(match, inputs, MORPH.time - 0.1);
  assert.ok(P1.morph, '5초 동안');
  const back = run(match, inputs, 0.2);
  assert.ok(back.some((e) => e.type === 'unmorph'));
  assert.ok(!P1.flier && !P1.morph);
  assert.equal(P1.primary, 'pistol');
  assert.equal(P1.hp, 321, '변신 전 체력으로');
  assert.equal(P1.maxHp, 1000, '온이름 체력 한도 그대로');
  run(match, inputs, 3);
  assert.equal(P1.z, 0, '공중에서 떨어져 내려옴');
}));

test('강습 건쉽 변신: 건쉽 체력이 다 깎이면 쓰러지지 않고 원래 모습으로 돌아오며, 변신 중 준 피해는 쌓이지 않는다', () => noSpread(() => {
  const { match, inputs, P1, P2 } = playing();
  P1.morphMeter = 99;
  P2.hp = P2.maxHp = 1e6;
  spawnProjectile(match, P1, UP).y = P2.y + 60;
  run(match, inputs, 2 * TICK);
  assert.ok(P1.morph);
  assert.equal(P1.morphMeter, 99 + WEAPONS.rifle.damage - 100);
  P1.hp = 5;
  spawnProjectile(match, P2, -UP).y = P1.y - 60;
  const ev = run(match, inputs, 0.1);
  assert.ok(P1.alive && !P1.morph, '쓰러지지 않고 돌아옴');
  assert.ok(ev.some((e) => e.type === 'unmorph'));
  assert.equal(P1.hp, 1000, '변신 전 체력');
  // 전용 무기 캐릭터(R-10·제작자)는 변신하지 않는다
  const r = playing({ characterId: 'r10' });
  r.P1.morphMeter = 1e5;
  spawnProjectile(r.match, r.P1, UP).y = r.P2.y + 60;
  run(r.match, r.inputs, 0.1);
  assert.ok(!r.P1.morph);
}));

test('헤드샷: 머리 높이를 맞히면 15 더, 저격총은 즉사. 몸통은 그대로', () => noSpread(() => {
  const head = (weapon) => {
    const { match, inputs, P1, P2 } = playing({ weapon });
    P1.pitch = 0;
    const b = spawnProjectile(match, P1, UP);
    b.y = b.previousY = P2.y + 60;
    // 조준점(탄 높이 + 눈과 총의 차이)이 상대 머리 높이
    b.z = b.previousZ = 150 - SHOT_HEIGHT - b.aimLift + 5;
    const ev = step(match, inputs);
    return { ev, P2 };
  };
  const r = head('rifle');
  assert.equal(r.P2.hp, 500 - WEAPONS.rifle.damage - 15);
  assert.ok(r.ev.some((e) => e.type === 'headshot'));
  const s = head('sniper');
  assert.equal(s.P2.alive, false, '저격총 헤드샷은 즉사');
  // 사람이 수평으로 쏘면(조준점이 가슴 높이) 몸통
  const { match, inputs, P1, P2 } = playing();
  spawnProjectile(match, P1, UP).y = P2.y + 60;
  const ev = step(match, inputs);
  assert.equal(P2.hp, 500 - WEAPONS.rifle.damage);
  assert.ok(!ev.some((e) => e.type === 'headshot'));
}));

test('탄퍼짐: 점사소총·쌍권총·저격총·RPG 빼고 모든 무기가 흩어지고, 탄퍼짐 정도(%)로 조절된다', () => {
  for (const id of ['burstrifle', 'dual', 'sniper', 'rpg']) assert.equal(WEAPONS[id].bloom, 0, `${id} 탄퍼짐 없음`);
  for (const id of PRIMARY_IDS.filter((w) => !['burstrifle', 'dual', 'sniper', 'rpg', 'baekya', 'bayonet', 'flamethrower'].includes(w))) {
    assert.ok(WEAPONS[id].bloom > 0, `${id} 탄퍼짐`);
  }
  const angles = (scale) => withRule(MORPH, 'damage', 1e9, () => withRule(RULES, 'spreadScale', scale, () => {
    const { match, inputs, P1 } = playing({ weapon: 'ak47' });
    inputs.P1.aim = UP; inputs.P1.aiming = true;
    const angles = [];
    // 탄속 무한(히트스캔)이라 탄이 지나간 빛줄기(tracer)의 방향으로 잰다
    for (let t = 0; t < 2; t += TICK) {
      for (const e of step(match, inputs)) if (e.type === 'tracer' && e.ownerId === P1.id) angles.push(Math.atan2(e.y2 - e.y1, e.x2 - e.x1) - UP);
    }
    return angles;
  }));
  const spreadOf = (a) => Math.max(...a) - Math.min(...a);
  assert.ok(spreadOf(angles(0)) < 1e-9, '0%면 똑바로');
  const normal = spreadOf(angles(100)), wide = spreadOf(angles(400));
  assert.ok(normal > 0.01 && normal <= (WEAPONS.ak47.bloom * Math.PI) / 180 + 1e-9, `100% ${normal}`);
  assert.ok(wide > normal * 2, '키우면 더 흩어짐');
});

test('기관단총은 쿨타임(과열) 없이 계속 쏘는 대신 탄퍼짐·반동이 심하고, 권총 연사 1.5배, 전투기 미사일 5', () => {
  assert.equal(WEAPONS.smg.heat, undefined);
  assert.ok(WEAPONS.smg.bloom > WEAPONS.rifle.bloom * 3 && WEAPONS.smg.recoil.kick > 0);
  assert.ok(Math.abs(WEAPONS.pistol.interval - 0.5 / 1.5) < 1e-9);
  assert.equal(JET.missile.damage, 5);
});

test('빛의 무기(백야·섬광성신): 닿은 자리에 노란 마법진, 0.2초 뒤 하늘에서 레이저가 내리꽂혀 50 피해', () => noSpread(() => {
  for (const id of ['baekya', 'seomgwang']) {
    const w = WEAPONS[id];
    assert.ok(w.legendary && w.gacha && w.light);
    assert.deepEqual(w.lightStrike, { delay: 0.2, damage: 50, radius: 70 });
  }
  assert.equal(WEAPONS.baekya.burst, WEAPONS.dual.burst, '백야는 쌍권총처럼');
  assert.equal(WEAPONS.seomgwang.interval, WEAPONS.rifle.interval, '섬광성신은 돌격소총처럼');
  const { match, inputs, P1, P2 } = playing({ weapon: 'seomgwang' });
  spawnProjectile(match, P1, UP, 'seomgwang').y = P2.y + 60;
  const ev = step(match, inputs);
  assert.ok(ev.some((e) => e.type === 'magic-circle'));
  assert.equal(P2.hp, 500 - 7, '총알만');
  const later = run(match, inputs, 0.2);
  assert.ok(later.some((e) => e.type === 'sky-laser'));
  assert.equal(P2.hp, 500 - 7 - 50, '하늘 레이저 50');
  // 빗나가 벽·바닥에 닿아도 그 자리에 마법진
  const m = playing({ weapon: 'baekya' });
  m.P2.x = m.P2.previousX = 1200;
  spawnProjectile(m.match, m.P1, UP, 'baekya');
  const evs = run(m.match, m.inputs, 1);
  assert.equal(evs.filter((e) => e.type === 'magic-circle').length, 0, '아무것에도 안 닿으면 없음');
}));

test('총칼: 꾹 누르고 있으면 칼날을 빠르게 휘둘러 가까운 적을 벤다(한 번 5 = 돌격소총 - 2)', () => {
  const w = WEAPONS.bayonet;
  assert.equal(w.damage, WEAPONS.rifle.damage - 2);
  assert.ok(PRIMARY_IDS.includes('bayonet'));
  const { match, inputs, P1, P2 } = playing({ weapon: 'bayonet' });
  P2.y = P2.previousY = P1.y - 150;
  inputs.P1.aim = UP; inputs.P1.aiming = true;
  const ev = run(match, inputs, 1);
  const swings = ev.filter((e) => e.type === 'slash' && e.playerId === 'P1').length;
  assert.ok(swings >= 7, `1초에 ${swings}번 휘두름`);
  assert.equal(P2.hp, 500 - swings * w.damage);
  P2.y = P2.previousY = P1.y - 600;
  const hp = P2.hp;
  run(match, inputs, 0.5);
  assert.equal(P2.hp, hp, '멀면 안 닿음');
});

test('새 주무기 7가지(총칼·산탄총·경기관총·지정사수소총·리볼버·기관권총)는 모두 쏘아 맞힌다', () => noSpread(() => {
  for (const id of ['pumpshotgun', 'lmg', 'dmr', 'revolver', 'machinepistol']) {
    assert.ok(PRIMARY_IDS.includes(id));
    const { match, inputs, P2 } = playing({ weapon: id });
    P2.y = P2.previousY = P2.y; // 600 거리
    inputs.P1.aim = UP; inputs.P1.aiming = true;
    run(match, inputs, 1);
    assert.ok(P2.hp < 500, `${id} 명중 ${500 - P2.hp}`);
  }
  assert.ok(WEAPONS.pumpshotgun.pellets > 1 && !WEAPONS.pumpshotgun.homing);
}));

test('저격총은 꾹 누르면 스코프로 확대(zoom), 떼면 쏜다', () => {
  assert.ok(WEAPONS.sniper.zoom > 1);
  assert.equal(WEAPONS.sniper.trigger, 'release');
  const { match, inputs, P1 } = playing({ weapon: 'sniper' });
  inputs.P1.aiming = true;
  assert.equal(run(match, inputs, 1).filter((e) => e.type === 'fire').length, 0, '누르는 동안은 조준만');
  assert.ok(P1.wasAiming, '확대해 보는 중');
  inputs.P1.aiming = false;
  assert.equal(step(match, inputs).filter((e) => e.type === 'fire').length, 1);
});

test('범위: 화염폭탄 불길 10배, 전기충격기 3배, 화염방사기 넓게, 강습 건쉽 미사일 유도는 약하게', () => {
  assert.equal(WEAPONS.firebomb.fire.radius, 2200);
  assert.equal(WEAPONS.stunlauncher.field.radius, 630);
  assert.ok(WEAPONS.flamethrower.flame.spread > 12);
  assert.ok(WEAPONS.gsmissile.homing.turnRate < 2 && WEAPONS.gsrockets.homing.turnRate < 6);
});

test('무기 해금: 전설·돌격소총·권총·점사소총 빼고는 10코인을 내야 쓸 수 있고, 처음 50코인, 전설 무기 150코인', () => {
  assert.equal(STARTER_COINS, 50);
  assert.equal(LEGEND_PRICE, 150);
  assert.equal(UNLOCK_PRICE, 10);
  assert.deepEqual(FREE_WEAPONS, ['rifle', 'pistol', 'burstrifle']);
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const store = createModStore(storage);
  assert.equal(store.coins, 50);
  for (const id of FREE_WEAPONS) assert.ok(store.ownsWeapon(id) && !needsUnlock(id));
  assert.ok(!store.ownsWeapon('dual') && !store.ownsWeapon('sniper') && !store.ownsWeapon('bayonet'));
  assert.ok(store.ownsWeapon('smg'), '보조무기는 그대로');
  assert.ok(!needsUnlock('energyrifle'), '전설 무기는 상점·뽑기로');
  assert.ok(store.unlockWeapon('sniper'));
  assert.equal(store.coins, 40);
  assert.ok(store.ownsWeapon('sniper'));
  assert.equal(store.unlockWeapon('sniper'), false, '이미 해금');
  assert.ok(createModStore(storage).ownsWeapon('sniper'), '저장됨');
  for (const id of ['dual', 'rpg', 'gatling', 'ak47']) store.unlockWeapon(id);
  assert.equal(store.coins, 0);
  assert.equal(store.unlockWeapon('lmg'), false, '코인이 모자람');
});

test('뽑기 전설 무기: 뽑기 한 번마다 0.3% 확률로 백야·섬광성신이 나오고(상점에서는 못 삼), 둘 다 있으면 더 안 나옴', () => {
  assert.equal(GACHA_CHANCE, 0.003);
  assert.deepEqual(GACHA_LEGENDS.map((g) => g.unlocks), ['baekya', 'seomgwang']);
  const mem = new Map();
  const store = createModStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  assert.equal(store.canBuy('gacha-baekya'), false);
  assert.ok(!store.ownsWeapon('baekya'));
  store.addCoins(1000);
  const never = store.draw(10, seededRng(3), () => 0.5);
  assert.equal(never.legends.length, 0, '0.3%보다 크면 안 나옴');
  const lucky = store.draw(10, seededRng(4), () => 0.001);
  assert.equal(lucky.length, 10, '파츠는 그대로');
  assert.equal(lucky.legends.length, 2, '없는 것만, 둘 다');
  assert.ok(store.ownsWeapon('baekya') && store.ownsWeapon('seomgwang'));
  assert.equal(store.draw(5, seededRng(5), () => 0).legends.length, 0);
  // 실제 확률: 많이 뽑으면 약 0.3%
  let hits = 0;
  const rng = seededRng(99);
  for (let i = 0; i < 200000; i++) if (rng() < GACHA_CHANCE) hits++;
  assert.ok(Math.abs(hits / 200000 - 0.003) < 0.0006);
});

test('점프: 늘 가장 높이(450), 이동 속도 초당 1000, 수류탄 폭발 범위 1200', async () => {
  const { JUMP, JUMP_PEAK, MAX_SPEED } = await import('../src/game/config.js');
  assert.ok(Math.abs(MAX_SPEED - 1000) < 1e-9);
  assert.equal(JUMP_PEAK, 450);
  assert.ok(Math.abs(JUMP.jump ** 2 / (2 * JUMP.gravity) - 450) < 1e-6);
  assert.equal(WEAPONS.grenade.splash.radius, 1200);
});

test('구급상자(전설 보조무기): 경기마다 1번, 붕대를 다 감으면 체력 200 회복(그동안 못 쏨)', async () => {
  const { LEGEND_SHOP } = await import('../src/game/mods.js');
  assert.ok(LEGEND_SHOP.some((g) => g.unlocks === 'medkit' && g.price === 150));
  assert.ok(WEAPONS.medkit.legendary && WEAPONS.medkit.heal.amount === 200 && WEAPONS.medkit.uses === 1);
  const { match, inputs, P1 } = playing({ secondaries: ['medkit'] });
  P1.hp = 100;
  inputs.P1.select = 'secondary'; step(match, inputs);
  run(match, inputs, 0.5);
  inputs.P1.aiming = true;
  const ev = run(match, inputs, 0.1);
  inputs.P1.aiming = false;
  assert.ok(ev.some((e) => e.type === 'bandage'));
  assert.ok(P1.healing, '붕대 감는 중');
  assert.equal(P1.hp, 100, '다 감기 전에는 그대로');
  const done = run(match, inputs, WEAPONS.medkit.heal.time);
  assert.ok(done.some((e) => e.type === 'heal'));
  assert.equal(P1.hp, 300);
  inputs.P1.aiming = true;
  const again = run(match, inputs, 3);
  assert.ok(!again.some((e) => e.type === 'bandage'), '1번만');
});

test('워프스톤(전설 보조무기): 던지면 포물선으로 날아가 떨어진 자리로 순간이동, 쿨타임 10초', () => {
  assert.ok(WEAPONS.warpstone.legendary && WEAPONS.warpstone.thrown && WEAPONS.warpstone.interval === 10);
  const { match, inputs, P1 } = playing({ secondaries: ['warpstone'] });
  inputs.P1.select = 'secondary'; step(match, inputs);
  run(match, inputs, 0.5);
  const y0 = P1.y;
  inputs.P1.aim = UP;
  inputs.P1.aiming = true; step(match, inputs); inputs.P1.aiming = false;
  const ev = run(match, inputs, 2);
  assert.ok(ev.some((e) => e.type === 'warp' && e.playerId === 'P1'));
  const want = Math.max(match.bounds.minY, y0 - WEAPONS.warpstone.range); // 이동 범위 끝이면 그 안으로
  assert.ok(Math.abs(P1.y - want) < 40, `${P1.y} vs ${want}`);
  assert.ok((P1.cooldowns.warpstone ?? 0) > 7, '쿨타임');
});

test('유탄 발사기 폭발 범위 2배', () => {
  assert.equal(WEAPONS.grenadelauncher.splash.radius, 220);
});

test('탄속 무한(히트스캔): RPG·화염방사기·에너지 RPG·유탄 발사기·전기충격기·수류탄·화염폭탄 빼고 모든 총은 쏜 틱에 바로 맞고 빛줄기를 남긴다', async () => {
  const { HITSCAN_SPEED } = await import('../src/game/config.js');
  for (const id of ['rpg', 'flamethrower', 'energyrpg', 'grenadelauncher', 'stunlauncher', 'grenade', 'firebomb']) assert.ok(!WEAPONS[id].hitscan, `${id} 날아감`);
  for (const id of ['rifle', 'pistol', 'dual', 'sniper', 'smg', 'shotgun', 'gatling', 'energyrifle', 'crossbow', 'throwknives', 'twinkatana', 'lmg', 'dmr', 'revolver', 'machinepistol', 'pumpshotgun', 'rknife']) {
    assert.ok(WEAPONS[id].hitscan && WEAPONS[id].speed === HITSCAN_SPEED, `${id} 히트스캔`);
  }
  noSpread(() => withRule(MORPH, 'damage', 1e9, () => {
    const { match, inputs, P2 } = playing({ weapon: 'sniper' });
    P2.y = P2.previousY = -3000; // 아주 멀리(경기장 밖 끝 쪽)
    match.bounds = { minX: -5000, maxX: 5000, minY: -5000, maxY: 5000 };
    match.wide = true;
    inputs.P1.aim = UP;
    inputs.P1.aiming = true; step(match, inputs); inputs.P1.aiming = false;
    const ev = step(match, inputs);
    assert.ok(ev.some((e) => e.type === 'hit' && e.victimId === 'P2'), '쏜 틱에 바로 맞음');
    const tr = ev.find((e) => e.type === 'tracer');
    assert.ok(tr && Math.abs(tr.y2 - P2.y) < 60, '맞은 자리까지 빛줄기');
    assert.equal(match.projectiles.length, 0, '날아가는 탄이 남지 않음');
  }));
});

test('바닥의 고저차: 스테이지 빈 바닥에 완만한 언덕이 있고, 걸어서 오르내린다(벽처럼 막지 않음)', async () => {
  const { buildExtras } = await import('../src/game/maps.js');
  const { groundAt } = await import('../src/game/terrain.js');
  for (const id of ['wide', 'fortress', 'cloud']) assert.ok(buildExtras(id).highs.filter((h) => h.hill).length >= 10, `${id} 언덕`);
  for (const kind of ['tank', 'capture', 'dagger']) {
    const { createRankedMatch } = await import('../src/game/ranked.js');
    assert.ok(createRankedMatch(kind, {}, { seed: 1 }).highs.some((h) => h.hill), `랭크전 ${kind} 언덕`);
  }
  const { match, inputs, P1 } = playing();
  const hill = { id: 'h', x: P1.x, y: P1.y - 400, w: 400, h: 400, height: 100, hill: true };
  match.highs = [hill];
  const y0 = P1.y;
  inputs.P1.moveY = -1;
  // 꼭대기(가운데 평평한 곳)까지 걸어 오른다
  for (let i = 0; i < 600 && P1.y > hill.y + 20; i++) step(match, inputs);
  assert.ok(Math.abs(P1.z - hill.height) < 2, `걸어서 꼭대기 ${P1.z}`);
  assert.ok(y0 - P1.y > 300, '막히지 않고 올라감');
  run(match, inputs, 0.8);
  assert.ok(P1.y < hill.y - hill.h / 2 && P1.z === 0, '반대편으로 걸어 내려감');
});

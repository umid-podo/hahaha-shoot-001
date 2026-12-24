import {
  ARENA_WIDTH, RAIL_Y, MIN_X, MAX_X, PRIMARY_IDS, SECONDARY_IDS, MUZZLE_OFFSET, COUNTDOWN, TURRET, TURRETS, CHARACTERS,
  MAX_SPEED as MAX_SPEED_BASE, SKY, SKY_ALT, TANK, SHIP, DRIVE, RULES, WEAPONS,
} from './config.js';
import { SLOTS, SKY_GUNSHIP, characterOf, createPlayer, createInput, createMatchWith, addStats, createRng, createCovers, between, widen } from './state.js';
import { applyMap } from './maps.js';
import { refillAmmo } from './ammo.js';
import { createAI, AI_CHARACTERS, DIFFICULTY } from './ai.js';

/**
 * 스토리 모드(싱글 플레이). 플레이어(P1, 지구방위팀) 혼자 ISB팀 요원들을 웨이브마다 상대한다. 스테이지는 두 개다.
 * 1스테이지 옥상: 1웨이브 요원 1명(돌격소총) → 2웨이브 헬리콥터에서 요원 2명 → 3웨이브 요원 3명
 *   → 중간보스: 전투기가 헬리콥터를 격추하고, 건쉽에서 스미스 요원(권총 + 보조무기 + 수류탄)이 내려온다.
 *   스미스 요원을 쓰러뜨리면 엔딩 컷씬(발차기로 건물 밖으로) 뒤 다음 스테이지로. 스테이지를 깰 때마다 체력 100% 회복.
 * 2스테이지 복도: 엘리베이터에서 요원이 나온다. 1웨이브 보통 요원 1명(무작위 무기) → 2웨이브 보통 돌격소총 2명
 *   → 3웨이브 보통 요원 4명(쌍권총·권총·권총·돌격소총) → 보스전: 천장을 부수고 R-10(레이저 캐논, 체력 600)이 나온다.
 *   R-10을 쓰러뜨리면 RPG 엔딩 컷씬 뒤 3스테이지로. 복도에는 전투기 대신 벽 포탑 2개가 플레이어를 쏜다(config.js TURRET).
 * 3스테이지 하늘(공중전): 라이트닝을 타고 건쉽과 싸우고, 보스 데스스타를 쓰러뜨리면 엔딩 컷씬 → 낙하산 컷씬으로 4스테이지로.
 * 4스테이지 도로: 비 내리는 밤 도시 도로에서 달리는 자동차 위에서 싸운다. ISB 요원도 차를 타고 뒤에서 따라붙고,
 *   전투기 대신 탱크(config.js TANK)가 가운데 차선을 지나가며 위아래로 포탄을 쏜다. 보스는 RPG 두 자루를 든 윌슨 요원(체력 800)으로,
 *   쓰러뜨리면 건 카타 → 엔딩 컷씬(윌슨 요원의 차가 미끄러져 폭발) 뒤, 자동차로 눈길의 구멍을 피해 달리는 대교 가는 길(drive)로.
 * 5스테이지 대교(손그림 기획서): 눈 내리는 대교. 요원들이 낙하산을 메고 다리 위에 멈춘 차 지붕에 내려앉는다(1웨이브 3명은
 *   쓰러질 때 저마다 한마디, 2웨이브 4명 중 마지막 요원은 건 카타 5번, 3웨이브 5명. 일반 요원은 모두 보통 난이도). 전투기 대신 다리 가운데가 벌어지며
 *   배(config.js SHIP)가 지나가 대포를 쏜다(명중 20, 폭발 8). 보스는 존슨 요원(체력 900, 보통): "내가 처리하지… 멍청이들…" 뒤
 *   1.5초마다 빨간 조준선을 따라 저격총 3발(체력 절반 아래면 5발). 쓰러뜨리면 건 카타 → 엔딩 컷씬(얼음에 미끄러져 강으로) 뒤 스토리 클리어.
 * 일반 요원의 무작위 주무기는 RPG·저격총·크로스보우을 뺀 주무기 중 하나. 스미스 요원 말고는 보조무기·수류탄을 쓰지 않는다.
 * 웨이브별 요원 체력·난이도·피해·탄속·이동 속도·히트박스와 요원마다의 주무기(R-10 빼고)는 스토리 설정(밸런스 칸)에서 바꾼다.
 * 2인 협동: P2도 지구방위팀으로 함께 싸운다(COOP_SLOT). 둘 다 쓰러지면 패배, 한 명이라도 서 있으면 계속한다.
 * AI 동료: 지구방위팀 AI를 MAX_ALLIES명까지 데려갈 수 있다(캐릭터·주무기를 직접 고르고, 동료는 주무기만 쓴다). 대신 동료 수만큼 일반 웨이브마다 보통 난이도의
 *   돌격소총 요원이 더 나온다(보스전 제외). 사람 주인공이 모두 쓰러지면 동료가 남아 있어도 패배.
 *   쓰러진 동료는 스테이지를 깰 때 체력 가득으로 다시 일어난다. 요원·포탑은 가까운 쪽 주인공을 노린다.
 */
// 새 주무기(3점사 소총·개틀링·AK-47·투척용 쌍수단검·총검·산탄총·경기관총·지정사수소총·리볼버·기관권총)는 요원 무작위 무기에 넣지 않는다
// (스토리 설정에서 요원마다 고를 수는 있다)
export const STORY_WEAPONS = PRIMARY_IDS.filter((id) => !['frostburst', 'rpg', 'sniper', 'crossbow', 'flamethrower', 'burstrifle', 'gatling', 'ak47', 'throwknives',
  'bayonet', 'pumpshotgun', 'wildcat', 'lmg', 'dmr', 'revolver', 'machinepistol'].includes(id) && !WEAPONS[id].legendary);
export const BOSS_NAME = '스미스 요원';
export const R10_NAME = 'R-10';
export const WILSON_NAME = '윌슨 요원';
export const JOHNSON_NAME = '존슨 요원';

export const STAGES = {
  rooftop: { num: 1, name: '옥상' },
  corridor: { num: 2, name: '복도' },
  sky: { num: 3, name: '하늘' },
  road: { num: 4, name: '도로' },
  bridge: { num: 5, name: '대교' },
};
/** 스테이지 순서와 각 스테이지 첫 웨이브 번호, 다음 스테이지(없으면 null) — 스테이지 건너뛰기·시작 스테이지 고르기용 */
export const STAGE_ORDER = Object.keys(STAGES);
export const stageStart = (stage) => WAVES.findIndex((w) => w.stage === stage);
export const nextStageOf = (stage) => STAGE_ORDER[STAGE_ORDER.indexOf(stage) + 1] ?? null;
export const DEATHSTAR_NAME = '데스스타';
export const GUNSHIP_NAME = '건쉽';

/**
 * 웨이브 구성. from: 'start'(경기 시작부터 서 있음)·'heli'(헬리콥터)·'gunship'(건쉽)·'elevator'(엘리베이터)·'ceiling'(천장을 부수고)
 *   ·'sky'(하늘에서 날아옴)·'car'(차를 타고 뒤에서 따라붙음)·'chute'(낙하산을 메고 다리 위 차 지붕에 내려앉음).
 * weapon 'random'은 STORY_WEAPONS 중 무작위. agents가 있으면 요원마다 { weapon, difficulty }(difficulty는 설정이 '기획대로'일 때).
 * agents의 line은 그 요원이 쓰러질 때의 한마디, kata는 그 요원과의 건 카타 대응 횟수(없으면 기본 3번).
 * boss: 'smith'(옥상)·'r10'(복도)·'deathstar'(하늘)·'wilson'(도로)·'johnson'(대교). fixed: 무기를 바꿀 수 없는 웨이브. end: 웨이브 마지막 요원을 쓰러뜨렸을 때의 장면(killcamShots).
 * killLine: 그 웨이브의 마지막이 아닌 요원을 쓰러뜨렸을 때 나오는 한마디(없으면 LAST_WORDS 중 무작위).
 */
export const WAVES = [
  { stage: 'rooftop', title: '1웨이브', count: 1, weapon: 'rifle', from: 'start', end: 'radio' },
  { stage: 'rooftop', title: '2웨이브', count: 2, weapon: 'random', from: 'heli', end: 'hero' },
  { stage: 'rooftop', title: '3웨이브', count: 3, weapon: 'random', from: 'heli', end: 'smith' },
  { stage: 'rooftop', title: '중간보스', count: 1, weapon: 'pistol', from: 'gunship', boss: 'smith' },
  { stage: 'corridor', title: '1웨이브', count: 1, weapon: 'random', from: 'elevator', end: 'corridor-call' },
  {
    stage: 'corridor', title: '2웨이브', from: 'elevator', end: 'eikk', killLine: '나 이제 승급인데!!!',
    agents: [{ weapon: 'rifle' }, { weapon: 'rifle' }],
  },
  {
    stage: 'corridor', title: '3웨이브', from: 'elevator', end: 'rumble',
    agents: ['dual', 'pistol', 'pistol', 'rifle'].map((weapon) => ({ weapon })),
  },
  { stage: 'corridor', title: '보스전', count: 1, from: 'ceiling', boss: 'r10' },
  // 3스테이지 하늘(공중전): ISB 요원 대신 건쉽이 날아온다(무기 고정). 보스는 거대 비행선 데스스타.
  { stage: 'sky', title: '1웨이브', count: 2, weapon: 'gunship', from: 'sky', fixed: true },
  { stage: 'sky', title: '2웨이브', count: 3, weapon: 'gunship', from: 'sky', fixed: true },
  { stage: 'sky', title: '3웨이브', count: 4, weapon: 'gunship', from: 'sky', fixed: true },
  { stage: 'sky', title: '보스전', count: 1, weapon: 'flak', from: 'sky', boss: 'deathstar', fixed: true },
  // 4스테이지 도로: 요원들이 차를 타고 뒤(왼쪽)에서 따라붙는다. 보스는 쌍 RPG를 쏘는 윌슨 요원.
  { stage: 'road', title: '1웨이브', count: 2, weapon: 'rifle', from: 'car', end: 'road-radio' },
  { stage: 'road', title: '2웨이브', count: 3, weapon: 'random', from: 'car', end: 'hero' },
  { stage: 'road', title: '3웨이브', count: 4, weapon: 'random', from: 'car', end: 'wilson' },
  { stage: 'road', title: '보스전', count: 1, weapon: 'dualrpg', from: 'car', boss: 'wilson', fixed: true },
  // 5스테이지 대교: 요원들이 낙하산을 메고 다리 위에 멈춘 차에 내려앉는다(무기는 스토리 설정에서). 보스는 저격총의 존슨 요원.
  {
    stage: 'bridge', title: '1웨이브', weapon: 'random', from: 'chute', end: 'bridge-radio',
    agents: ['눈 때문에… 조준이…', '낙하산… 괜히 멨어…', '추워… 집에 갈래…'].map((line) => ({ line })),
  },
  {
    stage: 'bridge', title: '2웨이브', weapon: 'random', from: 'chute', end: 'hero',
    agents: [{}, {}, {}, { kata: 5 }], // 마지막 요원은 건 카타 5번
  },
  { stage: 'bridge', title: '3웨이브', count: 5, weapon: 'random', from: 'chute', end: 'johnson-call' },
  { stage: 'bridge', title: '보스전', count: 1, weapon: 'jsniper', from: 'chute', boss: 'johnson', fixed: true },
].map((w) => ({ ...w, count: w.agents?.length ?? w.count }));

/** '복도 2웨이브' */
export const waveLabel = (i) => `${STAGES[WAVES[i].stage].name} ${WAVES[i].title}`;

/**
 * 연속 플레이 모드(스토리 모드 시작 칸에서 고름): 1스테이지 옥상만, 요원이 헬리콥터로 ENDLESS.count명씩 끝없이 온다(웨이브 무한).
 * 웨이브는 옥상 2웨이브(wave) 설정(체력·무기 등, 스토리 설정)을 쓰고 요원 수만 count명. 보스·다음 스테이지는 없다.
 * 웨이브를 깰 때마다 랭크 1레벨(1승리), reward웨이브마다(기본 1: 웨이브마다) 1코인(main.js가 바로 저장하므로 중간에 그만둬도 남음).
 */
export const ENDLESS = {
  // count: 웨이브마다 오는 요원 수 기본값(연속 플레이 설정에서 minCount~maxCount명으로 바꿀 수 있다)
  wave: 1, count: 3, minCount: 1, maxCount: 10, reward: 1,
  // 웨이브마다 요원이 강해진다(깬 웨이브 수 n만큼): 체력 ×(1 + hp·n), 피해 ×(1 + damage·n, 최대 damageMax배),
  // 이동 속도·탄속 ×(1 + speed·n, 최대 speedMax배). normalAt웨이브부터 적어도 보통, hardAt웨이브부터 어려움 난이도
  grow: { hp: 0.12, damage: 0.06, damageMax: 3, speed: 0.02, speedMax: 1.5, normalAt: 3, hardAt: 6 },
};
/**
 * 연속 플레이에서 고를 수 있는 스테이지(맵). map: 경기장, stage: 그 스테이지의 연출(복도 포탑·도로 탄크·대교 배)을 쓰면 그 스테이지.
 * 하늘(공중전)은 비행기끼리 싸우는 스테이지라 빠진다. 요원은 어느 스테이지든 헬리콥터로 온다.
 */
export const ENDLESS_MAPS = [
  { id: 'fortress', name: '옥상 · 고공 요새', info: '스토리 1스테이지 옥상' },
  { id: 'wide', name: '넓은 옥상', info: '계단식 탑·컨테이너·전망대' },
  { id: 'cloud', name: '구름 위 하얀 섬', info: '하얀 블록 탑·아치·공중 다리' },
  { id: 'corridor', name: '본부 대형 홀', info: '스토리 2스테이지 복도 · 벽 포탑', stage: 'corridor' },
  { id: 'road', name: '도로', info: '스토리 4스테이지 · 탱크·거대 트레일러', stage: 'road' },
  { id: 'bridge', name: '대교', info: '스토리 5스테이지 · 배·거대 주탑', stage: 'bridge' },
];
export const endlessMapOf = (id) => ENDLESS_MAPS.find((m) => m.id === id) ?? ENDLESS_MAPS[0];

/**
 * 연속 플레이 난이도(연속 플레이 설정에서 고름). ai: 요원 AI 난이도(null이면 스토리 설정 그대로), hp·damage: 요원 체력·피해 배율,
 * grow: 웨이브마다 강해지는 정도 배율, ramp: 웨이브가 쌓이면 AI 난이도를 보통·어려움으로 올리는지
 */
export const ENDLESS_DIFFICULTY = {
  easy: { name: '쉬움', info: '요원 AI 쉬움 · 체력·피해 70% · 천천히 강해짐', ai: 'easy', hp: 0.7, damage: 0.7, grow: 0.5, ramp: false },
  normal: { name: '보통', info: '기본 · 웨이브가 쌓이면 보통 → 어려움', ai: null, hp: 1, damage: 1, grow: 1, ramp: true },
  hard: { name: '어려움', info: '처음부터 AI 어려움 · 체력·피해 130% · 빨리 강해짐', ai: 'hard', hp: 1.3, damage: 1.3, grow: 1.5, ramp: true },
};
export const ENDLESS_DIFFICULTY_IDS = Object.keys(ENDLESS_DIFFICULTY);
export const endlessDifficultyOf = (id) => (ENDLESS_DIFFICULTY[id] ? id : 'normal');
/** 연속 플레이 요원 수를 범위 안의 정수로(잘못된 값이면 기본값) */
export const endlessCountOf = (n) => (Number.isFinite(Number(n)) && n !== null && n !== ''
  ? Math.min(ENDLESS.maxCount, Math.max(ENDLESS.minCount, Math.round(Number(n)))) : ENDLESS.count);
/** 연속 플레이에서 깬 웨이브 수 n일 때 요원 강화 배율 { hp, damage, speed, difficulty(최소 난이도 또는 null) }. level: 연속 플레이 난이도 */
/** 코인 보상 안내: '웨이브마다 1코인'(reward가 1) 또는 'N웨이브마다 1코인' */
export const endlessRewardText = () => (ENDLESS.reward === 1 ? '웨이브마다 1코인' : `${ENDLESS.reward}웨이브마다 1코인`);
export function endlessBoost(n, level = 'normal') {
  const g = ENDLESS.grow;
  const d = ENDLESS_DIFFICULTY[endlessDifficultyOf(level)];
  const k = n * d.grow;
  return {
    hp: (1 + g.hp * k) * d.hp,
    damage: Math.min(g.damageMax, 1 + g.damage * k) * d.damage,
    speed: Math.min(g.speedMax, 1 + g.speed * k),
    difficulty: d.ai === 'hard' ? 'hard' : !d.ramp ? null : n >= g.hardAt ? 'hard' : n >= g.normalAt ? 'normal' : null,
  };
}
/** 일반 요원이 들고 오는 보조무기(무작위 하나). 수류탄도 던진다 */
export const AGENT_SECONDARIES = ['smg', 'shotgun'];
/** 연속 플레이에서 지금(또는 다음에 올) 웨이브 번호(1부터) */
export const endlessWave = (story) => story.endless.cleared + 1;
export const endlessLabel = (story) => `연속 플레이 ${endlessWave(story)}웨이브`;
/** 스테이지 안에서 몇 번째 웨이브인지 { n, total } */
export function stageProgress(i) {
  const list = WAVES.filter((w) => w.stage === WAVES[i].stage);
  return { n: list.indexOf(WAVES[i]) + 1, total: list.length };
}
/** 화면에 보여 줄 웨이브: 싸우는 중이면 그 웨이브, 웨이브 사이(클리어·등장 연출)면 다음에 올 웨이브 */
export function currentWave(story) {
  return ['fight', 'drop'].includes(story.phase) ? story.wave : Math.min(story.wave + 1, WAVES.length - 1);
}

/** 요원 주무기로 고를 수 있는 값: 'random'(STORY_WEAPONS 중 무작위) 또는 주무기 id */
export const AGENT_WEAPON_CHOICES = ['random', ...PRIMARY_IDS.filter((id) => !WEAPONS[id].legendary)];
/** 웨이브 i 요원들의 기획 무기(요원마다 'random' 또는 주무기 id). R-10은 레이저 캐논 전용이라 없음([]). */
export const defaultWeapons = (i) => (WAVES[i].boss === 'r10' || WAVES[i].fixed ? []
  : Array.from({ length: WAVES[i].count }, (_, k) => WAVES[i].agents?.[k]?.weapon ?? WAVES[i].weapon));

/**
 * 웨이브별 요원 밸런스 기본값. damage·bulletSpeed·speed는 %, radius는 히트박스 반지름.
 * 일반 요원(보스가 아닌 웨이브)은 모두 보통 난이도가 기본이다.
 * secondary(스미스 요원만): 보조무기 id 또는 'random'(경기마다 무작위).
 * weapons: 요원마다의 주무기(AGENT_WEAPON_CHOICES). R-10은 빈 목록.
 */
export function defaultStory() {
  const agent = (hp, difficulty = 'normal') => ({ hp, difficulty, damage: 100, bulletSpeed: 100, speed: 100, radius: 30 });
  const waves = [
    agent(500), agent(300), agent(200), { ...agent(800), secondary: 'random' },
    agent(500), agent(300), agent(200), { ...agent(600), radius: 48 },
    // 하늘: 건쉽(히트박스 46), 데스스타(체력 3000, 히트박스 130)
    { ...agent(250), radius: 46 }, { ...agent(300), radius: 46 }, { ...agent(350), radius: 46 },
    { ...agent(3000), radius: 130 },
    // 도로: 보스 윌슨 요원 체력 800
    agent(300), agent(250), agent(200), agent(800),
    // 대교: 보스 존슨 요원 체력 900
    agent(200), agent(250), agent(200), agent(900),
  ];
  // gunkata: 요원·보스를 쓰러뜨릴 때 건 카타 모드를 하는지(끄면 바로 처치 컷씬·엔딩 컷씬)
  return { gunkata: true, waves: waves.map((w, i) => ({ ...w, weapons: defaultWeapons(i) })) };
}

/** 예전 기본값: 저장값이 이 값이면 바뀐 새 기본값을 쓴다(웨이브 번호 → { 칸: 예전 기본값 }). 데스스타 체력 10000 → 3000 */
const OLD_DEFAULTS = { 11: { hp: 10000 } };
/** 예전 난이도 기본값(쉬움·기획대로). 저장값이 이 값이면 새 기본값(보통)을 쓴다 */
const OLD_DIFFICULTY = { 5: 'mixed', 6: 'easy', 8: 'easy', 16: 'easy', 17: 'mixed', 18: 'easy' };

/**
 * 저장된 값을 기본값 위에 덮고, 범위·선택지 밖의 값은 기본값으로 되돌린다.
 * base: 덮을 바탕(기본은 defaultStory(), '내 기본값'을 저장해 두었으면 그것).
 */
export function normalizeStory(saved, base = null) {
  const story = base ? normalizeStory(base) : defaultStory();
  if (typeof saved?.gunkata === 'boolean') story.gunkata = saved.gunkata;
  const waves = Array.isArray(saved?.waves) ? saved.waves : [];
  story.waves.forEach((def, i) => {
    const w = waves[i] ?? {};
    const mixable = defaultStory().waves[i].difficulty === 'mixed';
    for (const key of Object.keys(STORY_FIELDS)) {
      const f = STORY_FIELDS[key];
      const v = Number(w[key]);
      if (v === OLD_DEFAULTS[i]?.[key]) continue;
      if (w[key] !== undefined && w[key] !== '' && Number.isFinite(v)) def[key] = Math.min(f.max, Math.max(f.min, Math.round(v)));
    }
    if (w.difficulty === OLD_DIFFICULTY[i]) { /* 예전 기본값 → 새 기본값 */ }
    else if (DIFFICULTY[w.difficulty] || (mixable && w.difficulty === 'mixed')) def.difficulty = w.difficulty;
    if ('secondary' in def && (w.secondary === 'random' || SECONDARY_IDS.includes(w.secondary))) def.secondary = w.secondary;
    if (Array.isArray(w.weapons)) {
      def.weapons = def.weapons.map((d, k) => (AGENT_WEAPON_CHOICES.includes(w.weapons[k]) ? w.weapons[k] : d));
    }
  });
  return story;
}

/** 스토리 설정 화면의 숫자 칸(웨이브마다 같은 칸). */
export const STORY_FIELDS = {
  hp: { label: '체력', min: 1, max: 99999, step: 10, unit: '' },
  damage: { label: '피해', min: 0, max: 1000, step: 10, unit: '%' },
  bulletSpeed: { label: '탄속', min: 25, max: 300, step: 5, unit: '%' },
  speed: { label: '이동 속도', min: 20, max: 300, step: 5, unit: '%' },
  radius: { label: '히트박스 반지름', min: 5, max: 150, step: 1, unit: '' },
};

// 연출 시간·속도
const CLEAR_TIME = 1.6;        // 웨이브 클리어 후 쓰러진 요원을 보여 주는 시간
const BANNER_TIME = 2.4;
const CARRIER_SPEED = 520;     // 헬리콥터·건쉽 비행 속도(초당)
export const CARRIER_Y = 190;  // 헬리콥터가 떠 있는 높이(ISB 레일 아래 하늘)
const DROP_TIME = 1.1;         // 요원 한 명이 줄을 타고 내려오는 시간
const DROP_GAP = 0.45;         // 여러 명이 내려올 때 사이 간격
const DROP_SPREAD = 150;       // 요원끼리 떨어져 내리는 거리
const STRIKE_JET_SPEED = 1100;
const STRIKE_MISSILE_SPEED = 1500;
const FALL_TIME = 1.4;         // 격추된 헬리콥터가 떨어지는 시간
const GUNSHIP_DELAY = 0.8;     // 격추 뒤 건쉽이 나타나기까지
const OFF = 320;               // 화면 밖 대기 거리
// 복도: 엘리베이터(위쪽 벽 가운데)와 천장
export const ELEVATOR = { x: ARENA_WIDTH / 2, y: 34, w: 170 };
const ELEVATOR_OPEN_TIME = 0.6; // 문이 다 열리거나 닫히는 시간
const WALK_TIME = 1.0;          // 엘리베이터에서 걸어 나와 자기 자리까지
const WALK_GAP = 0.35;
export const CEILING_X = ARENA_WIDTH / 2 + 260; // R-10이 천장을 부수고 떨어지는 자리
export const CRACK_TIME = 1.2;  // 천장이 흔들리다 부서지기까지
const LAND_TIME = 0.7;          // R-10이 떨어져 내려앉는 시간
const TURRET_MUZZLE = 44;
const SKY_ARRIVE = 1.0;         // 하늘·도로·대교: 경고 뒤 적이 오기 시작할 때까지
const DRIVE_TIME = 1.4;         // 도로: 요원의 차가 뒤에서 달려와 자리 잡는 시간
const CAR_OFF = 240;            // 도로: 요원의 차가 출발하는 화면 밖 거리
const CHUTE_TIME = 1.6;         // 대교: 요원이 낙하산을 타고 내려와 차 지붕에 내려앉는 시간
const CHUTE_FROM_Y = -40;       // 대교: 낙하산이 나타나는 높이(화면 위 끝, 위에서 보니 덮개가 보이게)
const TURRET_SHELL_LIFE = 4;

const ISB = SLOTS.find((s) => s.team === 'isb');
/** 2인 협동의 두 번째 주인공 자리: P2(키보드·두 번째 컨트롤러·오른쪽 조작 패널)지만 지구방위팀이다. 기본은 피자럭스 돌격소총. */
export const COOP_SLOT = { id: 'P2', team: 'earth', characterId: 'earth-pizza', weapon: 'rifle' };
const COOP_GAP = 170; // 2인 협동에서 두 주인공이 서는 간격(가운데에서 양옆으로)

/** 지구방위팀(주인공·AI 동료) count명이 서는 x: 가운데를 기준으로 COOP_GAP 간격(사람이 많으면 좁힌다) */
function heroXs(count) {
  const gap = Math.min(COOP_GAP * 2, (MAX_X - MIN_X - 200) / Math.max(1, count - 1));
  return Array.from({ length: count }, (_, i) => ARENA_WIDTH / 2 + (i - (count - 1) / 2) * gap);
}

/** 데려갈 수 있는 AI 동료 수(0~MAX_ALLIES). 동료 1명마다 일반 웨이브에 보통 돌격소총 요원 1명이 더 나온다. */
export const MAX_ALLIES = 3;
export const ALLY_IDS = ['A1', 'A2', 'A3'];
const ALLY_DIFFICULTY = 'normal';
/** 덤으로 나오는 요원: 보통 난이도, 돌격소총 */
export const EXTRA_AGENT = { weapon: 'rifle', difficulty: 'normal' };
/** 그림 속 무기가 정해지지 않은 지구방위팀 캐릭터의 동료 무기 */
const ALLY_WEAPON = { 'earth-arrow': 'dual', 'earth-pizza': 'rifle' };
const ALLY_POOL = ['earth-pizza', 'codename-x', 'codename-v', 'codename-r', 'sirius-k', 'earth-arrow'];
export const allyCount = (n) => Math.min(MAX_ALLIES, Math.max(0, Math.floor(Number(n)) || 0));

/** 캐릭터의 기본 동료 무기: 전용 무기 > 그림 속 무기 > ALLY_WEAPON > 돌격소총 */
export function allyWeaponOf(characterId) {
  const c = CHARACTERS.find((ch) => ch.id === characterId);
  return c?.weapon ?? c?.pictured ?? ALLY_WEAPON[characterId] ?? 'rifle';
}

/** 동료 count명의 기본 선택: 사람이 고른 캐릭터와 겹치지 않게 지구방위팀 캐릭터를 차례로, 무기는 그림 속 무기 */
export function allyPicks(count, taken = []) {
  const pool = ALLY_POOL.filter((id) => !taken.includes(id)).concat(ALLY_POOL.filter((id) => taken.includes(id)));
  return Array.from({ length: allyCount(count) }, (_, i) => {
    const characterId = pool[i % pool.length];
    return { characterId, weapon: allyWeaponOf(characterId) };
  });
}

/**
 * 직접 고른 동료 선택 검사: 선택 화면에 보이는 캐릭터만, 무기는 주무기 목록(전용 무기 캐릭터는 그 무기).
 * 모자라거나 잘못된 칸은 allyPicks 기본값으로 채워 MAX_ALLIES칸을 돌려준다.
 */
export function normalizeAllyPicks(list) {
  const defaults = allyPicks(MAX_ALLIES);
  return defaults.map((def, i) => {
    const p = Array.isArray(list) ? list[i] : null;
    const c = CHARACTERS.find((ch) => ch.id === p?.characterId && !ch.hidden);
    if (!c) return def;
    const weapon = c.weapon ?? (PRIMARY_IDS.includes(p.weapon) ? p.weapon : allyWeaponOf(c.id));
    return { characterId: c.id, weapon };
  });
}

/**
 * 스토리 모드 경기. playerPick은 플레이어(P1) 선택, settings는 defaultStory() 모양.
 * 1웨이브 요원은 경기 시작부터 서 있다. resume({ wave, hp, hp2 })을 주면 저장한 웨이브가 오는 장면부터 그 체력으로 이어 한다
 * (hp2 0이면 P2는 쓰러진 채로, 다음 스테이지에서 일어난다). partnerPick을 주면 2인 협동: P2가 지구방위팀으로 함께 싸운다.
 * allies: 데려갈 AI 동료 — 수(0~MAX_ALLIES, 캐릭터는 자동) 또는 직접 고른 [{ characterId, weapon }] 목록.
 * 동료는 체력 가득으로 시작하고 주무기만 쓰며(보조무기·수류탄 없음) AI(match.story.allyBrains)가 조작한다.
 */
export function createStoryMatch(playerPick, settings = defaultStory(), seed = Date.now(), resume = null, partnerPick = null, allies = 0, { endless = false, endlessMap = 'fortress', endlessDifficulty = 'normal', endlessCount = ENDLESS.count } = {}) {
  const picks = [playerPick, ...(partnerPick ? [partnerPick] : [])];
  const team = Array.isArray(allies)
    ? normalizeAllyPicks(allies).slice(0, allyCount(allies.length))
    : allyPicks(allies, picks.map((p) => p.characterId));
  const xs = heroXs(picks.length + team.length);
  const player = createPlayer(SLOTS[0], { ...playerPick, x: xs[0] });
  const heroes = partnerPick ? [player, createPlayer(COOP_SLOT, { ...partnerPick, x: xs[1] })] : [player];
  const allyPlayers = team.map((pick, i) => createPlayer(
    { id: ALLY_IDS[i], team: 'earth', characterId: pick.characterId, weapon: pick.weapon },
    { ...pick, ai: true, primaryOnly: true, x: xs[heroes.length + i] },
  ));
  const match = createMatchWith([...heroes, ...allyPlayers], seed);
  const rng = createRng(seed ^ 0x5eed);
  const start = Math.min(WAVES.length - 1, Math.max(0, Math.floor(Number(resume?.wave)) || 0));
  match.story = {
    stage: 'rooftop', wave: 0, phase: 'fight', timer: 0, settings: normalizeStory(settings), rng,
    brains: [], roster: [], nextId: 1, allies: allyPlayers.length, allyPicks: team,
    // AI 동료의 두뇌는 웨이브·스테이지가 바뀌어도 남는다(요원 두뇌 brains와 따로 둔다)
    allyBrains: allyPlayers.map((p) => createAI(p.id, ALLY_DIFFICULTY, Math.floor(rng() * 2 ** 32))),
    carrier: null, jet: null, missile: null, elevator: null, ceiling: null, turrets: null,
    banner: banner(waveLabel(0), waveInfo(0, settings, allyPlayers.length)),
    started: start > 0, coop: heroes.length > 1,
  };
  if (resume) {
    // 저장한 체력. 0이면 쓰러진 채로 이어 한다(둘 중 한 명은 서 있다).
    heroes.forEach((p, i) => {
      const hp = Number(i === 0 ? resume.hp : resume.hp2);
      if (!Number.isFinite(hp)) return;
      p.savedHp = Math.max(0, Math.round(hp)); // 공중전에서 강습 건쉽(체력이 더 큼)을 타고 저장했으면 그 체력으로 이어 한다
      p.hp = Math.min(p.maxHp, p.savedHp);
      if (p.hp === 0) p.alive = false;
    });
  }
  // 1스테이지 옥상은 2인 대결의 넓은 맵만큼 넓은 '고공 요새'(매우 높은 고지대 2개·다리·오르막길·점프 패드·긴 다리)
  if (WAVES[start].stage === 'rooftop' && !endless) widen(match, 'fortress');
  if (endless) {
    // 연속 플레이 스테이지: 옥상류(고공 요새·넓은 옥상·구름 위 하얀 섬)는 옥상 연출 그대로 맵만, 복도·도로·대교는 그 스테이지 그대로
    const pickMap = endlessMapOf(endlessMap);
    if (pickMap.stage === 'corridor') setupCorridor(match);
    else if (pickMap.stage === 'road') setupRoad(match, { heal: false });
    else if (pickMap.stage === 'bridge') setupBridge(match, { heal: false });
    else widen(match, pickMap.id);
    match.story.endlessMap = pickMap.id;
    // 연속 플레이: 헬리콥터가 요원 count명씩 끝없이 데려온다. cleared: 깬 웨이브 수, rewards: 받은 보상 수, difficulty: 연속 플레이 난이도
    const level = endlessDifficultyOf(endlessDifficulty);
    const count = endlessCountOf(endlessCount);
    match.story.endless = { cleared: 0, rewards: 0, difficulty: level, count };
    Object.assign(match.story, { wave: ENDLESS.wave, phase: 'clear', timer: CLEAR_TIME / 2, started: false });
    match.story.banner = banner(`연속 플레이 모드 · ${pickMap.name}`, `난이도 ${ENDLESS_DIFFICULTY[level].name} · 요원 ${count}명씩 · 웨이브마다 체력 완전 회복 · ${endlessRewardText()}`);
    return match;
  }
  if (start === 0) {
    spawnWave(match, {}, 0); // 입력 칸은 경기를 시작할 때 createInputs(match.players)로 만든다
    return match;
  }
  // 이어하기: 바로 앞 웨이브를 깬 직후처럼 시작해, 저장한 웨이브의 요원이 오는 장면부터
  if (WAVES[start].stage === 'corridor') setupCorridor(match);
  if (WAVES[start].stage === 'sky') setupSky(match, { heal: false });
  if (WAVES[start].stage === 'road') setupRoad(match, { heal: false });
  if (WAVES[start].stage === 'bridge') setupBridge(match, { heal: false });
  Object.assign(match.story, { wave: start - 1, phase: 'clear', timer: CLEAR_TIME / 2 });
  // skip: 스테이지 건너뛰기·시작 스테이지 고르기로 그 스테이지 처음부터(체력 가득)
  const stage = STAGES[WAVES[start].stage];
  match.story.banner = resume.skip ? banner(`${stage.num}스테이지 · ${stage.name}`, '스테이지 건너뛰기')
    : banner('이어하기', `${waveLabel(start)}부터`);
  return match;
}

/** 이 웨이브에 AI 동료 수만큼 더 나오는 요원 수(보스전은 없음) */
export const extraAgents = (index, allies) => (WAVES[index].boss ? 0 : allyCount(allies));

/** 웨이브 안내 문구: '요원 2명 · 체력 300' (동료가 있으면 '요원 2명 + 추가 1명') */
export function waveInfo(index, settings, allies = 0) {
  const wave = WAVES[index];
  const hp = normalizeStory(settings).waves[index].hp;
  return `${waveWho(wave, extraAgents(index, allies))} · 체력 ${hp}`;
}

/** 웨이브에 나오는 적 이름: '요원 2명', '건쉽 3대', '스미스 요원'… extra는 AI 동료 때문에 더 나오는 적 수 */
export function waveWho(wave, extra = 0) {
  const names = { smith: BOSS_NAME, r10: R10_NAME, deathstar: DEATHSTAR_NAME, wilson: WILSON_NAME, johnson: JOHNSON_NAME };
  if (wave.boss) return names[wave.boss];
  const sky = wave.stage === 'sky';
  const unit = sky ? `${GUNSHIP_NAME} ${wave.count}대` : `요원 ${wave.count}명`;
  return extra ? `${unit} + 추가 ${extra}${sky ? '대' : '명'}` : unit;
}

function banner(text, sub = '') {
  return { text, sub, t: 0, duration: BANNER_TIME };
}

const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];

/** 웨이브 index의 요원들을 만든다. 헬리콥터·건쉽·엘리베이터·천장으로 오는 웨이브는 차례로 들어온다(entering). */
function spawnWave(match, inputs, index) {
  const story = match.story;
  const wave = WAVES[index];
  const cfg = story.settings.waves[index];
  const center = wave.from === 'ceiling' ? CEILING_X : wave.from === 'elevator' ? ELEVATOR.x
    : ['sky', 'car', 'chute'].includes(wave.from) ? ARENA_WIDTH / 2 : story.carrier?.x ?? ARENA_WIDTH / 2;
  const sky = wave.from === 'sky', deathstar = wave.boss === 'deathstar';
  // AI 동료 수만큼 쉬움 돌격소총 요원이 웨이브 끝에 덧붙는다(보스전 제외)
  const total = (story.endless ? story.endless.count ?? ENDLESS.count : wave.count) + extraAgents(index, story.allies);
  const spread = total > 4 ? Math.min(DROP_SPREAD, (MAX_X - MIN_X) / (total - 1)) : DROP_SPREAD;
  const base = story.endless ? story.endless.count ?? ENDLESS.count : wave.count;
  // 연속 플레이: 깬 웨이브 수만큼 요원이 강해진다(연속 플레이 난이도에 따라)
  const boost = story.endless ? endlessBoost(story.endless.cleared, story.endless.difficulty) : null;
  for (let i = 0; i < total; i++) {
    const extra = i >= base;
    const spec = extra ? EXTRA_AGENT : wave.agents?.[i] ?? {};
    const x = Math.min(MAX_X, Math.max(MIN_X, center + (i - (total - 1) / 2) * spread));
    // 스토리 설정에서 요원마다 고른 주무기(없으면 기획 무기). R-10은 레이저 캐논 고정. 덤 요원은 돌격소총.
    const kind = extra ? EXTRA_AGENT.weapon : cfg.weapons?.[i] ?? spec.weapon ?? wave.weapon;
    const weapon = kind === 'random' ? pick(story.rng, STORY_WEAPONS) : kind;
    const id = wave.boss ? 'BOSS' : `E${story.nextId++}`;
    const smith = wave.boss === 'smith', r10 = wave.boss === 'r10', wilson = wave.boss === 'wilson', johnson = wave.boss === 'johnson';
    // 일반 요원(보스·하늘의 건쉽이 아닌): 보조무기(기관단총·샷건 중 하나)와 수류탄도 쓴다
    const normal = !wave.boss && !sky;
    const p = createPlayer({ ...ISB, id }, {
      ai: true, x, weapon,
      // 스미스 요원은 권총을 든 요원 1 그림을 크게, R-10은 드론 그림을 크게 그린다. 하늘에서는 요원 대신 건쉽·데스스타.
      characterId: deathstar ? 'deathstar' : sky ? 'gunship' : smith ? 'isb-agent-1' : r10 ? 'r10' : wilson ? 'wilson'
        : johnson ? 'johnson' : pick(story.rng, AI_CHARACTERS),
      name: deathstar ? DEATHSTAR_NAME : sky ? GUNSHIP_NAME : smith ? BOSS_NAME : r10 ? R10_NAME : wilson ? WILSON_NAME
        : johnson ? JOHNSON_NAME : undefined,
      // 일반 요원과 스미스 요원은 보조무기·수류탄을 쓴다(R-10·윌슨·존슨·건쉽은 전용 무기만)
      primaryOnly: !smith && !normal, endless: true, boss: !!wave.boss, scale: smith || wilson || johnson ? 1.2 : r10 ? 1.6 : undefined,
      secondary: smith ? (cfg.secondary === 'random' ? pick(story.rng, SECONDARY_IDS.filter((id) => !WEAPONS[id].legendary)) : cfg.secondary)
        : normal ? pick(story.rng, AGENT_SECONDARIES) : undefined,
      maxHp: Math.round(cfg.hp * (boost?.hp ?? 1)), radius: cfg.radius, bulletSpeedScale: (cfg.bulletSpeed / 100) * (boost?.speed ?? 1),
      damageScale: (cfg.damage / 100) * (boost?.damage ?? 1), speedScale: (cfg.speed / 100) * (boost?.speed ?? 1),
    });
    if (wave.from === 'heli' || wave.from === 'gunship') {
      p.entering = { kind: 'rope', t: -i * DROP_GAP, duration: DROP_TIME, fromY: CARRIER_Y };
      p.y = CARRIER_Y;
    } else if (wave.from === 'elevator') {
      // 엘리베이터 안에서 차례로 걸어 나와 자기 자리로
      p.entering = { kind: 'walk', t: -i * WALK_GAP, duration: WALK_TIME, fromX: ELEVATOR.x, fromY: ELEVATOR.y, toX: x };
      p.x = p.previousX = ELEVATOR.x;
      p.y = ELEVATOR.y;
    } else if (wave.from === 'ceiling') {
      // 천장에서 떨어진다: 처음엔 카메라 가까이(크게) 있다가 바닥(레일)에 내려앉는다
      p.entering = { kind: 'fall', t: 0, duration: LAND_TIME };
    } else if (sky) {
      // 화면 위 밖에서 차례로 날아 들어온다(데스스타는 천천히)
      const from = deathstar ? -260 : -160;
      p.entering = { kind: 'fly', t: -i * DROP_GAP, duration: deathstar ? 2.6 : SKY.enemyFlyIn, fromY: from };
      p.y = from;
    } else if (wave.from === 'car') {
      // 도로: 요원을 태운 차가 뒤(왼쪽 화면 밖)에서 차례로 달려와 자기 자리에 붙는다
      p.entering = { kind: 'drive', t: -i * DROP_GAP, duration: DRIVE_TIME, fromX: -CAR_OFF, toX: x };
      p.x = p.previousX = -CAR_OFF;
    } else if (wave.from === 'chute') {
      // 대교: 낙하산을 메고 화면 위 밖에서 차례로 내려와 다리 위에 멈춘 자기 차(carX) 지붕에 내려앉는다
      p.entering = { kind: 'chute', t: -i * DROP_GAP, duration: CHUTE_TIME, fromY: CHUTE_FROM_Y };
      p.y = CHUTE_FROM_Y;
      p.carX = x;
    }
    // 하늘: 모두 같은 시작 고도에서. 적 건쉽은 과냉각(보조무기)과 유도 없는 미사일 3연발(아이템)도 쓴다
    if (sky) {
      p.z = SKY_ALT.start; p.vz = 0;
      if (!deathstar) Object.assign(p, { primaryOnly: false, secondary: 'overcool', secondaries: ['overcool'], item: 'gsmissile3' });
    }
    // 존슨 요원은 일반 사격 대신 조준선 저격을 story.js가 쏜다(updateJohnsonSniper)
    if (johnson) { p.scripted = true; story.sniper = null; }
    // 쓰러질 때 하는 한마디(기획서의 요원마다 대사)
    if (spec.line) p.lastWords = spec.line;
    match.players.push(p);
    inputs[id] = createInput(p);
    addStats(match, p);
    let difficulty = extra ? EXTRA_AGENT.difficulty : cfg.difficulty === 'mixed' ? spec.difficulty ?? 'normal' : cfg.difficulty;
    // 연속 플레이 난이도 쉬움·어려움은 요원 AI 난이도를 그것으로 정하고, 보통은 웨이브가 쌓이면 적어도 보통, 더 쌓이면 어려움
    const level = story.endless ? ENDLESS_DIFFICULTY[endlessDifficultyOf(story.endless.difficulty)] : null;
    if (level?.ai) difficulty = level.ai;
    const rankOf = { easy: 0, normal: 1, hard: 2 };
    if (boost?.difficulty && rankOf[boost.difficulty] > (rankOf[difficulty] ?? 1)) difficulty = boost.difficulty;
    if (spec.kata) p.kataGoal = spec.kata;
    story.brains.push(createAI(id, difficulty, Math.floor(story.rng() * 2 ** 32)));
    story.roster.push(p);
  }
}

/** 웨이브를 깨면 서 있는 지구방위팀(주인공·AI 동료)의 체력을 가득 채운다(쓰러진 동료는 스테이지를 깰 때 일어난다) */
function healHeroes(match, events, { revive = false } = {}) {
  for (const p of heroes(match)) {
    if (!p.alive && !revive) continue;
    if (p.alive && p.hp >= p.maxHp) continue;
    if (!p.alive) Object.assign(p, { alive: true, hurt: 0, shock: 0, freeze: 0, blind: 0 });
    p.hp = p.maxHp;
    events.push({ type: 'heal', playerId: p.id });
  }
}

/** 남은 웨이브가 있어 ISB팀이 전멸해도 경기를 끝내지 않아야 하는지 */
export function holdsResult(match) {
  return !!match.story && match.story.wave < WAVES.length - 1;
}

const enemies = (match) => match.players.filter((p) => p.team === 'isb');
/** 지구방위팀 전원(사람 주인공 + AI 동료) */
const heroes = (match) => match.players.filter((p) => p.team === 'earth');
/** 사람이 조작하는 주인공(P1, 2인 협동이면 P2). AI 동료는 빠진다. */
export const humanHeroes = (match) => heroes(match).filter((p) => !p.ai);
/** 장면에 나올 주인공(사람): 살아 있는 주인공 중 prefer(예: 요원을 쓰러뜨린 쪽)가 있으면 그쪽, 없으면 먼저 오는 쪽 */
function heroOf(match, preferId = null) {
  const list = humanHeroes(match);
  const alive = list.filter((p) => p.alive);
  return alive.find((p) => p.id === preferId) ?? alive[0] ?? list[0];
}
/** victim을 쓰러뜨린 주인공 id(포탑·전투기 등이면 null) */
const killerOf = (match, victim) => match.stats?.[victim.id]?.killedBy?.ownerId ?? null;

/** 복도 스테이지 준비: 엘리베이터·포탑, 새 엄폐물. 전투기는 나오지 않는다. */
function setupCorridor(match) {
  const story = match.story;
  story.stage = 'corridor';
  story.elevator = { open: 0, target: 0 };
  story.turrets = TURRETS.map((t) => ({ ...t, aim: t.dir > 0 ? 0 : Math.PI, fireTimer: 0 }));
  story.turretTimer = TURRET.firstDelay;
  story.turretFiring = false;
  match.covers = createCovers(heroes(match));
  // 복도는 본부의 거대한 홀(원래 복도 둘레에 거대한 구조물·통로·점프 패드, 높은 천장)
  applyMap(match, 'corridor');
  match.jet = null;
  match.jetTimer = Infinity;
}

/**
 * 3스테이지 하늘(공중전) 준비: 엄폐물·포탑·엘리베이터는 없고, 지구방위팀 전원(사람·AI 동료)이 전용기 라이트닝을 탄다.
 * 주무기는 라이트닝 기관포, 보조무기는 과냉각, 아이템은 미사일로 바뀌고 체력은 가득 찬다(AI 동료는 주무기만).
 */
function setupSky(match, { heal = true } = {}) {
  const story = match.story;
  story.stage = 'sky';
  match.highs = [];
  Object.assign(story, { elevator: null, turrets: null, ceiling: null, carrier: null, jet: null, missile: null });
  match.covers = [];
  // 넓은 하늘(떠 있는 방공 기구가 탄을 막는다)
  applyMap(match, 'sky');
  match.jet = null;
  match.jetTimer = Infinity;
  const list = heroes(match);
  const xs = heroXs(list.length);
  // 강습 건쉽은 라이트닝 대신 그대로 건쉽을 타고 싸운다(자기 무기 그대로, 하늘 높이는 다른 비행기와 같게)
  list.forEach((p, i) => {
    if (!p.flier) return;
    Object.assign(p, {
      plane: false, slot: 'primary', weapon: p.primary, shield: null, z: SKY_ALT.start, vz: 0, hurt: 0, dash: null, evade: null,
      ...(heal ? { hp: p.maxHp, alive: true } : {}),
      x: xs[i], previousX: xs[i], y: RAIL_Y.earth,
      cooldown: 0, cooldowns: {}, burstLeft: 0, grenadeCooldown: 0, heat: 0, overheat: 0, boost: 0, sinceShot: Infinity,
    });
  });
  // 땅에서 쓰던 무기·모습은 4스테이지(도로)에서 되돌리려고 남겨 둔다
  for (const p of list) {
    if (p.flier) continue;
    p.ground ??= {
      primary: p.primary, secondary: p.secondary, secondaries: p.secondaries, weapon: p.primary, item: p.item, primaryOnly: p.primaryOnly,
      flier: p.flier, noItem: p.noItem, radius: p.radius,
      drone: p.drone, jetpack: p.jetpack, scale: p.scale, speed: p.speed, maxHp: p.maxHp,
    };
  }
  // 공중전 기체로 강습 건쉽을 고른 사람(사지 않아도 됨): 라이트닝 대신 강습 건쉽을 타고 싸운다(4스테이지에서 원래 캐릭터로 돌아감)
  list.forEach((p, i) => {
    if (p.flier || p.ai || p.skyCraft !== SKY_GUNSHIP) return;
    const gs = characterOf(SKY_GUNSHIP);
    const hp = heal ? gs.maxHp : Math.min(gs.maxHp, p.savedHp ?? p.hp);
    delete p.savedHp;
    Object.assign(p, {
      plane: false, flier: true, noItem: false, primaryOnly: false, drone: false, jetpack: null, scale: gs.scale ?? 1,
      primary: gs.loadout.primary, weapon: gs.loadout.primary, secondaries: [...gs.loadout.secondaries], secondary: gs.loadout.secondaries[0],
      item: gs.item, slot: 'primary', radius: gs.radius, speed: gs.speed, maxHp: gs.maxHp, hp, alive: heal ? true : p.alive && hp > 0,
      shield: null, z: SKY_ALT.start, vz: 0, hurt: 0, dash: null, evade: null,
      x: xs[i], previousX: xs[i], y: RAIL_Y.earth,
      cooldown: 0, cooldowns: {}, burstLeft: 0, grenadeCooldown: 0, heat: 0, overheat: 0, boost: 0, sinceShot: Infinity, battery: 0,
    });
  });
  list.forEach((p, i) => !p.flier && Object.assign(p, {
    plane: true, primary: 'lightning', weapon: 'lightning', secondary: 'overcool', secondaries: ['overcool'], item: 'missile', slot: 'primary', shield: null,
    flier: false, noItem: false, z: SKY_ALT.start, vz: 0, radius: Math.min(p.radius, 46),
    primaryOnly: !!p.ai, drone: false, jetpack: null, scale: 1,
    speed: MAX_SPEED_BASE * SKY.planeSpeed, hurt: 0, dash: null, evade: null,
    // 이어하기(heal: false)는 저장한 체력·쓰러짐을 그대로 둔다
    ...(heal ? { hp: p.maxHp, alive: true } : {}),
    x: xs[i], previousX: xs[i], y: RAIL_Y.earth,
    cooldown: 0, cooldowns: {}, burstLeft: 0, grenadeCooldown: 0, heat: 0, overheat: 0, boost: 0, sinceShot: Infinity, battery: 0,
  }));
}

/**
 * 4스테이지 도로 준비: 비 내리는 밤 도시 도로. 지구방위팀 전원이 라이트닝에서 내려 자기 차 위에 선다(땅에서 쓰던 무기로 돌아감).
 * 새 엄폐물(도로 위 다른 차들)이 생기고, 전투기 대신 탱크가 나온다(첫 등장은 TANK.firstDelay초 뒤).
 */
function setupRoad(match, { heal = true } = {}) {
  const story = match.story;
  story.stage = 'road';
  match.highs = [];
  Object.assign(story, { elevator: null, turrets: null, ceiling: null, carrier: null, jet: null, missile: null });
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  match.jet = null;
  match.jetTimer = between(match.rng, TANK.firstDelay);
  const list = heroes(match);
  const xs = heroXs(list.length);
  list.forEach((p, i) => {
    if (p.ground) Object.assign(p, p.ground);
    delete p.ground;
    p.hp = Math.min(p.hp, p.maxHp); // 공중전에서만 탄 강습 건쉽(체력 3000)에서 내리면 원래 체력 한도로
    Object.assign(p, {
      plane: false, item: p.flier ? p.item : 'grenade', slot: 'primary', ...(p.flier ? {} : { z: 0, vz: 0 }), hurt: 0, dash: null, evade: null,
      ...(heal ? { hp: p.maxHp, alive: true } : {}),
      x: xs[i], previousX: xs[i], y: RAIL_Y.earth,
      cooldown: 0, cooldowns: {}, burstLeft: 0, grenadeCooldown: 0, heat: 0, overheat: 0, boost: 0, sinceShot: Infinity,
      battery: WEAPONS[p.primary].battery?.shots ?? 0,
    });
  });
  match.covers = createCovers(list);
  // 넓은 도로(함께 달리는 거대한 트레일러·화물차 위로 뛰어오를 수 있다)
  applyMap(match, 'road');
}

/**
 * 5스테이지 대교 준비: 눈 내리는 밤의 대교. 지구방위팀 전원이 다리 위에 멈춘 자기 차(carX) 앞에 서고, 엄폐물은 팀 진영 두 개
 * (가운데는 다리가 벌어지는 자리라 없음). 전투기 대신 배(SHIP)가 나오고, 배가 오기 SHIP.openTime초 전부터 다리 가운데가 벌어진다.
 * 대교 가는 길(drive)에서 깎인 체력은 그대로 이어진다(heal: false). 이어하기·건너뛰기는 저장한 체력·가득.
 */
function setupBridge(match, { heal = true } = {}) {
  const story = match.story;
  story.stage = 'bridge';
  match.highs = [];
  Object.assign(story, {
    elevator: null, turrets: null, ceiling: null, carrier: null, jet: null, missile: null, bridge: { open: 0 }, sniper: null,
  });
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  match.jet = null;
  match.jetTimer = between(match.rng, SHIP.firstDelay);
  const list = heroes(match);
  const xs = heroXs(list.length);
  list.forEach((p, i) => {
    if (p.ground) Object.assign(p, p.ground);
    delete p.ground;
    p.hp = Math.min(p.hp, p.maxHp); // 공중전에서만 탄 강습 건쉽(체력 3000)에서 내리면 원래 체력 한도로
    Object.assign(p, {
      plane: false, item: p.flier ? p.item : 'grenade', slot: 'primary', ...(p.flier ? {} : { z: 0, vz: 0 }), hurt: 0, dash: null, evade: null,
      ...(heal ? { hp: p.maxHp, alive: true } : {}),
      x: xs[i], previousX: xs[i], y: RAIL_Y.earth, carX: xs[i],
      cooldown: 0, cooldowns: {}, burstLeft: 0, grenadeCooldown: 0, heat: 0, overheat: 0, boost: 0, sinceShot: Infinity,
      battery: WEAPONS[p.primary].battery?.shots ?? 0,
    });
  });
  match.covers = createCovers(list).filter((c) => c.id !== 'center');
  // 거대한 대교(주탑·멈춘 버스·고가 통로·오르막길)
  applyMap(match, 'bridge');
}

/** 대교 가운데: 배가 지나가는 동안(곧 올 때부터) 벌어지고, 지나가면 닫힌다. open은 0(닫힘)~1(활짝). */
function moveBridge(match, dt) {
  const b = match.story.bridge;
  const want = match.jet?.kind === 'ship' || match.jetTimer <= SHIP.openTime ? 1 : 0;
  const step = dt / SHIP.openTime;
  b.open = want ? Math.min(1, b.open + step) : Math.max(0, b.open - step);
}

/**
 * 존슨 요원의 저격: 보스전에서 싸우는 동안 WEAPONS.jsniper.interval초마다 쏜다. 쏘기 volley.aim초 전에 가장 가까운 주인공 쪽으로
 * 빨간 조준선 volley.count개(체력이 절반 아래면 volley.rage개)를 volley.spread도 간격 부채꼴로 긋고, 그동안 존슨 요원은 멈춰 선다.
 * 시간이 되면 조준선을 따라 한꺼번에 쏜다(엄폐물에 막힘). 피해·탄속은 보스전 설정의 피해(%)·탄속(%)을 따른다.
 */
function updateJohnsonSniper(match, dt, events) {
  const story = match.story;
  const boss = match.players.find((p) => p.characterId === 'johnson' && p.alive && !p.entering);
  if (!boss || story.phase !== 'fight') {
    if (story.sniper) story.sniper.lines = null;
    if (boss) boss.rooted = false;
    return;
  }
  const w = WEAPONS.jsniper;
  const s = (story.sniper ??= { timer: w.interval, lines: null, rage: false });
  if (!s.rage && boss.hp <= boss.maxHp / 2) {
    s.rage = true;
    story.banner = banner(`${JOHNSON_NAME} 분노!`, `저격총이 ${w.volley.rage}발로!`);
    events.push({ type: 'alarm', boss: true });
  }
  s.timer -= dt;
  if (!s.lines && s.timer <= w.volley.aim) {
    let target = null, best = Infinity;
    for (const p of heroes(match)) {
      const d = Math.hypot(p.x - boss.x, p.y - boss.y);
      if (p.alive && d < best) { best = d; target = p; }
    }
    if (target) {
      const n = Math.max(1, Math.round(s.rage ? w.volley.rage : w.volley.count));
      const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
      const angles = Array.from({ length: n }, (_, i) => aim + ((i - (n - 1) / 2) * w.volley.spread * Math.PI) / 180);
      s.lines = { x: boss.x, y: boss.y, angles, t: 0 };
      events.push({ type: 'sniper-aim', count: n });
    }
  }
  if (s.lines) s.lines.t += dt;
  boss.rooted = !!s.lines; // 조준하는 동안은 멈춰 선다
  if (s.timer > 0) return;
  s.timer += w.interval;
  const lines = s.lines;
  s.lines = null;
  boss.rooted = false;
  if (!lines) return;
  const speed = w.speed * (boss.bulletSpeedScale ?? 1);
  const damage = Math.round(w.damage * (boss.damageScale ?? 1));
  for (const a of lines.angles) {
    const x = lines.x + Math.cos(a) * MUZZLE_OFFSET, y = lines.y + Math.sin(a) * MUZZLE_OFFSET;
    match.projectiles.push({
      id: match.nextProjectileId++, ownerId: boss.id, team: 'isb', weapon: w.id,
      x, y, previousX: x, previousY: y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: RULES.bulletLife, damage, connected: false,
    });
  }
  const stats = match.stats?.[boss.id];
  if (stats) (stats.weapons[w.id] ??= { shots: 0, hits: 0, damage: 0, coverDamage: 0 }).shots += lines.angles.length;
  events.push({ type: 'fire', playerId: boss.id, weapon: w.id });
}

/**
 * 스테이지 클리어(계단 컷씬 중 화면이 어두워졌을 때): 체력 100% 회복(2인 협동에서 쓰러진 동료도 일어남), 경기장을 복도로 바꾼다.
 * 쓰러진 스미스 요원은 치우고(결과 화면용으로 roster에는 남는다), 컷씬이 끝나면 카운트다운 뒤 복도 1웨이브 요원이 엘리베이터로 온다.
 */
function moveToCorridor(match, events) {
  const story = match.story;
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  const list = heroes(match);
  const xs = heroXs(list.length);
  list.forEach((hero, i) => {
    Object.assign(hero, {
      hp: hero.maxHp, alive: true, hurt: 0, x: xs[i], previousX: xs[i], y: RAIL_Y.earth, previousY: RAIL_Y.earth, dash: null,
      z: 0, vz: 0, evade: null, shock: 0, freeze: 0,
      cooldown: 0, cooldowns: {}, burstLeft: 0, grenadeCooldown: 0, heat: 0, overheat: 0, sinceShot: Infinity,
    });
  });
  setupCorridor(match);
  Object.assign(story, { carrier: null, jet: null, missile: null, phase: 'clear', timer: 0 });
  events.push({ type: 'stage', stage: 'corridor' }, ...list.map((hero) => ({ type: 'heal', playerId: hero.id })));
}

/** 헬리콥터·건쉽이 오른쪽 화면 밖에서 날아온다. 요원·보스가 오므로 경고음(배경음악이 작아짐)을 울린다. */
function callCarrier(story, kind, events) {
  events.push({ type: 'alarm', boss: kind === 'gunship' });
  story.carrier = { kind, x: ARENA_WIDTH + OFF, y: CARRIER_Y, targetX: ARENA_WIDTH / 2, state: 'in', t: 0, angle: 0 };
  story.phase = 'arrive';
}

/** 다음 웨이브 요원을 부른다: 헬리콥터, 엘리베이터 문 열기, 또는 천장 흔들기 */
function callNext(story, next, events) {
  const { from, boss } = WAVES[next];
  story.phase = 'arrive';
  if (from === 'elevator') {
    events.push({ type: 'alarm', boss: false }, { type: 'elevator' });
    story.elevator.target = 1;
  } else if (from === 'ceiling') {
    events.push({ type: 'alarm', boss: true }, { type: 'rumble' });
    story.ceiling = { x: CEILING_X, y: RAIL_Y.isb, t: 0 };
    story.banner = banner('경고!', '천장이 무너진다!');
  } else if (from === 'sky' || from === 'car' || from === 'chute') {
    events.push({ type: 'alarm', boss: !!boss });
    story.timer = 0;
    if (from === 'car') story.banner = banner('경고!', boss ? `${WILSON_NAME}의 차가 따라붙는다!` : 'ISB 추격 차량 접근!');
    else if (from === 'chute') story.banner = banner('경고!', boss ? `${JOHNSON_NAME}이 내려온다!` : 'ISB 공수 요원 강하!');
    else if (boss) story.banner = banner('경고!', `거대 비행선 ${DEATHSTAR_NAME} 접근!`);
  } else {
    callCarrier(story, 'heli', events);
    if (boss) story.banner = banner('경고!', '헬리콥터 접근 중');
  }
}

function moveCarrier(story, dt) {
  const c = story.carrier;
  if (!c) return;
  c.t += dt;
  if (c.state === 'in') {
    c.x = Math.max(c.targetX, c.x - CARRIER_SPEED * dt);
    if (c.x === c.targetX) c.state = 'hover';
  } else if (c.state === 'out') {
    c.x -= CARRIER_SPEED * dt;
    if (c.x < -OFF) story.carrier = null;
  } else if (c.state === 'down') {
    // 격추: 빙글빙글 돌며 떨어진다
    c.fall += dt;
    c.x += 140 * dt;
    c.y += 90 * dt;
    c.angle += 7 * dt;
    if (c.fall >= FALL_TIME) story.carrier = null;
  }
}

/** 엘리베이터 문: open이 target(0 닫힘·1 열림) 쪽으로 움직인다. 천장: 흔들리는 시간을 센다. */
function moveCorridor(story, dt) {
  const e = story.elevator;
  if (e) {
    const step = dt / ELEVATOR_OPEN_TIME;
    e.open = e.target > e.open ? Math.min(e.target, e.open + step) : Math.max(e.target, e.open - step);
  }
  if (story.ceiling) story.ceiling.t += dt;
}

/** 보스전 직전: 전투기가 왼쪽에서 날아와 헬리콥터에 미사일을 쏴 격추한다. */
function moveStrike(story, dt, events) {
  const { jet, missile, carrier } = story;
  if (jet) {
    jet.x += STRIKE_JET_SPEED * dt;
    if (!jet.fired && carrier && jet.x >= carrier.x - 560) {
      jet.fired = true;
      story.missile = { x: jet.x + 70, y: jet.y };
      events.push({ type: 'jet-fire', x: jet.x, y: jet.y });
    }
    if (jet.x > ARENA_WIDTH + OFF) story.jet = null;
  }
  if (missile) {
    missile.x += STRIKE_MISSILE_SPEED * dt;
    if (carrier && carrier.state !== 'down' && missile.x >= carrier.x - 40) {
      story.missile = null;
      carrier.state = 'down';
      carrier.fall = 0;
      events.push({ type: 'explode', x: carrier.x, y: carrier.y, radius: 170 });
      events.push({ type: 'heli-down' });
      story.banner = banner('헬리콥터 격추!', '무언가 다가온다…');
    }
  }
}

/** 들어오는 중인 요원(줄 타기·엘리베이터에서 걸어 나오기·천장에서 떨어지기)을 움직인다. */
function moveEntering(match, dt, events) {
  for (const p of enemies(match)) {
    const e = p.entering;
    if (!e) continue;
    e.t += dt;
    const k = Math.max(0, Math.min(1, e.t / e.duration));
    const railY = RAIL_Y[p.team];
    if (e.kind === 'walk') {
      // 먼저 엘리베이터 밖으로(아래로) 나온 뒤 옆으로 걸어 자기 자리로
      p.y = e.fromY + (railY - e.fromY) * Math.min(1, k / 0.35);
      const side = Math.max(0, (k - 0.35) / 0.65);
      p.x = e.fromX + (e.toX - e.fromX) * side;
    } else if (e.kind === 'rope') {
      p.y = e.fromY + (railY - e.fromY) * k;
    } else if (e.kind === 'fly') {
      p.y = e.fromY + (railY - e.fromY) * (1 - (1 - k) ** 2); // 날아와 속도를 줄이며 자리 잡는다
    } else if (e.kind === 'drive') {
      p.x = e.fromX + (e.toX - e.fromX) * (1 - (1 - Math.max(0, k)) ** 2); // 달려와 속도를 줄이며 자리 잡는다
    } else if (e.kind === 'chute') {
      p.y = e.fromY + (railY - e.fromY) * (1 - (1 - k) ** 2); // 낙하산이라 내려앉을 때 천천히
    }
    if (k >= 1) {
      p.y = railY;
      if (e.toX !== undefined) p.x = e.toX;
      p.previousX = p.x;
      p.entering = null;
      if (e.kind === 'fall' || e.kind === 'chute') events.push({ type: 'land', x: p.x, y: p.y });
    }
  }
}

/** 포탑 t에서 가장 가까운 살아 있는 주인공 */
function turretTarget(match, t) {
  let best = null, dist = Infinity;
  for (const p of heroes(match)) {
    const d = Math.hypot(p.x - t.x, p.y - t.y);
    if (p.alive && d < dist) { best = p; dist = d; }
  }
  return best;
}

/**
 * 복도 벽 포탑: 웨이브 전투 중에만 돈다. TURRET.burst초 동안 interval마다 살아 있는 플레이어 쪽으로 포탄을 쏘고,
 * TURRET.rest초 쉬었다 다시 쏜다. 쉬는 동안에도 포신은 플레이어를 따라 돈다. 2인 협동이면 포탑마다 가까운 주인공을 노린다.
 */
function updateTurrets(match, dt, events) {
  const story = match.story;
  if (!heroes(match).some((p) => p.alive)) return;
  for (const t of story.turrets) {
    const hero = turretTarget(match, t);
    t.aim = Math.atan2(hero.y - t.y, hero.x - t.x);
  }
  if (story.phase !== 'fight') return;
  story.turretTimer -= dt;
  if (story.turretFiring) {
    if (story.turretTimer <= 1e-9) {
      story.turretFiring = false;
      story.turretTimer += TURRET.rest;
      return;
    }
    for (const t of story.turrets) {
      t.fireTimer -= dt;
      if (t.fireTimer <= 1e-9) {
        t.fireTimer += TURRET.interval;
        fireTurret(match, t, turretTarget(match, t), events);
      }
    }
  } else if (story.turretTimer <= 1e-9) {
    story.turretFiring = true;
    story.turretTimer += TURRET.burst;
    for (const t of story.turrets) t.fireTimer = TURRET.interval;
    for (const t of story.turrets) fireTurret(match, t, turretTarget(match, t), events);
  }
}

/**
 * 데스스타 3갈래 미사일: 보스전에서 싸우는 동안 WEAPONS.dsmissile.interval초마다, 가장 가까운 살아 있는 라이트닝 쪽으로
 * volley.count발을 volley.spread도 간격 부채꼴로 쏜다. 미사일은 유도 없이 곧게 날아가 맞거나 노린 자리를 지나 터진다(폭발 피해).
 * 피해는 데스스타 웨이브 설정의 피해(%)·탄속(%)을 따른다.
 */
function updateDeathstarVolley(match, dt, events) {
  const story = match.story;
  const boss = match.players.find((p) => p.characterId === 'deathstar' && p.alive && !p.entering);
  if (!boss || story.phase !== 'fight') return;
  const w = WEAPONS.dsmissile;
  story.dsTimer = (story.dsTimer ?? SKY.dsFirstVolley) - dt;
  if (story.dsTimer > 0) return;
  story.dsTimer += w.interval;
  let target = null, best = Infinity;
  for (const p of heroes(match)) {
    const d = Math.abs(p.x - boss.x);
    if (p.alive && d < best) { best = d; target = p; }
  }
  if (!target) return;
  const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
  const n = Math.max(1, Math.round(w.volley.count));
  const scale = boss.damageScale ?? 1;
  const speed = w.speed * (boss.bulletSpeedScale ?? 1);
  const stats = match.stats?.[boss.id];
  for (let i = 0; i < n; i++) {
    const a = aim + ((i - (n - 1) / 2) * w.volley.spread * Math.PI) / 180;
    const x = boss.x + Math.cos(a) * 90, y = boss.y + Math.sin(a) * 90;
    match.projectiles.push({
      id: match.nextProjectileId++, ownerId: boss.id, team: 'isb', weapon: w.id,
      x, y, previousX: x, previousY: y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: 4, damage: Math.round(w.damage * scale), connected: false,
      splash: { ...w.splash, damage: Math.round(w.splash.damage * scale) }, startX: x, startY: y,
      range: Math.hypot(target.x - x, target.y - y) + 40, // 노린 라이트닝이 있던 자리 조금 뒤에서 터진다
    });
  }
  if (stats) (stats.weapons[w.id] ??= { shots: 0, hits: 0, damage: 0, coverDamage: 0 }).shots += n;
  events.push({ type: 'fire', playerId: boss.id, weapon: w.id }, { type: 'ds-volley', x: boss.x, y: boss.y });
}

/**
 * 포탄 한 발: ISB팀 탄이라 요원은 맞지 않는다. 엄폐물에 막히고, 맞히거나 노린 주인공이 있던 자리에서 터져 폭발 피해를 준다.
 * 쏜 쪽(ownerId)은 'turret'이라 결과 화면에 '포탑'으로 나온다.
 */
function fireTurret(match, t, hero, events) {
  const aim = Math.atan2(hero.y - t.y, hero.x - t.x);
  t.aim = aim;
  const x = t.x + Math.cos(aim) * TURRET_MUZZLE, y = t.y + Math.sin(aim) * TURRET_MUZZLE;
  match.projectiles.push({
    id: match.nextProjectileId++, ownerId: 'turret', team: 'isb', weapon: 'turret',
    x, y, previousX: x, previousY: y,
    vx: Math.cos(aim) * TURRET.speed, vy: Math.sin(aim) * TURRET.speed,
    life: TURRET_SHELL_LIFE, damage: TURRET.damage, connected: false,
    splash: { ...TURRET.splash }, startX: x, startY: y, range: Math.hypot(hero.x - x, hero.y - y), // 노린 주인공이 있던 자리에서 터진다
  });
  events.push({ type: 'turret-fire', x: t.x, y: t.y });
}

/**
 * 고정 틱마다 step()이 부른다(경기 중일 때만). 웨이브 클리어 판정, 헬리콥터·건쉽·전투기·엘리베이터·천장 연출,
 * 요원 들어오기, 복도 포탑을 진행한다. 새 요원의 입력 칸은 inputs에, AI는 match.story.brains에 더한다.
 */
export function updateStory(match, inputs, dt, events) {
  const story = match.story;
  // 전투 시작: 1웨이브 요원 등장 경고
  if (!story.started) {
    story.started = true;
    events.push({ type: 'alarm', boss: false });
  }
  if (story.banner) {
    story.banner.t += dt;
    if (story.banner.t >= story.banner.duration) story.banner = null;
  }
  moveCarrier(story, dt);
  moveStrike(story, dt, events);
  moveCorridor(story, dt);
  moveEntering(match, dt, events);
  if (story.turrets) updateTurrets(match, dt, events);
  if (story.stage === 'sky') updateDeathstarVolley(match, dt, events);
  if (story.stage === 'bridge') {
    moveBridge(match, dt);
    updateJohnsonSniper(match, dt, events);
  }
  // 연출 중에는 평소의 전투기가 나오지 않게 미룬다(복도에는 아예 나오지 않음)
  if (story.phase !== 'fight') match.jetTimer = Math.max(match.jetTimer, 2);

  // 연속 플레이는 늘 같은 웨이브(옥상 2웨이브 설정)를 다시 부른다
  const next = story.endless ? ENDLESS.wave : story.wave + 1;
  switch (story.phase) {
    case 'fight':
      // 웨이브를 깨면 체력 회복(연속 플레이는 쓰러진 2인 협동 동료·AI 동료도 일으켜 모두 가득)
      if (enemies(match).every((p) => !p.alive) && (story.endless || next < WAVES.length)) healHeroes(match, events, { revive: !!story.endless });
      if (story.endless && enemies(match).every((p) => !p.alive)) {
        const e = story.endless;
        e.cleared++;
        story.phase = 'clear';
        story.timer = 0;
        events.push({ type: 'wave-clear', wave: story.wave, endless: e.cleared });
        // 웨이브마다 랭크 +1레벨(main.js가 wave-clear로), reward웨이브마다 1코인
        if (e.cleared % ENDLESS.reward === 0) {
          e.rewards++;
          events.push({ type: 'endless-reward', cleared: e.cleared, rewards: e.rewards });
          story.banner = banner(`${e.cleared}웨이브 클리어! 레벨 +1 · 코인 +1`, '다음 요원들이 온다');
        } else {
          story.banner = banner(`연속 플레이 ${e.cleared}웨이브 클리어! 레벨 +1`, `코인까지 ${ENDLESS.reward - (e.cleared % ENDLESS.reward)}웨이브`);
        }
      } else if (!story.endless && next < WAVES.length && enemies(match).every((p) => !p.alive)) {
        story.phase = 'clear';
        story.timer = 0;
        story.banner = banner(`${WAVES[story.wave].title} 클리어!`, WAVES[next].boss ? '' : '다음 요원들이 온다');
        events.push({ type: 'wave-clear', wave: story.wave });
      }
      break;
    case 'clear':
      story.timer += dt;
      if (story.timer >= CLEAR_TIME) {
        // 쓰러진 요원은 경기장에서 치우고(결과 화면용으로 roster에는 남는다) 다음 웨이브를 부른다
        match.players = match.players.filter((p) => p.team !== 'isb' || p.alive);
        story.brains = story.brains.filter((b) => match.players.some((p) => p.id === b.playerId));
        callNext(story, next, events);
      }
      break;
    case 'arrive': {
      const { from } = WAVES[next];
      if (from === 'elevator') {
        if (story.elevator.open < 1) break;
      } else if (from === 'sky' || from === 'car' || from === 'chute') {
        story.timer += dt;
        if (story.timer < SKY_ARRIVE) break;
      } else if (from === 'ceiling') {
        if (story.ceiling.t < CRACK_TIME) break;
        // 천장이 무너진다: 폭발과 파편 속에서 R-10이 떨어진다
        events.push({ type: 'explode', x: story.ceiling.x, y: story.ceiling.y + 40, radius: 190 });
        events.push({ type: 'ceiling-break', x: story.ceiling.x, y: story.ceiling.y + 40 });
        story.ceiling = null;
      } else {
        if (story.carrier?.state !== 'hover') break;
        if (from === 'gunship' && story.carrier.kind === 'heli') {
          // 중간보스: 전투기가 헬리콥터를 격추한다
          story.phase = 'strike';
          story.timer = 0;
          story.jet = { x: -OFF, y: CARRIER_Y, dir: 1, fired: false };
          story.banner = banner('전투기 출현!');
          break;
        }
      }
      story.phase = 'drop';
      story.wave = next;
      story.banner = story.endless ? banner(endlessLabel(story), `요원 ${(story.endless.count ?? ENDLESS.count) + extraAgents(next, story.allies)}명 · 체력 ${Math.round(story.settings.waves[next].hp * endlessBoost(story.endless.cleared, story.endless.difficulty).hp)}`
        + (story.endless.cleared ? ` · 강화 +${story.endless.cleared}` : ''))
        : banner(WAVES[next].title, waveInfo(next, story.settings));
      // 웨이브 하나가 한 판: 새 웨이브가 오면 다 쓴 총도 총알이 다시 가득 찬다
      for (const p of heroes(match)) refillAmmo(p);
      spawnWave(match, inputs, next);
      events.push({ type: 'wave', wave: next, title: WAVES[next].title, ...(story.endless ? { endless: endlessWave(story) } : {}) });
      break;
    }
    case 'strike':
      if (story.carrier) break;
      story.timer += dt;
      if (story.timer >= GUNSHIP_DELAY) {
        callCarrier(story, 'gunship', events);
        story.banner = banner('건쉽 접근!', BOSS_NAME);
      }
      break;
    case 'drop':
      if (enemies(match).some((p) => p.entering)) break;
      story.phase = 'fight';
      if (story.carrier) story.carrier.state = 'out';
      if (story.elevator) story.elevator.target = 0;
      // R-10이 내려앉으면 도발 장면, 존슨 요원이 내려앉으면 "내가 처리하지… 멍청이들…" 장면
      if (WAVES[story.wave].boss === 'r10') startTaunt(match);
      if (WAVES[story.wave].boss === 'johnson') startJohnsonTaunt(match);
      break;
    default:
      break;
  }
}

/* ───────── 저장하기 · 이어하기 ─────────
 * 일시정지 화면의 '저장하기'는 지금 싸우는 웨이브(웨이브 사이라면 다음에 올 웨이브)와 체력을 저장한다.
 * 이어하기는 그 웨이브의 요원이 오는 장면부터 시작한다(쓰러뜨리던 요원은 처음부터 다시).
 */

/**
 * 지금 저장하면 이어할 { wave, hp, label } (2인 협동이면 P2 체력 hp2와 coop: true도).
 * 저장할 수 없으면 null(주인공이 모두 쓰러졌거나 건 카타 중이거나 마지막 엔딩 컷씬).
 */
export function checkpoint(match) {
  const story = match.story;
  if (!story || !humanHeroes(match).some((p) => p.alive) || match.phase === 'result') return null;
  if (match.gunkata) return null; // 건 카타 중에는 저장하지 않는다(끝나면 엔딩 컷씬 중에 저장 가능)
  if (story.endless) return null; // 연속 플레이는 저장하지 않는다(보상은 받을 때마다 바로 저장된다)
  const [hero, partner] = humanHeroes(match);
  let wave = currentWave(story);
  if (match.cutscene) {
    if (WAVES[story.wave].boss === 'johnson') return null; // 이미 스토리를 깼다
    wave = story.wave + 1;
  } else if (match.killcam?.waveEnd || (story.phase === 'fight' && enemies(match).every((p) => !p.alive))) {
    wave = story.wave + 1;
  }
  wave = Math.min(wave, WAVES.length - 1);
  // 다음 스테이지로 넘어가는 길이면 체력은 100% 회복된 값(쓰러진 동료도 일어남)
  const nextStage = WAVES[wave].stage !== story.stage;
  const hpOf = (p) => (nextStage ? p.maxHp : p.alive ? p.hp : 0);
  const point = { wave, hp: hpOf(hero), label: waveLabel(wave) };
  if (partner) Object.assign(point, { hp2: hpOf(partner), coop: true });
  // 데려간 AI 동료(이어 할 때 같은 동료를 그대로 데려간다)
  if (story.allies) Object.assign(point, { allies: story.allies, allyPicks: story.allyPicks.map((p) => ({ ...p })) });
  return point;
}

/**
 * 저장해 둔 값 검사: 웨이브 번호·체력·캐릭터 선택이 맞지 않으면 null. label은 지금 웨이브 이름으로 다시 만든다.
 * 2인 협동 저장(coop)은 P2 체력 hp2·선택 pick2도 있고, 두 체력 중 하나만 0보다 크면 된다(0은 쓰러진 채로).
 * allies(AI 동료 수)·allyPicks(동료 선택)는 1명 이상일 때만 남긴다.
 */
export function normalizeStorySave(save) {
  const wave = Number(save?.wave), hp = Number(save?.hp);
  const isPick = (pick) => typeof pick === 'object' && !!pick;
  if (!Number.isInteger(wave) || wave < 0 || wave >= WAVES.length || !isPick(save.pick)) return null;
  const pickOf = ({ characterId, weapon, secondary, secondaries }) => ({ characterId, weapon, secondary, ...(Array.isArray(secondaries) ? { secondaries } : {}) });
  const savedAt = Number(save.savedAt) || 0;
  const allies = allyCount(save.allies);
  // clean: 처음부터 스테이지 건너뛰기 없이 해 온 판(끝까지 깨면 랭크가 오른다)
  const withAllies = (out) => ({
    ...(allies ? { ...out, allies, allyPicks: normalizeAllyPicks(save.allyPicks).slice(0, allies) } : out),
    ...(save.clean === true ? { clean: true } : {}),
  });
  if (save.coop) {
    const hp2 = Number(save.hp2);
    if (!isPick(save.pick2) || !(hp >= 0) || !(hp2 >= 0) || !(hp > 0 || hp2 > 0)) return null;
    return withAllies({
      wave, hp: Math.round(hp), hp2: Math.round(hp2), coop: true, label: waveLabel(wave),
      pick: pickOf(save.pick), pick2: pickOf(save.pick2), savedAt,
    });
  }
  if (!(hp > 0)) return null;
  return withAllies({ wave, hp: Math.round(hp), label: waveLabel(wave), pick: pickOf(save.pick), savedAt });
}

/* ───────── 엔딩 컷씬 ─────────
 * 보스를 쓰러뜨리면 바로 끝나지 않고 컷씬이 나온다.
 * 스미스 요원(옥상 중간보스): 다시 일어나 주인공에게 달려들고, 주인공은 권총을 쏘지만 스미스 요원은 모두 피한다.
 *   코앞까지 온 스미스 요원을 주인공이 발로 차서 옥상(건물) 밖으로 떨어뜨린다. 컷씬이 끝나면 2스테이지(복도)로.
 *   시간표(초): 0~1 일어남, 1~4.2 달려듦(그동안 총 6발, 모두 피함), 4.2~4.7 발차기, 4.7~7 날아가 건물 밖으로 추락, ~8.2 끝.
 * R-10(복도 보스): 아래 R-10 엔딩 컷씬. 끝나면 승리 결과.
 */
export const CUTSCENE_TIME = 8.2;
const RUN_START = 1, RUN_END = 4.2, KICK_AT = 4.5, FLY_END = 5.6, FALL_END = 7;
const SHOTS = [1.2, 1.7, 2.2, 2.7, 3.2, 3.7];
const SHOT_TRAVEL = 0.35;       // 겨눌 때 예측하는 시간(총알이 닿기까지 대략)
const DODGE = 95;               // 피할 때 옆으로 비키는 거리
const DODGE_RANGE = 230;        // 총알이 이만큼 다가오면 비킨다
const DODGE_SPEED = 1300;       // 비키는 속도(초당)
const STOP_GAP = 120;           // 주인공 앞 멈추는 거리
const CUT_BULLET_SPEED = 1300;

/** 보스(스미스 요원·R-10)를 쓰러뜨리면 결과·다음 웨이브 대신 컷씬을 시작하는지 */
export function startsCutscene(match) {
  if (!match.story || !WAVES[match.story.wave].boss) return false;
  const hero = humanHeroes(match).find((p) => p.alive);
  const boss = match.players.find((p) => p.boss);
  return !!hero && !!boss && !boss.alive;
}

export function startCutscene(match) {
  if (WAVES[match.story.wave].boss === 'r10') {
    startR10Cutscene(match);
    return;
  }
  if (WAVES[match.story.wave].boss === 'deathstar') {
    startDeathstarCutscene(match);
    return;
  }
  if (WAVES[match.story.wave].boss === 'wilson') {
    startWilsonCutscene(match);
    return;
  }
  if (WAVES[match.story.wave].boss === 'johnson') {
    startJohnsonCutscene(match);
    return;
  }
  const boss = match.players.find((p) => p.boss);
  const hero = heroOf(match, killerOf(match, boss)); // 2인 협동이면 보스를 쓰러뜨린 쪽이 컷씬의 주인공
  match.phase = 'cutscene';
  match.projectiles = [];
  match.jet = null;
  match.story.banner = null;
  match.story.carrier = null;
  const dir = boss.x < ARENA_WIDTH / 2 ? -1 : 1; // 가까운 쪽 건물 끝으로 차 낸다
  match.cutscene = {
    kind: 'smith', t: 0, heroId: hero.id, bossId: boss.id, bossScale: boss.scale,
    from: { x: boss.x, y: boss.y }, to: { x: hero.x, y: hero.y - STOP_GAP }, dir,
    fired: 0, bullets: [], dodge: { x: 0, y: 0 }, kicked: false, screamed: false,
    hero: { x: hero.x, y: hero.y, aim: hero.aim, lunge: 0, weapon: 'pistol' },
    smith: { x: boss.x, y: boss.y, scale: boss.scale, angle: 0, alpha: 1, standing: 0, trail: [] },
    caption: '',
  };
}

/** 달려드는 경로 위 위치(피하기 전) */
function runPath(c, t) {
  const k = Math.max(0, Math.min(1, (t - RUN_START) / (RUN_END - RUN_START)));
  const ease = k * k * (3 - 2 * k);
  return { x: c.from.x + (c.to.x - c.from.x) * ease, y: c.from.y + (c.to.y - c.from.y) * ease };
}

/** 총알 b에서 본 스미스 요원까지 남은 거리(총알 진행 방향으로). 음수면 이미 지나갔다. */
function ahead(b, x, y) {
  const speed = Math.hypot(b.vx, b.vy);
  return ((x - b.x) * b.vx + (y - b.y) * b.vy) / speed;
}

/**
 * 피하기: 아직 지나가지 않은 총알이 DODGE_RANGE 안으로 다가오면 총알이 날아오는 방향의 옆(왼쪽·오른쪽 번갈아)으로
 * 재빨리 비키고, 총알이 지나가면 다시 달리던 길로 돌아온다. 지금 비켜 있는 거리 { x, y }를 돌려준다.
 */
function dodgeOffset(c, base, dt) {
  const threat = c.bullets.find((b) => !b.missed && ahead(b, base.x, base.y) < DODGE_RANGE);
  let want = { x: 0, y: 0 };
  if (threat) {
    const speed = Math.hypot(threat.vx, threat.vy);
    const px = -threat.vy / speed, py = threat.vx / speed; // 총알 방향에 수직
    let side = threat.side;
    // 벽 쪽으로는 비킬 수 없으니 반대쪽으로
    if (base.x + side * px * DODGE < MIN_X || base.x + side * px * DODGE > MAX_X) side = -side;
    want = { x: side * px * DODGE, y: side * py * DODGE };
  }
  const dx = want.x - c.dodge.x, dy = want.y - c.dodge.y;
  const dist = Math.hypot(dx, dy);
  const k = dist > 0 ? Math.min(1, (DODGE_SPEED * dt) / dist) : 0;
  c.dodge.x += dx * k;
  c.dodge.y += dy * k;
  return c.dodge;
}

/**
 * 컷씬 한 틱. 스미스 요원 컷씬이 끝나면 계단 컷씬 뒤 2스테이지(복도)로, R-10 컷씬이 끝나면 라이트닝 컷씬 뒤 하늘로…
 * 마지막 존슨 요원 컷씬이 끝나면 결과(지구방위팀 승리)로 넘어간다. inputs는 대교 가는 길(drive)의 좌우 이동에만 쓴다.
 */
export function updateCutscene(match, dt, events, inputs = {}) {
  if (match.cutscene.kind === 'stairs') {
    updateStairs(match, dt, events);
    return;
  }
  if (match.cutscene.kind === 'lightning') {
    updateLightning(match, dt, events);
    return;
  }
  if (match.cutscene.kind === 'deathstar') {
    updateDeathstarCutscene(match, dt, events);
    return;
  }
  if (match.cutscene.kind === 'parachute') {
    updateParachute(match, dt, events);
    return;
  }
  if (match.cutscene.kind === 'wilson') {
    updateWilsonCutscene(match, dt, events);
    return;
  }
  if (match.cutscene.kind === 'drive') {
    updateDrive(match, dt, events, inputs);
    return;
  }
  if (match.cutscene.kind === 'johnson') {
    updateJohnsonCutscene(match, dt, events);
    return;
  }
  if (match.cutscene.kind === 'r10') {
    updateR10Cutscene(match, dt, events);
    return;
  }
  const c = match.cutscene;
  const t = (c.t += dt);
  const { smith, hero } = c;
  smith.standing = Math.min(1, t / 0.6);

  // 달려들기 + 피하기
  if (t < KICK_AT) {
    const base = runPath(c, t);
    const prevX = smith.x;
    const dodge = dodgeOffset(c, base, dt);
    smith.x = Math.min(MAX_X, Math.max(MIN_X, base.x + dodge.x));
    smith.y = base.y + dodge.y;
    if (t > RUN_START) smith.trail = [{ x: prevX, y: smith.y }, ...smith.trail].slice(0, 4);
    c.caption = t < RUN_START ? `${BOSS_NAME}: 아직 끝나지 않았다!` : t < RUN_END ? '탕! 탕! …다 피한다!' : '';
  }
  hero.aim = Math.atan2(smith.y - hero.y, smith.x - hero.x);

  // 주인공의 권총: 스미스 요원이 갈 자리를 겨누지만, 닿는 순간 스미스 요원이 비킨다
  while (c.fired < SHOTS.length && t >= SHOTS[c.fired]) {
    const target = runPath(c, SHOTS[c.fired] + SHOT_TRAVEL);
    const x0 = hero.x + Math.cos(hero.aim) * MUZZLE_OFFSET, y0 = hero.y + Math.sin(hero.aim) * MUZZLE_OFFSET;
    const aim = Math.atan2(target.y - y0, target.x - x0);
    c.bullets.push({
      x: x0, y: y0, vx: Math.cos(aim) * CUT_BULLET_SPEED, vy: Math.sin(aim) * CUT_BULLET_SPEED, life: 1.2, missed: false,
      side: c.fired % 2 ? -1 : 1, // 왼쪽·오른쪽 번갈아 피한다
    });
    events.push({ type: 'fire', playerId: c.heroId, weapon: 'pistol' });
    c.fired++;
  }
  for (const b of c.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (!b.missed && ahead(b, smith.x, smith.y) < -20) {
      b.missed = true;
      events.push({ type: 'dodge', x: smith.x, y: smith.y });
    }
  }
  c.bullets = c.bullets.filter((b) => b.life > 0 && b.y > -50);

  // 발차기
  if (t >= KICK_AT - 0.25 && t < KICK_AT + 0.25) {
    hero.lunge = Math.max(0, 1 - Math.abs(t - KICK_AT) / 0.25);
    c.caption = '이얍!';
  } else {
    hero.lunge = 0;
  }
  if (!c.kicked && t >= KICK_AT) {
    c.kicked = true;
    c.kickFrom = { x: smith.x, y: smith.y };
    events.push({ type: 'kick', x: smith.x, y: smith.y });
  }

  // 차여서 건물 끝으로 날아가고(빙글빙글), 난간을 넘으면 아래로 떨어지며 작아진다
  if (c.kicked) {
    // 난간(옥상 끝)까지 날아간 뒤, 난간 너머로 넘어가며 아래로 떨어진다(작아지며 사라짐)
    const edgeX = c.dir < 0 ? 30 : ARENA_WIDTH - 30;
    const k = Math.min(1, (t - KICK_AT) / (FLY_END - KICK_AT));
    const over = Math.max(0, Math.min(1, (t - FLY_END) / (FALL_END - FLY_END)));
    smith.x = c.kickFrom.x + (edgeX - c.kickFrom.x) * k + c.dir * 70 * over;
    smith.y = c.kickFrom.y - Math.sin(k * Math.PI) * 120 - k * 180;
    smith.angle = c.dir * (t - KICK_AT) * 12;
    smith.trail = [];
    smith.scale = c.bossScale * (1 - 0.9 * over);
    smith.alpha = 1 - over;
    if (!c.screamed && t >= FLY_END - 0.5) {
      c.screamed = true;
      events.push({ type: 'scream' });
    }
    c.caption = t < FLY_END ? '퍽!!' : t < FALL_END ? `${BOSS_NAME}: 으아아아아…!` : `${BOSS_NAME}을 물리쳤다! 다음은 복도다!`;
  }

  if (t >= CUTSCENE_TIME) startStairs(match);
}

/* ───────── 계단 컷씬(옥상 → 복도) ─────────
 * 스미스 요원 엔딩 컷씬 뒤: 주인공(2인 협동이면 둘 다)이 옥상 계단실 문으로 걸어가 계단을 내려간다.
 * 화면이 어두워지는 동안 경기장이 복도로 바뀌고(체력 100% 회복), 주인공이 복도 왼쪽 벽의 계단 문으로 나와 자기 자리로 걸어간다.
 * 시간표(초): 0~0.9 대사, 0.9~3.3 계단실 문까지 걸어감(문이 열림), 3.3~4.1 계단으로 내려감, 4.1~4.7 어두워짐,
 *   4.7 복도로 바뀜, 4.7~5.3 밝아짐, 5.3~7.3 계단 문에서 나와 자리로, 7.8 끝(카운트다운).
 */
export const STAIRS_TIME = 7.8;
const STAIRS_WALK = 0.9, STAIRS_DOOR = 3.3, STAIRS_DOWN = 4.1, STAIRS_SWITCH = 4.7, STAIRS_LIGHT = 5.3, STAIRS_OUT = 7.3;
const STAIRS_GAP = 0.35;   // 2인 협동에서 둘째가 따라가는 간격
const STAIRS_HOP = 0.45;   // 레일에서 문 앞까지 올라가는 데 쓰는 비율(걷는 시간 중 뒤쪽)
/** 옥상 계단실 문(배경 그림의 계단실)과 복도 왼쪽 벽 아래쪽 문 */
export const ROOF_STAIRS = { x: 155, y: 700, w: 70, h: 50 };
export const CORRIDOR_STAIRS = { x: 42, y: 855, w: 16, h: 110 };

function startStairs(match) {
  const story = match.story;
  // 스미스 요원은 건물 밖으로 떨어졌다
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  const list = heroes(match);
  match.cutscene = {
    kind: 'stairs', t: 0, door: 0, fade: 0, switched: false,
    // 2인 협동에서 쓰러져 있던 동료도 일어나 함께 내려간다(체력은 복도로 바뀔 때 회복)
    // 여럿(AI 동료 포함)이면 줄 간격을 좁혀 모두 같은 시간 안에 내려가게 한다
    heroes: list.map((p, i) => ({
      id: p.id, fromX: p.x, x: p.x, y: p.y, alpha: 1, scale: 1, walk: 0, alive: true,
      delay: i * STAIRS_GAP / Math.max(1, list.length - 1),
    })),
    caption: list.length > 1 ? '주인공: 계단으로 내려가자! 둘이 같이!' : '주인공: 계단으로 내려가자!',
  };
}

const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (k) => Math.max(0, Math.min(1, k));

function updateStairs(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const story = match.story;
  if (!c.switched) {
    // 옥상: 계단실 문까지 걸어가(레일을 따라 옆으로 → 문 앞으로) 계단으로 내려간다
    c.door = clamp01((t - (STAIRS_DOOR - 0.8)) / 0.4);
    for (const h of c.heroes) {
      const k = clamp01((t - STAIRS_WALK - h.delay) / (STAIRS_DOOR - STAIRS_WALK - STAIRS_GAP));
      const side = ease(clamp01(k / (1 - STAIRS_HOP)));
      const up = ease(clamp01((k - (1 - STAIRS_HOP)) / STAIRS_HOP));
      const prevX = h.x, prevY = h.y;
      h.x = h.fromX + (ROOF_STAIRS.x - h.fromX) * side;
      h.y = RAIL_Y.earth + (ROOF_STAIRS.y + 10 - RAIL_Y.earth) * up;
      h.walk = Math.sign(h.x - prevX) || (h.y !== prevY ? -1 : 0);
      // 계단을 내려가며 작아지고 흐려진다
      const down = clamp01((t - STAIRS_DOOR - h.delay) / (STAIRS_DOWN - STAIRS_DOOR - STAIRS_GAP));
      h.scale = 1 - 0.45 * down;
      h.alpha = 1 - down;
      if (down > 0) h.walk = 0;
    }
    c.fade = clamp01((t - STAIRS_DOWN) / (STAIRS_SWITCH - STAIRS_DOWN));
    if (t >= STAIRS_WALK) c.caption = t < STAIRS_DOWN ? '(터벅터벅…) 옥상 계단실로' : '계단을 내려간다…';
    if (t >= STAIRS_SWITCH) {
      // 어두운 동안 복도로 바뀐다: 체력 회복, 엄폐물·포탑·엘리베이터
      c.switched = true;
      moveToCorridor(match, events);
      const xs = heroXs(c.heroes.length);
      c.heroes.forEach((h, i) => Object.assign(h, {
        fromX: CORRIDOR_STAIRS.x - 20, toX: xs[i], x: CORRIDOR_STAIRS.x - 20, y: RAIL_Y.earth, alpha: 0, scale: 1, walk: 0, alive: true,
      }));
    }
    return;
  }
  // 복도: 밝아지고, 왼쪽 벽 계단 문으로 나와 자기 자리까지 걷는다
  c.fade = 1 - clamp01((t - STAIRS_SWITCH) / (STAIRS_LIGHT - STAIRS_SWITCH));
  c.door = 1 - clamp01((t - STAIRS_OUT) / 0.4);
  for (const h of c.heroes) {
    const k = clamp01((t - STAIRS_LIGHT - h.delay) / (STAIRS_OUT - STAIRS_LIGHT - STAIRS_GAP));
    const prevX = h.x;
    h.x = h.fromX + (h.toX - h.fromX) * ease(k);
    h.alpha = clamp01(k * 6);
    h.walk = Math.sign(h.x - prevX);
  }
  c.caption = t < STAIRS_LIGHT + 0.6 ? `${STAGES.corridor.num}스테이지 · ISB 본부 ${STAGES.corridor.name}` : '주인공: 여기가 놈들의 본부인가…';
  if (t >= STAIRS_TIME) {
    match.cutscene = null;
    story.banner = banner(`${STAGES.corridor.num}스테이지 · ${STAGES.corridor.name}`, '체력 100% 회복!');
    match.phase = 'countdown';
    match.countdown = COUNTDOWN;
  }
}

/* ───────── R-10 엔딩 컷씬 ─────────
 * R-10을 쓰러뜨리면: R-10이 다시 떠올라 레이저 광선을 마구 쏘지만 주인공은 좌우로 피한다(모두 빗나감).
 * 주인공 "후, RPG가 남아있었지." → R-10 "그게 무슨-" → 주인공이 RPG를 쏴 R-10을 폭발시키고 게임이 끝난다.
 * 시간표(초): 0~0.8 떠오름, 0.8~3.6 레이저 난사, 3.6~5 주인공 대사, 5~6 R-10 대사, 6 RPG 발사, 명중하면 폭발, 9 끝.
 */
export const R10_CUTSCENE_TIME = 9;
const R10_RISE = 0.8, R10_FIRE_END = 3.6, R10_LINE = 5, R10_SHOOT = 6;
const R10_LASER_EVERY = 0.16;
const R10_STEP_EVERY = 0.4;     // 주인공이 옆으로 비키는 간격
const R10_STEP = 110;           // 비키는 거리
const R10_MISS = [110, 230];    // 레이저가 주인공 옆으로 비껴 가는 거리(레일 선에서)
const CUT_ROCKET_SPEED = 1400;

function startR10Cutscene(match) {
  const boss = match.players.find((p) => p.boss);
  const hero = heroOf(match, killerOf(match, boss));
  match.phase = 'cutscene';
  match.projectiles = [];
  match.story.banner = null;
  match.cutscene = {
    kind: 'r10', t: 0, heroId: hero.id, bossId: boss.id,
    hero: { x: hero.x, y: hero.y, aim: hero.aim, lunge: 0, weapon: 'pistol', baseX: hero.x, side: hero.x < ARENA_WIDTH / 2 ? 1 : -1 },
    r10: { x: boss.x, y: boss.y, scale: boss.scale, alpha: 1, angle: 0, rise: 0 },
    lasers: 0, steps: 0, rocket: null, boomed: false, booms: 0, caption: '',
  };
}

function updateR10Cutscene(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const { hero, r10 } = c;
  const rng = match.story.rng;
  r10.rise = Math.min(1, t / R10_RISE);

  // 주인공: 레이저를 피해 좌우로 비킨다(벽에 막히면 반대로)
  const steps = t < R10_FIRE_END ? Math.floor(Math.max(0, t - R10_RISE) / R10_STEP_EVERY) : c.steps;
  while (c.steps < steps) {
    c.steps++;
    if (hero.baseX + hero.side * R10_STEP < MIN_X || hero.baseX + hero.side * R10_STEP > MAX_X) hero.side = -hero.side;
    hero.baseX += hero.side * R10_STEP;
    hero.side = -hero.side * (rng() < 0.3 ? -1 : 1);
  }
  hero.x += (hero.baseX - hero.x) * Math.min(1, dt * 18);

  // 레이저 난사: 주인공이 있던 자리 옆으로 비껴 간다
  if (t >= R10_RISE && t < R10_FIRE_END) {
    while (c.lasers < Math.floor((t - R10_RISE) / R10_LASER_EVERY) + 1) {
      c.lasers++;
      const side = c.lasers % 2 ? 1 : -1;
      const miss = R10_MISS[0] + rng() * (R10_MISS[1] - R10_MISS[0]);
      let x2 = hero.x + side * miss;
      if (x2 < 30 || x2 > ARENA_WIDTH - 30) x2 = hero.x - side * miss;
      const aim = Math.atan2(hero.y - r10.y, x2 - r10.x);
      const x1 = r10.x + Math.cos(aim) * MUZZLE_OFFSET * r10.scale, y1 = r10.y + Math.sin(aim) * MUZZLE_OFFSET * r10.scale;
      // 바닥(레일 선 조금 아래)까지 뻗는다
      const y2 = hero.y + 70, x3 = x1 + (x2 - x1) * ((y2 - y1) / (hero.y - y1));
      events.push({ type: 'fire', playerId: c.bossId, weapon: 'laser' });
      events.push({ type: 'laser', playerId: c.bossId, x1, y1, x2: x3, y2 });
      if (c.lasers % 3 === 0) events.push({ type: 'dodge', x: hero.x, y: hero.y });
    }
  }
  hero.aim = Math.atan2(r10.y - hero.y, r10.x - hero.x);
  if (t >= R10_FIRE_END) hero.weapon = 'rpg';

  if (t < R10_RISE) c.caption = 'R-10: 삐-빅! 오류… 전부 쏴 버린다!';
  else if (t < R10_FIRE_END) c.caption = 'R-10이 레이저 광선을 마구 쏜다!';
  else if (t < R10_LINE) c.caption = '주인공: 후, RPG가 남아있었지.';
  else if (t < R10_SHOOT) c.caption = 'R-10: 그게 무슨-';

  // RPG 발사 → 명중하면 연달아 폭발
  if (!c.rocket && t >= R10_SHOOT) {
    const x = hero.x + Math.cos(hero.aim) * MUZZLE_OFFSET, y = hero.y + Math.sin(hero.aim) * MUZZLE_OFFSET;
    c.rocket = { x, y, angle: hero.aim, hit: false };
    events.push({ type: 'fire', playerId: c.heroId, weapon: 'rpg' });
    c.caption = '쾅!!';
  }
  const rocket = c.rocket;
  if (rocket && !rocket.hit) {
    const angle = Math.atan2(r10.y - rocket.y, r10.x - rocket.x);
    rocket.angle = angle;
    const move = CUT_ROCKET_SPEED * dt;
    const dist = Math.hypot(r10.x - rocket.x, r10.y - rocket.y);
    if (dist <= move + 20) {
      rocket.hit = true;
      c.boomAt = t;
    } else {
      rocket.x += Math.cos(angle) * move;
      rocket.y += Math.sin(angle) * move;
    }
  }
  if (c.boomAt !== undefined) {
    // 0.25초 간격으로 세 번 펑, 그동안 R-10은 사라진다
    while (c.booms < 3 && t >= c.boomAt + c.booms * 0.25) {
      const k = c.booms++;
      events.push({ type: 'explode', x: r10.x + (k - 1) * 50, y: r10.y + (k % 2 ? 30 : -10), radius: 150 + k * 40 });
      if (k === 0) events.push({ type: 'cover-break', x: r10.x, y: r10.y });
    }
    r10.alpha = Math.max(0, 1 - (t - c.boomAt) / 0.5);
    c.caption = t < c.boomAt + 1 ? '콰콰쾅!!' : `${R10_NAME}을 물리쳤다! 스토리 클리어!`;
  }

  if (t >= R10_CUTSCENE_TIME) startLightning(match);
}

/* ───────── 라이트닝 컷씬(복도 → 하늘) ─────────
 * R-10 엔딩 컷씬 뒤: 화면이 어두워졌다가 옥상으로 올라온 주인공이 무전으로 본부에 전용기 라이트닝을 보내 달라고 한다.
 * 라이트닝이 날아와 주인공 위에 멈추고, 주인공이 올라타 날아오르면 화면이 하얘지며 3스테이지 하늘(공중전)로 바뀐다.
 * 시간표(초): 0~1 어두워짐, 1 옥상, 1~1.6 밝아짐, 1.6~3.8 무전, 3.8~6.2 라이트닝 도착, 6.2~7.2 탑승,
 *   7.2~8.6 이륙(커지며 위로), 8.6 하늘로 바뀜, 8.6~9.4 밝아짐, 10 끝(카운트다운).
 */
export const LIGHTNING_TIME = 10;
const LT_ROOF = 1, LT_LIGHT = 1.6, LT_CALL = 3.8, LT_ARRIVE = 6.2, LT_BOARD = 7.2, LT_SWITCH = 8.6, LT_CLEAR = 9.4;

function startLightning(match) {
  const story = match.story;
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  story.banner = null;
  const hero = heroOf(match);
  match.cutscene = {
    kind: 'lightning', t: 0, scene: 'corridor', fade: 0, switched: false, flash: 0, called: false, landed: false,
    hero: { id: hero.id, x: ARENA_WIDTH / 2, y: RAIL_Y.earth, alpha: 1 },
    plane: { x: ARENA_WIDTH + 320, y: RAIL_Y.earth - 260, scale: 1.7, angle: -Math.PI * 0.75, visible: false },
    caption: '주인공: 끝이 아니야… 옥상으로 올라가자!',
  };
}

function updateLightning(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const ease = (k) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
  if (!c.switched) {
    c.fade = t < LT_ROOF ? t / LT_ROOF : t < LT_LIGHT ? 1 - (t - LT_ROOF) / (LT_LIGHT - LT_ROOF) : 0;
    if (t >= LT_ROOF) c.scene = 'roof';
    if (t >= LT_LIGHT && !c.called) {
      c.called = true;
      events.push({ type: 'radio', wave: match.story.wave });
    }
    if (t >= LT_LIGHT) c.caption = t < LT_CALL ? '주인공(무전): 본부! 여기는 옥상. 내 전용기 라이트닝을 보내 줘!' : t < LT_ARRIVE ? '본부(무전): 라이트닝 출격! 행운을 빈다.' : t < LT_BOARD ? '주인공: 좋아, 공중전 개시!' : '';
    const p = c.plane;
    if (t >= LT_CALL) {
      // 오른쪽 아래에서 날아와 주인공 위에 멈춘다
      p.visible = true;
      const k = ease((t - LT_CALL) / (LT_ARRIVE - LT_CALL));
      p.x = ARENA_WIDTH + 320 + (c.hero.x - ARENA_WIDTH - 320) * k;
      p.y = RAIL_Y.earth - 260 + 160 * k;
      p.angle = -Math.PI * 0.75 + Math.PI * 0.25 * k;
      if (k >= 1 && !c.landed) { c.landed = true; events.push({ type: 'land', x: p.x, y: p.y }); }
    }
    if (t >= LT_ARRIVE) c.hero.alpha = Math.max(0, 1 - (t - LT_ARRIVE) / (LT_BOARD - LT_ARRIVE)); // 올라탐
    if (t >= LT_BOARD) {
      // 이륙: 위로 날아오르며 커진다(하늘 높이), 끝에는 하얗게
      const k = ease((t - LT_BOARD) / (LT_SWITCH - LT_BOARD));
      p.y = RAIL_Y.earth - 100 - 500 * k;
      p.scale = 1.7 + 1.6 * k;
      c.flash = Math.max(0, (t - (LT_SWITCH - 0.5)) / 0.5);
      c.caption = '라이트닝 이륙!';
    }
    if (t >= LT_SWITCH) {
      c.switched = true;
      setupSky(match);
      events.push({ type: 'stage', stage: 'sky' }, ...humanHeroes(match).map((h) => ({ type: 'heal', playerId: h.id })));
    }
    return;
  }
  // 하늘: 하얀 화면이 걷히며 공중전 시작
  c.flash = Math.max(0, 1 - (t - LT_SWITCH) / (LT_CLEAR - LT_SWITCH));
  c.caption = `${STAGES.sky.num}스테이지 · ${STAGES.sky.name} — 공중전!`;
  if (t >= LIGHTNING_TIME) {
    match.cutscene = null;
    match.story.banner = banner(`${STAGES.sky.num}스테이지 · ${STAGES.sky.name}`, '보조무기 과냉각 · 아이템 미사일');
    match.phase = 'countdown';
    match.countdown = COUNTDOWN;
  }
}

/* ───────── 데스스타 엔딩 컷씬 ─────────
 * 데스스타를 쓰러뜨리면: 선체 여기저기서 연달아 폭발 → 비행선이 기울며 작아지고(떨어짐) 사라진다 →
 * 라이트닝이 승리의 옆돌기(롤)를 하며 날아오르고 "격추!" → 본부 무전(ISB 잔당이 차를 타고 도로로 달아난다) → 낙하산 컷씬.
 */
export const DEATHSTAR_CUTSCENE_TIME = 8.4;
const DS_BOOMS = 3.2, DS_FALL = 5.2, DS_ROLL = 7;

function startDeathstarCutscene(match) {
  const boss = match.players.find((p) => p.boss);
  const hero = heroOf(match, killerOf(match, boss));
  match.phase = 'cutscene';
  match.projectiles = [];
  match.story.banner = null;
  match.cutscene = {
    kind: 'deathstar', t: 0, heroId: hero.id, bossId: boss.id, booms: 0,
    ds: { x: boss.x, y: boss.y, scale: 1, alpha: 1, angle: 0 },
    hero: { x: hero.x, y: hero.y, roll: 0 },
    caption: `${DEATHSTAR_NAME}: 경고… 경고… 선체 손상 심각…`,
  };
}

function updateDeathstarCutscene(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const rng = match.story.rng;
  // 연달아 폭발
  while (t < DS_FALL && c.booms < Math.floor(t / 0.28)) {
    c.booms++;
    events.push({ type: 'explode', x: c.ds.x + (rng() - 0.5) * 460 * c.ds.scale, y: c.ds.y + 40 + (rng() - 0.5) * 140 * c.ds.scale, radius: 90 + rng() * 90 });
  }
  if (t >= DS_BOOMS) {
    // 기울며 작아지고(떨어짐) 흐려진다
    const k = Math.min(1, (t - DS_BOOMS) / (DS_FALL - DS_BOOMS));
    c.ds.angle = 0.35 * k;
    c.ds.scale = 1 - 0.7 * k;
    c.ds.alpha = 1 - k;
    if (k >= 1 && !c.gone) { c.gone = true; events.push({ type: 'cover-break', x: c.ds.x, y: c.ds.y }); }
    c.caption = t < DS_FALL ? '콰콰콰쾅!! 데스스타가 추락한다!' : c.caption;
  }
  if (t >= DS_FALL) {
    // 승리의 롤: 한 바퀴 옆으로 돌며 위로
    const k = Math.min(1, (t - DS_FALL) / (DS_ROLL - DS_FALL));
    c.hero.roll = k * Math.PI * 2;
    c.hero.y = RAIL_Y.earth - 260 * k;
    c.hero.x += (ARENA_WIDTH / 2 - c.hero.x) * Math.min(1, dt * 3);
    if (t >= DS_ROLL && !c.called) {
      c.called = true;
      events.push({ type: 'radio', wave: match.story.wave });
    }
    c.caption = t < DS_ROLL ? `주인공: 본부, ${DEATHSTAR_NAME} 격추!` : '본부(무전): 잠깐! ISB 잔당이 차를 타고 도로로 달아난다!';
  }
  if (t >= DEATHSTAR_CUTSCENE_TIME) startParachute(match);
}

/* ───────── 낙하산 컷씬(하늘 → 도로) ─────────
 * 데스스타 엔딩 컷씬 뒤: 라이트닝에서 주인공(2인 협동·AI 동료도)이 낙하산을 메고 뛰어내린다. 낙하산이 펼쳐지고
 * 비 내리는 밤 도시로 내려가는 동안 화면이 어두워지며 4스테이지 도로로 바뀐다(체력 100% 회복).
 * 밝아지면 위에서 낙하산을 타고 내려와 도로를 달리는 자기 차 지붕에 내려앉고, 낙하산은 뒤로 날아간다.
 * 시간표(초): 0~1.2 대사, 1.2~2 뛰어내림(라이트닝은 위로 날아감), 2 낙하산 펼침, 2~4 하강, 3.4~4 어두워짐,
 *   4 도로로 바뀜, 4~4.6 밝아짐, 4.6~6.8 차 위로 내려옴, 6.8~7.6 낙하산 접힘, 8.4 끝(카운트다운).
 */
export const PARACHUTE_TIME = 8.4;
const PC_JUMP = 1.2, PC_OPEN = 2, PC_DARK = 3.4, PC_SWITCH = 4, PC_LIGHT = 4.6, PC_LAND = 6.8, PC_FOLD = 7.6;
const PC_GAP = 0.3; // 여럿이면 차례로 뛰어내린다
const PC_FROM_Y = -140; // 도로에서 낙하산이 나타나는 높이(화면 위 밖)

function startParachute(match) {
  const story = match.story;
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  story.banner = null;
  const list = heroes(match);
  match.cutscene = {
    kind: 'parachute', t: 0, switched: false, fade: 0, opened: false,
    // 쓰러져 있던 동료도 함께 뛰어내린다(체력은 도로로 바뀔 때 회복)
    heroes: list.map((p, i) => ({
      id: p.id, x: p.x, y: p.y, planeX: p.x, planeY: p.y, planeAlpha: 1, chute: 0, jumped: false, landed: false,
      delay: (i * PC_GAP) / Math.max(1, list.length - 1) * Math.min(list.length - 1, 2), toX: p.x,
    })),
    caption: '주인공: 놈들을 놓칠 순 없지. 뛰어내린다!',
  };
}

function updateParachute(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  if (!c.switched) {
    for (const h of c.heroes) {
      const k = clamp01((t - PC_JUMP - h.delay) / (PC_SWITCH - PC_JUMP));
      if (k > 0 && !h.jumped) { h.jumped = true; events.push({ type: 'jump', playerId: h.id }); }
      // 뛰어내린 뒤 라이트닝은 위로 날아가 사라진다
      h.planeY = RAIL_Y.earth - 900 * ease(clamp01((t - PC_JUMP - h.delay) / 1.6));
      h.planeAlpha = 1 - clamp01((t - PC_JUMP - h.delay - 0.8) / 0.8);
      // 주인공: 위에서 내려다보므로 아래로 떨어질수록 작아진다(낙하산이 펴지면 천천히, 바람에 조금 밀림)
      h.chute = clamp01((t - PC_OPEN - h.delay) / 0.45);
      h.y = RAIL_Y.earth - 120 * ease(k);
      h.scale = 1 - 0.5 * ease(k);
    }
    if (!c.opened && t >= PC_OPEN) { c.opened = true; events.push({ type: 'chute' }); }
    c.fade = clamp01((t - PC_DARK) / (PC_SWITCH - PC_DARK));
    if (t >= PC_JUMP) c.caption = t < PC_OPEN ? '(휘이이잉—)' : '낙하산 펼쳐! 비 내리는 도시로…';
    if (t >= PC_SWITCH) {
      // 어두운 동안 도로로 바뀐다: 체력 회복, 무기는 땅에서 쓰던 것, 차들이 달리는 도로
      c.switched = true;
      setupRoad(match);
      events.push({ type: 'stage', stage: 'road' }, ...humanHeroes(match).map((h) => ({ type: 'heal', playerId: h.id })));
      for (const h of c.heroes) {
        const p = match.players.find((q) => q.id === h.id);
        Object.assign(h, { toX: p.x, x: p.x - 120, y: PC_FROM_Y, chute: 1, scale: 1, landed: false });
      }
    }
    return;
  }
  // 도로: 밝아지고, 위에서 낙하산을 타고 내려와 자기 차 지붕에 내려앉는다(바람에 밀려 비스듬히)
  c.fade = 1 - clamp01((t - PC_SWITCH) / (PC_LIGHT - PC_SWITCH));
  for (const h of c.heroes) {
    const k = clamp01((t - PC_LIGHT - h.delay) / (PC_LAND - PC_LIGHT - PC_GAP));
    h.y = PC_FROM_Y + (RAIL_Y.earth - PC_FROM_Y) * ease(k);
    h.x = h.toX - 120 * (1 - ease(k));
    if (k >= 1 && !h.landed) { h.landed = true; events.push({ type: 'land', x: h.x, y: h.y }); }
    // 내려앉으면 낙하산은 접히며 뒤로(왼쪽으로) 날아간다
    h.chute = h.landed ? 1 - clamp01((t - PC_LAND) / (PC_FOLD - PC_LAND)) : 1;
  }
  c.caption = t < PC_LIGHT + 0.8 ? `${STAGES.road.num}스테이지 · 비 내리는 밤의 ${STAGES.road.name}` : t < PC_LAND ? '주인공: 저 차들이다! 차 위로 내려간다!' : '주인공: 좋아, 끝까지 쫓아간다!';
  if (t >= PARACHUTE_TIME) {
    match.cutscene = null;
    match.story.banner = banner(`${STAGES.road.num}스테이지 · ${STAGES.road.name}`, '체력 100% 회복! 탱크 주의');
    match.phase = 'countdown';
    match.countdown = COUNTDOWN;
  }
}

/* ───────── 윌슨 요원 엔딩 컷씬(도로 보스) ─────────
 * 윌슨 요원을 쓰러뜨리면(건 카타 뒤): 차 지붕 위에서 비틀거리던 윌슨 요원의 차가 미끄러지며 뒤로 처지고,
 * 빙글 돌다 갓길에 부딪혀 폭발한다. 주인공 "본부, 윌슨 요원 처리." → 본부 "ISB 잔당이 눈 내리는 대교로!" → 대교 가는 길(drive).
 * 시간표(초): 0~1.2 비틀거림, 1.2~3.4 미끄러지며 뒤로 처짐(회전), 3.4 충돌·연쇄 폭발, 4.4~ 주인공 대사, 5.6~ 본부 무전, 7.6 끝.
 */
export const WILSON_CUTSCENE_TIME = 7.6;
const WS_SKID = 1.2, WS_CRASH = 3.4, WS_LINE = 4.4, WS_CALL = 5.6;

function startWilsonCutscene(match) {
  const boss = match.players.find((p) => p.boss);
  const hero = heroOf(match, killerOf(match, boss));
  match.phase = 'cutscene';
  match.projectiles = [];
  match.jet = null;
  match.story.banner = null;
  match.cutscene = {
    kind: 'wilson', t: 0, heroId: hero.id, bossId: boss.id, booms: 0,
    hero: { x: hero.x, y: hero.y, aim: Math.atan2(boss.y - hero.y, boss.x - hero.x), lunge: 0, weapon: hero.primary },
    car: { x: boss.x, y: boss.y, fromX: boss.x, fromY: boss.y, angle: 0, alpha: 1, scale: boss.scale },
    caption: `${WILSON_NAME}: 크윽… 내 로켓이…!`,
  };
}

function updateWilsonCutscene(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const car = c.car;
  const crashX = 220, crashY = 150; // 왼쪽 위 갓길 쪽
  if (t < WS_SKID) {
    car.angle = Math.sin(t * 18) * 0.06; // 비틀거림
  } else if (t < WS_CRASH) {
    // 미끄러지며 속도가 줄어 뒤(왼쪽)로 처지고 갓길 쪽으로 돈다
    const k = ease(clamp01((t - WS_SKID) / (WS_CRASH - WS_SKID)));
    car.x = car.fromX + (crashX - car.fromX) * k;
    car.y = car.fromY + (crashY - car.fromY) * k;
    car.angle = -k * Math.PI * 1.3;
    c.caption = '끼이이익—!! 윌슨 요원의 차가 미끄러진다!';
  }
  if (t >= WS_CRASH) {
    // 0.25초 간격으로 네 번 펑
    while (c.booms < 4 && t >= WS_CRASH + c.booms * 0.25) {
      const k = c.booms++;
      events.push({ type: 'explode', x: car.x + (k % 2 ? 50 : -40), y: car.y + (k - 1.5) * 20, radius: 140 + k * 30 });
      if (k === 0) events.push({ type: 'cover-break', x: car.x, y: car.y });
    }
    car.alpha = Math.max(0, 1 - (t - WS_CRASH) / 0.6);
    if (t >= WS_CALL && !c.called) {
      c.called = true;
      events.push({ type: 'radio', wave: match.story.wave });
    }
    c.caption = t < WS_LINE ? '콰콰쾅!!' : t < WS_CALL ? `주인공: 본부, ${WILSON_NAME} 처리!`
      : '본부(무전): 아직이다! ISB 잔당이 눈 내리는 대교로 모이고 있다!';
  }
  if (t >= WILSON_CUTSCENE_TIME) startDrive(match, events);
}

/* ───────── 대교 가는 길(도로 → 대교) ─────────
 * 윌슨 요원 엔딩 컷씬 뒤: 스테이지를 깼으니 체력 100% 회복(쓰러진 동료도 일어남). 지구방위팀 전원이 자기 차를 몰고 눈 내리는 길을
 * 달린다(위에서 내려다봄, 차는 화면 위쪽으로 달리고 길이 아래로 흘러감). 사람 주인공은 좌우 이동으로 핸들을 꺾어 길 위의
 * 구멍과 눈더미를 피하고, AI 동료는 스스로 피한다. 구멍에 빠지면 체력 DRIVE.damage가 깎이고(1 아래로는 안 깎임, 이 체력으로 대교에서
 * 싸운다), 눈더미에 부딪히면 잠깐 느려진다. DRIVE.time초쯤 달리면 대교 입구가 보이고, 들어서면 어두워지며 5스테이지 대교로 바뀐다.
 * 시간표: 0~DRIVE_INTRO 출발(대사, 구멍 없음) → 길(장애물) → 대교 입구 도착 → 어두워짐 → 대교 → 밝아짐 → 카운트다운.
 */
export const DRIVE_ROAD = { left: 300, right: 1300 }; // 길 양쪽 끝(그 밖은 가로등·눈 쌓인 갓길)
export const DRIVE_Y = 760;      // 차가 달리는 높이(화면 아래쪽)
export const DRIVE_CAR = { w: 84, l: 150 }; // 위에서 본 차(세로로 김)
const DRIVE_INTRO = 2.4;          // 출발 뒤 첫 장애물이 오기까지(초)
const DRIVE_ENTER = 420;          // 대교 입구를 지나 이만큼 더 달리면 어두워진다
const DRIVE_FADE = 0.7, DRIVE_LIGHT = 0.7, DRIVE_HOLD = 1.6;
const DRIVE_LOOK = 620;           // AI 동료가 앞을 살피는 거리
const DRIVE_LANES = 16;           // AI 동료가 견주어 보는 가로 자리 수
const DRIVE_HOLE = [26, 40];      // 구멍 반지름
const DRIVE_DRIFT = { rx: 70, ry: 30 }; // 눈더미 크기(반지름)
const DRIVE_GAP = 300;            // 장애물끼리 앞뒤로 떨어진 최소 거리

/** 대교 가는 길 길이(대교 입구까지 달리는 거리) */
export const driveLength = () => DRIVE.time * DRIVE.speed;

function startDrive(match, events) {
  const story = match.story;
  match.players = match.players.filter((p) => p.team !== 'isb');
  story.brains = [];
  match.projectiles = [];
  match.jet = null;
  story.banner = null;
  const list = heroes(match);
  // 스테이지를 깼으니 체력 100% 회복(대교 가는 길의 구멍에서 깎인 체력은 대교로 이어진다)
  for (const p of list) Object.assign(p, { hp: p.maxHp, alive: true, hurt: 0, dash: null });
  events.push(...humanHeroes(match).map((h) => ({ type: 'heal', playerId: h.id })));
  const length = driveLength();
  const rng = story.rng;
  const obstacles = [];
  const from = DRIVE_INTRO * DRIVE.speed, to = length - 500;
  // 장애물은 길을 따라 고르게(앞뒤로 DRIVE_GAP 넘게 떨어뜨려) 놓아, 두 장애물 사이에 갇혀 못 빠져나가는 곳이 없게 한다
  const holes = Math.round(((to - from) / 1000) * DRIVE.holes), drifts = Math.round(((to - from) / 1000) * DRIVE.drifts);
  const kinds = [...Array(holes).fill('hole'), ...Array(drifts).fill('drift')];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const spacing = (to - from) / Math.max(1, kinds.length);
  kinds.forEach((kind, i) => {
    const d = from + (i + 0.5) * spacing + (rng() - 0.5) * Math.max(0, spacing - DRIVE_GAP);
    const x = DRIVE_ROAD.left + 60 + rng() * (DRIVE_ROAD.right - DRIVE_ROAD.left - 120);
    obstacles.push(kind === 'hole' ? { kind, d, x, r: DRIVE_HOLE[0] + rng() * (DRIVE_HOLE[1] - DRIVE_HOLE[0]) } : { kind, d, x, ...DRIVE_DRIFT });
  });
  const gap = Math.min(220, (DRIVE_ROAD.right - DRIVE_ROAD.left - 200) / Math.max(1, list.length - 1));
  match.cutscene = {
    kind: 'drive', t: 0, dist: 0, length, obstacles, slow: 0, fade: 0, switched: false, arrived: false, holes: 0,
    cars: list.map((p, i) => {
      const x = (DRIVE_ROAD.left + DRIVE_ROAD.right) / 2 + (i - (list.length - 1) / 2) * gap;
      return { id: p.id, x, home: x, steer: 0, safe: 0, bump: 0, skid: 0, ai: !!p.ai };
    }),
    caption: `주인공: ${WILSON_NAME} 처리 완료! 이제 눈 내리는 대교로 간다!`,
  };
}

/** 차 car가 장애물 o에 닿았는지(위에서 본 차 사각형과 구멍 원·눈더미 타원을 사각형으로 어림). margin만큼 넉넉히 볼 수 있다. */
function driveTouch(c, car, o, margin = 0) {
  const dy = Math.abs(o.d - c.dist), dx = Math.abs(o.x - car.x);
  const rx = o.kind === 'hole' ? o.r * 0.8 : o.rx * 0.85, ry = o.kind === 'hole' ? o.r * 0.8 : o.ry;
  return dx < DRIVE_CAR.w / 2 + rx + margin && dy < DRIVE_CAR.l / 2 + ry + margin;
}

/**
 * AI 동료의 핸들: 길을 가로로 여러 자리(DRIVE_LANES)로 나눠, 앞으로 DRIVE_LOOK 안에 오는 장애물과 겹치는 자리는 피하고
 * (가까운 장애물일수록 크게 피함) 지금 자리에서 가까운 곳을 골라 그쪽으로 핸들을 꺾는다. 그 자리까지 옆으로 가는 동안
 * 장애물에 닿게 되면(그때 장애물이 올 자리를 따져 봄) 그 자리는 고르지 않는다.
 */
function driveSteerAI(c, car) {
  // 아직 다 지나가지 않은 장애물(차 꽁무니보다 앞에 걸친 것)만 본다
  const ahead = c.obstacles.filter((o) => o.d - c.dist > -(DRIVE_CAR.l / 2 + (o.ry ?? o.r) + 14) && o.d - c.dist < DRIVE_LOOK);
  const covers = (o, x) => Math.abs(o.x - x) < DRIVE_CAR.w / 2 + (o.r ?? o.rx) + 26;
  // 옆으로 x까지 가는 길에 닿는 장애물이 있는지(여유를 조금 두고)
  const sweepHits = (x) => {
    for (let px = car.x; Math.abs(px - car.x) <= Math.abs(x - car.x); px += Math.sign(x - car.x) * 10 || 10) {
      const lead = (DRIVE.speed * Math.abs(px - car.x)) / DRIVE.steer;
      const at = { x: px };
      if (ahead.some((o) => driveTouch({ dist: c.dist + lead }, at, o, 14))) return true;
      if (px === x) break;
    }
    return false;
  };
  let best = null;
  for (let i = 0; i <= DRIVE_LANES; i++) {
    const x = DRIVE_ROAD.left + DRIVE_CAR.w / 2 + ((DRIVE_ROAD.right - DRIVE_ROAD.left - DRIVE_CAR.w) * i) / DRIVE_LANES;
    // 가까울수록·원래 자리일수록 좋고, 길 끝은 피할 곳이 한쪽뿐이라 꺼린다
    const edge = Math.min(x - DRIVE_ROAD.left, DRIVE_ROAD.right - x);
    let cost = Math.abs(x - car.x) * 0.02 + Math.abs(x - car.home) * 0.01 + Math.max(0, 200 - edge) * 0.4;
    for (const o of ahead) if (covers(o, x)) cost += 1000 * (1 - Math.max(0, o.d - c.dist) / (DRIVE_LOOK * 1.2));
    if (best && cost >= best.cost) continue;
    if (Math.abs(x - car.x) > 8 && sweepHits(x)) continue;
    best = { x, cost };
  }
  const dx = (best?.x ?? car.x) - car.x;
  return Math.abs(dx) < 8 ? 0 : Math.max(-1, Math.min(1, dx / 40));
}

function updateDrive(match, dt, events, inputs) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const story = match.story;
  if (!c.switched) {
    // 출발할 때는 천천히 속도를 올리고, 눈더미에 부딪히면 잠깐 느려진다
    c.slow = Math.max(0, c.slow - dt);
    const speed = DRIVE.speed * Math.min(1, 0.35 + t / 1.2) * (c.slow > 0 ? 0.55 : 1);
    c.dist += speed * dt;
    for (const car of c.cars) {
      const p = match.players.find((q) => q.id === car.id);
      car.safe = Math.max(0, car.safe - dt);
      car.bump = Math.max(0, car.bump - dt);
      car.skid = Math.max(0, car.skid - dt);
      const axis = c.arrived ? Math.sign(car.home - car.x) * (Math.abs(car.home - car.x) > 8 ? 0.5 : 0)
        : car.ai ? driveSteerAI(c, car) : Math.max(-1, Math.min(1, inputs?.[car.id]?.moveAxis ?? 0));
      car.steer = axis;
      car.x = Math.min(DRIVE_ROAD.right - DRIVE_CAR.w / 2, Math.max(DRIVE_ROAD.left + DRIVE_CAR.w / 2, car.x + axis * DRIVE.steer * dt));
      if (car.safe > 0 || !p) continue;
      const o = c.obstacles.find((q) => driveTouch(c, car, q));
      if (!o) continue;
      car.safe = DRIVE.safe;
      if (o.kind === 'hole') {
        // 구멍: 덜컹! 체력이 깎인다(대교 가는 길에서는 쓰러지지 않는다)
        const dealt = Math.min(DRIVE.damage, p.hp - 1);
        p.hp -= dealt;
        p.hurt = 0.3;
        car.bump = 0.35;
        if (!car.ai) c.holes++;
        if (match.stats?.[p.id]) match.stats[p.id].taken += dealt;
        events.push({ type: 'bump', playerId: p.id, x: car.x, y: DRIVE_Y }, { type: 'hit', x: car.x, y: DRIVE_Y - 40, damage: dealt });
      } else {
        // 눈더미: 퍽! 눈보라가 일며 잠깐 느려지고 차가 미끄러진다
        c.slow = 0.6;
        car.skid = 0.5;
        events.push({ type: 'drift', playerId: p.id, x: car.x, y: DRIVE_Y });
      }
    }
    if (t < DRIVE_INTRO) c.caption = `주인공: ${WILSON_NAME} 처리 완료! 이제 눈 내리는 대교로 간다!`;
    else if (!c.arrived) c.caption = c.dist < c.length * 0.35 ? '좌우로 핸들을 꺾어 길 위의 구멍을 피하라!' : `대교까지 ${Math.max(0, Math.ceil((c.length - c.dist) / 10))}m`;
    if (!c.arrived && c.dist >= c.length) {
      c.arrived = true;
      events.push({ type: 'alarm', boss: false });
    }
    if (c.arrived) {
      c.caption = '눈 내리는 대교 도착!';
      c.fade = Math.min(1, Math.max(0, (c.dist - c.length - DRIVE_ENTER) / (DRIVE.speed * DRIVE_FADE)));
      if (c.fade >= 1) {
        // 어두운 동안 대교로 바뀐다: 차를 세우고 내려 선다(체력은 그대로)
        c.switched = true;
        c.switchAt = t;
        setupBridge(match, { heal: false });
        events.push({ type: 'stage', stage: 'bridge' });
      }
    }
    return;
  }
  c.fade = 1 - Math.min(1, (t - c.switchAt) / DRIVE_LIGHT);
  c.caption = `${STAGES.bridge.num}스테이지 · 눈 내리는 ${STAGES.bridge.name}`;
  if (t - c.switchAt >= DRIVE_LIGHT + DRIVE_HOLD) {
    match.cutscene = null;
    const hurt = c.holes ? `구멍 ${c.holes}번 · 체력은 그대로` : '구멍을 모두 피했다!';
    story.banner = banner(`${STAGES.bridge.num}스테이지 · ${STAGES.bridge.name}`, `${hurt} · 다리가 열리면 배의 대포 주의`);
    match.phase = 'countdown';
    match.countdown = COUNTDOWN;
  }
}

/* ───────── 존슨 요원 엔딩 컷씬(대교 보스) ─────────
 * 존슨 요원을 쓰러뜨리면(건 카타 뒤): 비틀거리던 존슨 요원이 얼어붙은 다리 위에서 미끄러져 빙글 돌며 가까운 난간 쪽으로 밀려가고,
 * 난간 너머 강으로 떨어진다(풍덩!). 주인공 "본부, 존슨 요원 처리. 이번엔 정말 임무 완료!" → 결과(지구방위팀 승리, 스토리 클리어).
 * 시간표(초): 0~1.2 비틀거림, 1.2~3.2 얼음에 미끄러짐, 3.2~3.9 강으로 떨어짐, 3.9 풍덩, 4.6~ 주인공 대사, 7.5 끝.
 */
export const JOHNSON_CUTSCENE_TIME = 7.5;
const JS_SLIP = 1.2, JS_FALL = 3.2, JS_SPLASH = 3.9, JS_LINE = 4.6;

function startJohnsonCutscene(match) {
  const boss = match.players.find((p) => p.boss);
  const hero = heroOf(match, killerOf(match, boss));
  match.phase = 'cutscene';
  match.projectiles = [];
  match.jet = null;
  match.story.banner = null;
  match.story.sniper = null;
  const edge = boss.x < ARENA_WIDTH / 2 ? 24 : ARENA_WIDTH - 24; // 가까운 난간 쪽으로 미끄러진다
  match.cutscene = {
    kind: 'johnson', t: 0, heroId: hero.id, bossId: boss.id, splashed: false,
    hero: { x: hero.x, y: hero.y, aim: Math.atan2(boss.y - hero.y, boss.x - hero.x), lunge: 0, weapon: hero.primary },
    johnson: { x: boss.x, y: boss.y, fromX: boss.x, edge, angle: 0, alpha: 1, base: boss.scale, scale: boss.scale },
    caption: `${JOHNSON_NAME}: 크윽… 내 조준이… 빗나가다니…`,
  };
}

function updateJohnsonCutscene(match, dt, events) {
  const c = match.cutscene;
  const t = (c.t += dt);
  const j = c.johnson;
  if (t < JS_SLIP) {
    j.angle = Math.sin(t * 16) * 0.12; // 비틀거림
  } else if (t < JS_FALL) {
    // 얼음에 미끄러지며 빙글 돌아 난간 쪽으로
    const k = ease(clamp01((t - JS_SLIP) / (JS_FALL - JS_SLIP)));
    j.x = j.fromX + (j.edge - j.fromX) * k;
    j.angle = Math.sign(j.edge - j.fromX) * k * Math.PI * 3;
    c.caption = '미끄덩—!! 얼어붙은 다리에서 미끄러진다!';
  } else {
    // 난간 너머 강으로 떨어지며 작아진다
    const k = clamp01((t - JS_FALL) / (JS_SPLASH - JS_FALL));
    j.scale = j.base * (1 - 0.8 * k);
    j.alpha = 1 - k;
    if (t < JS_SPLASH) c.caption = `${JOHNSON_NAME}: 으아아아…!`;
  }
  if (t >= JS_SPLASH && !c.splashed) {
    c.splashed = true;
    events.push({ type: 'splash', x: j.x, y: j.y + 30 });
  }
  if (t >= JS_SPLASH) {
    c.caption = t < JS_LINE ? '풍덩!!' : t < JOHNSON_CUTSCENE_TIME - 0.8
      ? `주인공: 본부, ${JOHNSON_NAME} 처리. 이번엔 정말 임무 완료!` : `${JOHNSON_NAME}을 물리쳤다! 스토리 클리어!`;
  }
  if (t >= JOHNSON_CUTSCENE_TIME) {
    match.cutscene.done = true;
    match.phase = 'result';
    match.winner = 'earth';
    events.push({ type: 'result', winner: 'earth' });
  }
}

/* ───────── 처치 컷씬(킬캠) ─────────
 * 스토리 모드에서 요원을 쓰러뜨릴 때마다 경기가 잠깐 멈추고 카메라가 쓰러진 요원을 확대하며 마지막 한마디가 나온다.
 * 웨이브의 마지막 요원이면 웨이브마다 다른 장면(WAVES의 end)이 이어진다(보스는 엔딩 컷씬).
 *   옥상 1웨이브: 쓰러진 요원이 무전기로 본부에 지원 요청 → 헬리콥터가 오는 이유
 *   옥상 2웨이브: 카메라가 주인공에게 넘어가 한마디
 *   옥상 3웨이브: 화면이 붉어지고 스미스 요원이 무전으로 경고 → 중간보스(도로 3웨이브는 윌슨 요원이 같은 방식으로)
 *   복도 1웨이브: 요원이 무전으로 "요원들은 복도로 와라!"
 *   복도 2웨이브: 첫 요원은 "나 이제 승급인데!!!", 마지막 요원 뒤 주인공이 "에잇크."
 *   복도 3웨이브: 주인공 "이 정도냐? 들어와—" (쿠쿵!) "…이게 뭐야?" → 천장이 부서지며 R-10
 *   대교 1웨이브: 요원마다 기획서의 한마디, 마지막 요원은 무전으로 공수 요원 추가 투입 요청 / 3웨이브: 존슨 요원에게 지원 요청
 * 장면은 shots 목록: { until(초), focus('victim'|'hero'|null), zoom, caption, mode, bubble }. 앞에서부터 until까지 그 장면.
 * R-10이 내려앉을 때의 도발 장면(startTaunt)도 같은 방식으로 보여 준다.
 */
export const LAST_WORDS = [
  '으윽… 보고서를… 아직 못 썼는데…',
  '내 선글라스가… 깨졌어…',
  '이건… 연습이었다…',
  '다음 생엔… 지구방위팀으로…',
  'ISB… 만세…',
  '월급이… 이것밖에 안 되는데…',
  '엄마… 나 옥상이야…',
  '조금만… 쉬었다 갈게…',
];
const KILL_TIME = 1.4;

function killcamShots(end, line) {
  const kill = { until: KILL_TIME, focus: 'victim', zoom: 1.8, caption: `요원: ${line}`, mode: 'kill' };
  switch (end) {
    case 'radio':
      return [kill,
        { until: 2.4, focus: 'victim', zoom: 2.1, caption: '(치지직…) 요원이 무전기를 꺼낸다', mode: 'radio', bubble: '치지직…' },
        { until: 3.9, focus: 'victim', zoom: 2.1, caption: '요원(무전): 본부… 지원 요청… 헬기를 보내라…', mode: 'radio', bubble: '지원 요청!' }];
    case 'hero':
      return [kill, { until: 3.4, focus: 'hero', zoom: 1.7, caption: '주인공: 아직 몸풀기도 안 끝났다고!', mode: 'hero' }];
    case 'smith':
      return [kill,
        { until: 2.4, focus: null, zoom: 1, caption: '(치지직…) 낯선 무전이 끼어든다…', mode: 'smith' },
        { until: 4.4, focus: null, zoom: 1, caption: `${BOSS_NAME}(무전): 쓸모없는 녀석들… 내가 직접 상대해 주지.`, mode: 'smith' }];
    case 'corridor-call':
      return [kill,
        { until: 2.4, focus: 'victim', zoom: 2.1, caption: '(치지직…) 요원이 무전기를 꺼낸다', mode: 'radio', bubble: '치지직…' },
        { until: 4.0, focus: 'victim', zoom: 2.1, caption: '요원(무전): 요원들은 복도로 와라!', mode: 'radio', bubble: '복도로 와라!' }];
    case 'road-radio':
      return [kill,
        { until: 2.4, focus: 'victim', zoom: 2.1, caption: '(치지직…) 요원이 무전기를 꺼낸다', mode: 'radio', bubble: '치지직…' },
        { until: 4.0, focus: 'victim', zoom: 2.1, caption: '요원(무전): 추격대! 전부 따라붙어!', mode: 'radio', bubble: '따라붙어!' }];
    case 'wilson':
      return [kill,
        { until: 2.4, focus: null, zoom: 1, caption: '(치지직…) 낯선 무전이 끼어든다…', mode: 'smith', portrait: 'wilson' },
        { until: 4.4, focus: null, zoom: 1, caption: `${WILSON_NAME}(무전): 추격대가 당했나… 내 RPG 두 자루로 끝내 주지.`, mode: 'smith', portrait: 'wilson' }];
    case 'bridge-radio':
      return [kill,
        { until: 2.4, focus: 'victim', zoom: 2.1, caption: '(치지직…) 요원이 무전기를 꺼낸다', mode: 'radio', bubble: '치지직…' },
        { until: 4.0, focus: 'victim', zoom: 2.1, caption: '요원(무전): 대교에 공수 요원 추가 투입! 낙하산 준비!', mode: 'radio', bubble: '추가 투입!' }];
    case 'johnson-call':
      return [kill,
        { until: 2.4, focus: 'victim', zoom: 2.1, caption: '(치지직…) 요원이 무전기를 꺼낸다', mode: 'radio', bubble: '치지직…' },
        { until: 4.0, focus: 'victim', zoom: 2.1, caption: `요원(무전): ${JOHNSON_NAME}님… 저격 지원을…!`, mode: 'radio', bubble: '지원을…!' }];
    case 'eikk':
      return [kill, { until: 3.2, focus: 'hero', zoom: 1.8, caption: '주인공: 에잇크.', mode: 'sigh' }];
    case 'rumble':
      return [kill,
        { until: 3.2, focus: 'hero', zoom: 1.7, caption: '주인공: 이 정도냐? 들어와—', mode: 'hero' },
        { until: 4.4, focus: null, zoom: 1, caption: '(쿠쿵!)', mode: 'rumble' },
        { until: 5.8, focus: 'hero', zoom: 1.8, caption: '주인공: …이게 뭐야?', mode: 'what' }];
    default:
      return [kill];
  }
}

/** 쓰러진 요원 victim으로 킬캠을 시작한다. waveEnd면 그 웨이브의 마무리 장면까지. */
export function startKillcam(match, victim, waveEnd) {
  const story = match.story;
  const wave = WAVES[story.wave];
  const line = victim.lastWords ?? (!waveEnd && wave.killLine ? wave.killLine
    : LAST_WORDS[Math.floor(story.rng() * LAST_WORDS.length) % LAST_WORDS.length]);
  const hero = heroOf(match, killerOf(match, victim)); // 2인 협동이면 쓰러뜨린 쪽 주인공을 비춘다
  const shots = killcamShots(waveEnd ? wave.end : null, line);
  match.phase = 'killcam';
  match.killcam = {
    t: 0, duration: shots.at(-1).until, shots, shot: shots[0], victimId: victim.id,
    victim: { x: victim.x, y: victim.y }, hero: { x: hero.x, y: hero.y }, waveEnd, wave: story.wave, cues: new Set(),
  };
}

/** R-10이 천장에서 내려앉으면: 경기가 잠깐 멈추고 R-10을 확대하며 도발한다. */
function startTaunt(match) {
  const r10 = match.players.find((p) => p.boss);
  const hero = heroOf(match);
  const shots = [
    { until: 1.3, focus: 'victim', zoom: 1.4, caption: 'R-10: 넌 나를 이길 수 없음!', mode: 'taunt', bubble: '삐빅!' },
    { until: 2.8, focus: 'victim', zoom: 1.5, caption: 'R-10: 넌 나를 이길 수 없음! 도발하기!', mode: 'taunt', bubble: '도발하기!' },
  ];
  match.phase = 'killcam';
  match.killcam = {
    t: 0, duration: shots.at(-1).until, shots, shot: shots[0], victimId: r10.id,
    victim: { x: r10.x, y: r10.y }, hero: { x: hero.x, y: hero.y }, waveEnd: false, wave: match.story.wave, cues: new Set(),
  };
}

/**
 * 존슨 요원이 낙하산으로 다리 위에 내려앉으면: 경기가 잠깐 멈추고 존슨 요원을 확대해 "내가 처리하지… 멍청이들…" 하고,
 * 빨간 조준선 세 줄을 그으며 저격총을 쏜다(연출, 피해 없음). 끝나면 보스전.
 */
function startJohnsonTaunt(match) {
  const boss = match.players.find((p) => p.boss);
  const hero = heroOf(match);
  const shots = [
    { until: 1.5, focus: 'victim', zoom: 1.6, caption: `${JOHNSON_NAME}: 내가 처리하지…`, mode: 'johnson', bubble: '내가 처리하지…' },
    { until: 3.0, focus: 'victim', zoom: 1.6, caption: `${JOHNSON_NAME}: …멍청이들.`, mode: 'johnson', bubble: '멍청이들…' },
    { until: 4.3, focus: null, zoom: 1, caption: '탕! 탕! 탕! 저격총 3발 — 빨간 선을 피해라!', mode: 'johnson-shot' },
  ];
  match.phase = 'killcam';
  match.killcam = {
    t: 0, duration: shots.at(-1).until, shots, shot: shots[0], victimId: boss.id,
    victim: { x: boss.x, y: boss.y }, hero: { x: hero.x, y: hero.y }, waveEnd: false, wave: match.story.wave, cues: new Set(),
  };
}

/** 킬캠 한 틱. 장면이 바뀔 때 효과음 이벤트를 내고, 끝나면 경기로 돌아간다. */
export function updateKillcam(match, dt, events) {
  const k = match.killcam;
  k.t += dt;
  k.shot = k.shots.find((s) => k.t < s.until) ?? k.shots.at(-1);
  const cue = (name) => {
    if (k.cues.has(name)) return;
    k.cues.add(name);
    events.push({ type: name, wave: k.wave });
  };
  if (k.shots[0].mode === 'kill') cue('killcam');
  if (k.shot.mode === 'radio' || k.shot.mode === 'smith') cue('radio');
  if (k.shot.mode === 'smith' && k.t >= KILL_TIME + 1) cue('smith-voice');
  if (k.shot.mode === 'hero') cue('hero-pose');
  if (k.shot.mode === 'sigh') cue('sigh');
  if (k.shot.mode === 'rumble') cue('rumble');
  if (k.shot.mode === 'what') cue('what');
  if (k.shot.mode === 'taunt') cue('taunt');
  if (k.shot.mode === 'johnson') cue('smith-voice');
  if (k.shot.mode === 'johnson-shot') cue('johnson-shot');
  if (k.t >= k.duration) {
    match.killcam = null;
    match.phase = 'playing';
  }
}

/**
 * 총기 개조(개조 모드). 작업실에서 랜덤 뽑기로 파츠(개머리판·총구·스코프·탄창·총 색깔)를 뽑아 배낭에 모으고,
 * 총마다 하나씩 장착한다. 파츠는 모양만 바꾸고(게임 수치는 그대로) 1인칭 화면의 손에 든 총에도 보인다.
 *
 * 뽑기는 1번에 1코인. 코인은 스토리 모드에서 스테이지를 깰 때마다 1개씩 바로 들어온다(중간에 그만둬도 이미 받은 코인은 남는다).
 * 파츠 하나는 { id, slot, grade, seed, name }. 디자인(종류·길이·색·무늬·발광 등)은 seed로 그때그때 만들어 낸다(designOf).
 * 같은 seed면 늘 같은 모양이라 저장은 seed만 하면 되고, 뽑을 때마다 새 seed라 디자인이 계속 새로 나온다.
 * 등급이 높을수록 종류가 다양해지고(소음기·드럼 탄창·열상 조준경…) 재질·무늬·금빛·발광 장식이 붙어 더 멋있어진다.
 */

import { WEAPONS, PRIMARY_IDS, SECONDARY_IDS, FREE_WEAPONS, UNLOCK_PRICE } from './config.js';
import { ACCOUNTS } from './rank.js';

export const GRADES = [
  { id: 'common', name: '일반', color: '#A7ADB7', weight: 60 },
  { id: 'uncommon', name: '희귀', color: '#4CC26A', weight: 25 },
  { id: 'rare', name: '레어', color: '#4C8DFF', weight: 11 },
  { id: 'elite', name: '엘리트', color: '#FFB020', weight: 4 },
];
export const GRADE = Object.fromEntries(GRADES.map((g, i) => [g.id, { ...g, rank: i }]));
/** 전설 등급: 뽑기에는 나오지 않고 상점에서 전설 무기(새 주무기)로만 산다 */
GRADE.legendary = { id: 'legendary', name: '전설', color: '#B45CFF', weight: 0, rank: GRADES.length };

export const PART_SLOTS = [
  { id: 'stock', name: '개머리판', icon: '▰' },
  { id: 'muzzle', name: '총구', icon: '◉' },
  { id: 'scope', name: '스코프', icon: '⊕' },
  { id: 'mag', name: '탄창', icon: '▮' },
  { id: 'skin', name: '총 색깔', icon: '◆' },
];
export const SLOT = Object.fromEntries(PART_SLOTS.map((s) => [s.id, s]));

/** 개조할 수 있는 총과 그 총에 붙일 수 있는 파츠 칸 */
export const MOD_WEAPONS = {
  rifle: ['stock', 'muzzle', 'scope', 'mag', 'skin'],
  smg: ['stock', 'muzzle', 'scope', 'mag', 'skin'],
  sniper: ['stock', 'muzzle', 'scope', 'mag', 'skin'],
  shotgun: ['stock', 'muzzle', 'scope', 'skin'],
  pistol: ['muzzle', 'scope', 'mag', 'skin'],
  dual: ['muzzle', 'scope', 'mag', 'skin'],
  rpg: ['scope', 'skin'],
  crossbow: ['scope', 'skin'],
  // 전설 무기(상점에서 산 뒤에만 작업실에 나온다)
  energyrifle: ['stock', 'muzzle', 'scope', 'skin'],
  energydual: ['muzzle', 'scope', 'skin'],
  frostburst: ['skin'],
};
/** 상점 총기 스킨을 나눠 주는 총 8가지(전설 무기는 빼고, 목록이 바뀌지 않게 고정) */
const SKIN_WEAPONS = ['rifle', 'smg', 'sniper', 'shotgun', 'pistol', 'dual', 'rpg', 'crossbow'];
export const canMount = (weapon, slot) => !!MOD_WEAPONS[weapon]?.includes(slot);
/** 뽑기 1번에 드는 코인 */
export const DRAW_COST = 1;
/**
 * 처음 시작할 때 주는 기본 코인(50). 예전부터 하던 저장에도 한 번만 주고, 예전에 더 적게(10코인) 받았으면 모자란 만큼만 더 준다.
 */
export const STARTER_COINS = 50;

/** 0~1 난수(시드 고정). mulberry32 */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];
const between = (rng, a, b) => a + (b - a) * rng();
const hsl = (h, s, l) => `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;

/** 무게(weight)대로 등급을 고른다 */
export function rollGrade(rng) {
  const total = GRADES.reduce((n, g) => n + g.weight, 0);
  let r = rng() * total;
  for (const g of GRADES) { r -= g.weight; if (r < 0) return g.id; }
  return GRADES[0].id;
}

// ── 디자인 ──
/** 등급별로 나올 수 있는 종류(높은 등급은 아래 등급 종류도 더 멋진 모양으로 나온다) */
const KINDS = {
  muzzle: {
    common: ['flash', 'brake'],
    uncommon: ['flash', 'brake', 'comp'],
    rare: ['comp', 'suppressor', 'brake'],
    elite: ['suppressor', 'brake', 'comp'],
  },
  scope: {
    common: ['dot', 'iron'],
    uncommon: ['dot', 'holo'],
    rare: ['holo', 'acog', 'long'],
    elite: ['long', 'thermal', 'acog'],
  },
  stock: {
    common: ['fixed', 'folding'],
    uncommon: ['skeleton', 'fixed', 'folding'],
    rare: ['precision', 'skeleton'],
    elite: ['precision', 'wing'],
  },
  mag: {
    common: ['straight', 'curved'],
    uncommon: ['extended', 'coupled'],
    rare: ['drum', 'extended', 'coupled'],
    elite: ['drum', 'casket'],
  },
  skin: {
    common: ['solid'],
    uncommon: ['twotone', 'solid'],
    rare: ['camo', 'tiger', 'digital', 'carbon'],
    elite: ['gold', 'chrome', 'neon', 'dragon'],
  },
};
const KIND_NAME = {
  flash: '소염기', brake: '머즐 브레이크', comp: '보정기', suppressor: '소음기',
  dot: '도트 사이트', iron: '접이식 가늠자', holo: '홀로그램 사이트', acog: '프리즘 조준경', long: '장거리 스코프', thermal: '열상 스코프',
  fixed: '고정식 개머리판', folding: '접이식 개머리판', skeleton: '스켈레톤 개머리판', precision: '정밀 개머리판', wing: '윙 개머리판',
  straight: '표준 탄창', curved: '곡선 탄창', extended: '확장 탄창', coupled: '쌍탄창', drum: '드럼 탄창', casket: '4열 탄창',
  solid: '단색', twotone: '투톤', camo: '위장 무늬', tiger: '호랑이 줄무늬', digital: '디지털 위장', carbon: '카본',
  gold: '황금', chrome: '크롬', neon: '네온', dragon: '용비늘',
};
const ADJ = {
  common: ['표준', '강철', '훈련용', '기본형', '야전'],
  uncommon: ['전술', '정찰', '특수', '야간', '돌격'],
  rare: ['코발트', '스펙터', '사이클론', '블루 팬서', '썬더'],
  elite: ['황금 용', '피닉스', '오메가', '프레데터', '레전드'],
};
/** 등급별 장식 색 */
const ACCENTS = {
  common: ['#3A3D43', '#5A5F68', '#4A4F57'],
  uncommon: ['#2F8F4E', '#3AA0A0', '#C08A2E', '#7A8A3A'],
  rare: ['#3D7BFF', '#9B4DFF', '#00C2FF', '#FF4FA0'],
  elite: ['#FFB020', '#FF3B30', '#00E5FF', '#B45CFF'],
};
const BASES = {
  common: ['#1E1F23', '#3B3F45', '#5C4A32', '#4B5530', '#8C8577', '#D8D4CA'],
  uncommon: ['#1E1F23', '#2B3A2F', '#3A2F28', '#2A3140', '#6E6252'],
};

/** 파츠 디자인 값(3D로 만들 때 쓴다). 같은 item이면 늘 같은 값 */
export function designOf(item) {
  const rng = seededRng(item.seed ^ 0x9e3779b9);
  const grade = item.grade;
  const rank = GRADE[grade]?.rank ?? 0;
  const kind = pick(rng, KINDS[item.slot][grade]);
  const accent = pick(rng, ACCENTS[grade]);
  const metal = rank >= 3 ? pick(rng, ['#C9A24A', '#D8DCE4', '#2A2C31']) : rank >= 2 ? pick(rng, ['#2A2C31', '#3A4250', '#5A6070']) : pick(rng, ['#2A2C31', '#34373D']);
  const d = {
    kind, rank, accent, metal,
    glow: rank >= 3 ? accent : null, // 엘리트: 빛나는 장식
    detail: rank, // 홈·링·나사 같은 잔장식 수
    length: between(rng, 0.85, 1.25),
    thick: between(rng, 0.9, 1.15),
    rings: Math.floor(between(rng, 1, 2 + rank * 1.5)),
    ports: Math.floor(between(rng, 2, 4 + rank * 2)),
  };
  if (item.slot === 'skin') {
    const hue = rng() * 360;
    d.base = rank <= 1 ? pick(rng, BASES[grade]) : kind === 'gold' ? '#C9A24A' : kind === 'chrome' ? '#D9DDE4' : hsl(hue, rank >= 3 ? 30 : 25, rank >= 3 ? 14 : 30);
    d.second = kind === 'twotone' ? pick(rng, ['#C9B48A', '#7A8A5A', '#A8B0BA', '#C0603A', '#3A6EA8']) : hsl((hue + 40) % 360, 30, 22);
    d.pattern = [hsl(hue, 35, 38), hsl((hue + 25) % 360, 40, 22), hsl((hue + 330) % 360, 30, 50)];
    d.metalColor = kind === 'gold' ? '#F7CC5E' : kind === 'chrome' ? '#E6E9EE' : kind === 'dragon' ? '#2A1A12' : rank >= 2 ? hsl(hue, 15, 22) : '#25272C';
    d.shine = kind === 'gold' || kind === 'chrome' ? 1 : kind === 'carbon' ? 0.5 : rank >= 2 ? 0.6 : 0.3;
    d.scale = between(rng, 0.7, 1.4);
  }
  return d;
}

/** 파츠 이름(등급 형용사 + 종류 + 모델 번호) */
export function nameOf(item) {
  const rng = seededRng(item.seed ^ 0x51ed27);
  const d = designOf(item);
  const code = `${pick(rng, ['Mk.', 'X-', 'R-', 'V', 'S-', 'Z-'])}${Math.floor(rng() * 9) + 1}${item.grade === 'elite' ? pick(rng, ['', ' 커스텀', ' 리미티드']) : ''}`;
  return `${pick(rng, ADJ[item.grade])} ${KIND_NAME[d.kind]} ${code}`;
}

/** 파츠 하나 뽑기. slot을 주면 그 칸만, 아니면 칸도 무작위 */
export function rollItem(rng = Math.random, slot = null) {
  const s = slot ?? pick(rng, PART_SLOTS).id;
  const item = { slot: s, grade: rollGrade(rng), seed: Math.floor(rng() * 2 ** 32) >>> 0 };
  item.name = nameOf(item);
  return item;
}

// ── 상점: 레어·엘리트 총기 스킨 60가지(코인으로 구매) ──
/** 상점 가격(코인) */
export const SHOP_PRICE = { rare: 3, elite: 8 };
const SHOP_WEAPON_NAME = {
  rifle: '돌격소총', smg: '기관단총', sniper: '저격총', shotgun: '샷건', pistol: '권총', dual: '쌍권총', rpg: 'RPG', crossbow: '크로스보우',
};
/** 개조할 수 있는 총 중 지금 작업실에 보일 총: 전설 무기는 산 것만 */
export const moddableWeapons = (owns = () => true) => Object.keys(MOD_WEAPONS).filter((id) => !LEGEND_IDS.has(id) || owns(id));
const LEGEND_IDS = new Set(['energyrifle', 'energydual', 'frostburst']);
const SHOP_THEMES = {
  rare: ['코발트', '스펙터', '사이클론', '블루 팬서', '썬더', '아이스 울프', '나이트 오울', '스톰 이글', '딥 오션', '바이퍼',
    '레드 호크', '실버 팽', '퍼플 헤이즈', '그린 맘바', '스틸 레인', '블랙 미스트', '아틱 폭스', '코럴 리프', '샌드 스톰', '앰버 라이트',
    '네온 캣', '크림슨 테일', '나이트 시프트', '프로스트 바이트', '골든 아워', '체리 블라섬', '하이 볼트', '오션 웨이브', '블루 문', '스모크 레인'],
  elite: ['황금 용', '피닉스', '오메가', '프레데터', '레전드', '드래곤 하트', '이클립스', '블레이즈 킹', '노바', '타이탄',
    '헬파이어', '스타더스트', '크라운', '엠퍼러', '아크엔젤', '블랙 홀', '썬 플레어', '갤럭시', '레퀴엠', '발할라',
    '라그나로크', '사무라이', '그리폰', '키메라', '레비아탄', '오로라', '임페리얼', '세라핌', '카오스', '이터널'],
};
/**
 * 상점 목록: 총마다 그 총에 붙는 모든 칸(개머리판·총구·스코프·탄창·총 색깔)의 파츠를 한 벌로 맞춘 완성형 총기 스킨.
 * 레어 30·엘리트 30, 8가지 총에 골고루. 모양만 바꾸고 수치는 그대로다. 디자인은 고정 seed라 늘 같다.
 */
export const SHOP = ['rare', 'elite'].flatMap((grade, g) => SHOP_THEMES[grade].map((theme, i) => {
  const weapon = SKIN_WEAPONS[(i + g * 3) % SKIN_WEAPONS.length];
  const rng = seededRng(0x5a0b + g * 1000 + i * 7919);
  const parts = MOD_WEAPONS[weapon].map((slot) => {
    const part = { slot, grade, seed: Math.floor(rng() * 2 ** 32) >>> 0 };
    return { ...part, name: `${theme} ${KIND_NAME[designOf(part).kind]}` };
  });
  const n = g * 30 + i + 1;
  return { id: `shop-${String(n).padStart(2, '0')}`, weapon, grade, name: `${theme} ${SHOP_WEAPON_NAME[weapon]}`, price: SHOP_PRICE[grade], parts };
}));
/** 전설 무기 가격(코인) */
export const LEGEND_PRICE = 150;
/** 만년서리 가격(코인) */
export const FROST_PRICE = 200;
/**
 * 상점 전설 무기: 사면 그 무기(config.js의 legendary 무기)가 주무기 선택 목록에 나타난다(영구). 스킨이 아니라 새 총이라 파츠는 없다.
 * 에너지 돌격소총: 푸른 에너지 볼트, 탄속이 매우 빠르고 엄폐물·벽에 3번 튕김 · 에너지 쌍권총: 엄청난 연사, 250발(두 자루를 빠르게 돌려 장전), 탄속 매우 빠름, 피해 낮음
 */
export const LEGEND_SHOP = [
  { id: 'legend-energyrifle', weapon: 'energyrifle', unlocks: 'energyrifle', grade: 'legendary', name: '에너지 돌격소총', price: LEGEND_PRICE, parts: [],
    info: '푸른 에너지 볼트 · 탄속 매우 빠름 · 엄폐물·벽에 3번 튕김' },
  { id: 'legend-energydual', weapon: 'energydual', unlocks: 'energydual', grade: 'legendary', name: '에너지 쌍권총', price: LEGEND_PRICE, parts: [],
    info: '푸른 에너지 볼트를 엄청난 연사로 · 250발 · 탄속 매우 빠름 · 피해 낮음' },
  { id: 'legend-frostburst', weapon: 'frostburst', unlocks: 'frostburst', grade: 'legendary', name: '만년서리', price: FROST_PRICE, parts: [],
    info: '빠른 2점사 소총 · 맞으면 0.5초 동안 이동 속도 50% 감소 · 조준키로 얼음광선(맞으면 2초 동안 못 움직임, 쿨타임 4초)' },
  { id: 'legend-medkit', weapon: 'medkit', unlocks: 'medkit', grade: 'legendary', name: '구급상자', price: LEGEND_PRICE, parts: [], secondary: true,
    info: '전설 보조무기 · 경기마다 1번 · 팔에 붕대를 감아 체력 200 회복' },
  { id: 'legend-warpstone', weapon: 'warpstone', unlocks: 'warpstone', grade: 'legendary', name: '워프스톤', price: LEGEND_PRICE, parts: [], secondary: true,
    info: '전설 보조무기 · 던지면 포물선을 그리며 날아가 떨어진 자리로 순간이동 · 한 판에 10개' },
  { id: 'legend-twinkatana', weapon: 'twinkatana', unlocks: 'twinkatana', grade: 'legendary', name: '쌍 카타나', price: LEGEND_PRICE, parts: [],
    info: '투척용 쌍수단검의 전설 등급 · 양손 카타나로 초승달 검기 2개를 날림 · 범위가 넓고 적을 꿰뚫음 · 한 발 45(단검 26)' },
];
/**
 * 상점 탈것(캐릭터): 지금은 없다. 강습 건쉽은 캐릭터 선택·상점에서 빠지고 스토리 공중전(3스테이지 하늘)에서만 탄다.
 * 예전에 100코인(VEHICLE_REFUND)으로 산 저장은 처음 불러올 때 그 코인을 돌려준다.
 */
export const VEHICLE_PRICE = 100;
export const VEHICLE_SHOP = [];
/** 없어진 상점 물건 → 돌려줄 코인(강습 건쉽 탈것, 에너지 RPG) */
const REMOVED_SHOP = { 'vehicle-gunship': VEHICLE_PRICE, 'legend-energyrpg': LEGEND_PRICE };
/**
 * 뽑기 전설 무기: 랜덤 뽑기 한 번마다 GACHA_CHANCE(0.3%) 확률로, 아직 없는 것 중 하나가 나온다(상점에서는 못 삼).
 * 빛의 버전: 노랑·하양·검정에 황금 금속 날개. 쏘는 법은 일반 쌍권총·돌격소총과 같고, 착탄 지점에 노란 마법진 → 0.2초 뒤 하늘에서 레이저(50).
 */
export const GACHA_CHANCE = 0.003;
export const GACHA_LEGENDS = [
  { id: 'gacha-baekya', weapon: 'baekya', unlocks: 'baekya', grade: 'legendary', kind: 'gacha', name: '백야', price: 0, parts: [],
    info: '에너지 쌍권총의 빛의 버전 · 노랑·하양·검정에 황금 금속 날개 · 쌍권총처럼 2점사 · 닿은 자리에 노란 마법진 → 0.2초 뒤 하늘에서 노란 레이저(50)' },
  { id: 'gacha-seomgwang', weapon: 'seomgwang', unlocks: 'seomgwang', grade: 'legendary', kind: 'gacha', name: '섬광성신', price: 0, parts: [],
    info: '에너지 돌격소총의 빛의 버전 · 노랑·하양·검정에 황금 금속 날개 · 돌격소총처럼 연사 · 닿은 자리에 노란 마법진 → 0.2초 뒤 하늘에서 노란 레이저(50)' },
];
export const SHOP_BY_ID = Object.fromEntries([...LEGEND_SHOP, ...GACHA_LEGENDS, ...VEHICLE_SHOP, ...SHOP].map((g) => [g.id, g]));
/** 그 무기를 얻는 상점·뽑기 항목(전설 무기가 아니면 null) */
export const legendFor = (weaponId) => LEGEND_SHOP.find((g) => g.unlocks === weaponId) ?? GACHA_LEGENDS.find((g) => g.unlocks === weaponId) ?? null;
/** 코인을 내고 해금해야 하는 주무기인지(전설 무기와 처음부터 쓸 수 있는 무기 빼고) */
export const needsUnlock = (weaponId) => PRIMARY_IDS.includes(weaponId) && !WEAPONS[weaponId]?.legendary
  && !FREE_WEAPONS.includes(weaponId);

// ── 배낭·장착 저장 ──
const KEY = 'haha2.mods.v1';
/** 계정별 저장 이름: 계정 1은 예전 이름 그대로(예전에 하던 저장이 계정 1로 이어짐), 계정 2~4는 뒤에 '.a2' 등을 붙인다 */
export const accountKey = (base, account = 1) => (account > 1 ? `${base}.a${account}` : base);
/** localStorage를 쓸 수 없는 곳(테스트·사생활 보호 모드)에서는 메모리에만 둔다 */
function defaultStorage() {
  try { if (globalThis.localStorage) { globalThis.localStorage.getItem(KEY); return globalThis.localStorage; } } catch { /* 저장 불가 */ }
  const mem = new Map();
  return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
}

/**
 * 배낭(뽑은 파츠 목록)과 총별 장착 상태. 바뀔 때마다 저장하고, 구독한 함수(onChange)를 부른다.
 * state: { items: [{ id, slot, grade, seed, name }], equips: { 무기: { 칸: 파츠 id } }, nextId, draws, coins, owned, starter }
 * starter: 지금까지 받은 기본 코인 수(예전 저장의 true는 10코인을 받았다는 뜻). STARTER_COINS보다 적으면 모자란 만큼 한 번 더 받는다.
 */
export function createModStore(storage = defaultStorage(), { starterCoins = STARTER_COINS, account = 1 } = {}) {
  let key = accountKey(KEY, account);
  let state;
  const listeners = new Set();
  let version = 0;
  const save = () => {
    version++;
    try { storage.setItem(key, JSON.stringify(state)); } catch { /* 저장 불가 */ }
    for (const fn of listeners) fn(state);
  };
  /** 지금 계정의 저장을 읽는다(없으면 새 배낭). 처음이면 기본 코인을 준다 */
  function load() {
    state = { items: [], equips: {}, nextId: 1, draws: 0, coins: 0, owned: [], starter: 0, unlocked: [] };
    try {
      const saved = JSON.parse(storage.getItem(key));
      if (saved && Array.isArray(saved.items)) {
        state = {
          items: saved.items.filter((i) => SLOT[i?.slot] && GRADE[i?.grade] && Number.isFinite(i?.seed)).map((i) => ({ ...i, name: i.name ?? nameOf(i) })),
          equips: saved.equips && typeof saved.equips === 'object' ? saved.equips : {},
          nextId: Number.isFinite(saved.nextId) ? saved.nextId : 1,
          draws: Number.isFinite(saved.draws) ? saved.draws : 0,
          coins: Number.isFinite(saved.coins) && saved.coins > 0 ? Math.floor(saved.coins) : 0,
          owned: Array.isArray(saved.owned) ? saved.owned.filter((id) => SHOP_BY_ID[id]) : [],
          starter: saved.starter === true ? 10 : Number.isFinite(saved.starter) && saved.starter > 0 ? saved.starter : 0,
          unlocked: Array.isArray(saved.unlocked) ? saved.unlocked.filter((id) => needsUnlock(id)) : [],
        };
        // 없어진 물건(강습 건쉽·에너지 RPG)을 샀던 저장은 그 코인을 한 번 돌려준다
        const refund = (Array.isArray(saved.owned) ? saved.owned : []).reduce((n, id) => n + (REMOVED_SHOP[id] ?? 0), 0);
        if (refund > 0) { state.coins += refund; storage.setItem(key, JSON.stringify(state)); }
        state.nextId = Math.max(state.nextId, ...state.items.map((i) => i.id + 1), 1);
      }
    } catch { /* 깨진 저장은 버린다 */ }
    // 시작 기본 코인: 계정마다 한 번만
    if (state.starter < starterCoins) {
      state.coins += starterCoins - state.starter;
      state.starter = starterCoins;
      save();
    }
  }
  load();
  const byId = (id) => state.items.find((i) => i.id === id) ?? null;
  /** 이 기기의 모든 계정(1~4)이 산 전설 무기·해금한 무기(다른 계정 것도 함께 쓴다). 저장이 바뀔 때마다 다시 읽는다 */
  let sharedCache = null, sharedVersion = -1;
  function sharedOwned() {
    if (sharedCache && sharedVersion === version) return sharedCache;
    const owned = new Set(), unlocked = new Set();
    for (const n of ACCOUNTS) {
      let saved = null;
      try { saved = JSON.parse(storage.getItem(accountKey(KEY, n))); } catch { /* 깨진 저장은 건너뜀 */ }
      for (const id of Array.isArray(saved?.owned) ? saved.owned : []) if (SHOP_BY_ID[id]?.unlocks) owned.add(id);
      for (const id of Array.isArray(saved?.unlocked) ? saved.unlocked : []) unlocked.add(id);
    }
    for (const id of state.owned) if (SHOP_BY_ID[id]?.unlocks) owned.add(id);
    for (const id of state.unlocked) unlocked.add(id);
    sharedCache = { owned, unlocked };
    sharedVersion = version;
    return sharedCache;
  }
  return {
    /** 계정 바꾸기: 그 계정의 배낭·코인·산 무기를 읽는다(다른 계정에는 영향 없음). 구독한 화면은 새 계정으로 다시 그린다 */
    useAccount(n) {
      key = accountKey(KEY, n);
      load();
      version++;
      for (const fn of listeners) fn(state);
    },
    get items() { return state.items; },
    get draws() { return state.draws; },
    get coins() { return state.coins; },
    /** 코인 받기(스테이지 클리어) */
    addCoins(n = 1) { state.coins += Math.max(0, Math.floor(n)); save(); return state.coins; },
    /** 지금 코인으로 뽑을 수 있는 횟수까지 */
    canDraw(count = 1) { return state.coins >= count * DRAW_COST; },
    /** 바뀔 때마다 늘어나는 번호(3D 모델을 다시 만들지 판단) */
    get version() { return version; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /**
     * 뽑기 count번(1번에 1코인): 뽑은 파츠들을 배낭에 넣고 돌려준다. 코인이 모자라면 아무것도 뽑지 않고 [].
     * 한 번마다 GACHA_CHANCE 확률로 아직 없는 뽑기 전설 무기(백야·섬광성신)도 나온다: 돌려준 목록의 legends에 담긴다.
     */
    draw(count = 1, rng = Math.random, legendRng = Math.random) {
      if (!this.canDraw(count)) return [];
      state.coins -= count * DRAW_COST;
      const got = [];
      got.legends = [];
      for (let n = 0; n < count; n++) {
        const item = { id: state.nextId++, ...rollItem(rng) };
        state.items.push(item);
        got.push(item);
        const left = GACHA_LEGENDS.filter((g) => !state.owned.includes(g.id));
        if (left.length && legendRng() < GACHA_CHANCE) {
          const g = left[Math.floor(legendRng() * left.length) % left.length];
          state.owned.push(g.id);
          got.legends.push(g);
        }
      }
      state.draws += count;
      save();
      return got;
    },
    /** 코인을 내고 해금한 주무기 id 목록 */
    get unlocked() { return state.unlocked; },
    /** 그 주무기를 해금할 수 있는지(아직 안 했고 코인이 UNLOCK_PRICE 이상) */
    canUnlock(weaponId) { return needsUnlock(weaponId) && !this.ownsWeapon(weaponId) && state.coins >= UNLOCK_PRICE; },
    /** 주무기 해금: UNLOCK_PRICE코인을 내면 그 무기를 영구히 쓸 수 있다. 됐으면 true */
    unlockWeapon(weaponId) {
      if (!this.canUnlock(weaponId)) return false;
      state.coins -= UNLOCK_PRICE;
      state.unlocked.push(weaponId);
      save();
      return true;
    },
    /** 상점에서 산 총기 스킨 id 목록 */
    get owned() { return state.owned; },
    owns(shopId) { return state.owned.includes(shopId); },
    canBuy(shopId) { const g = SHOP_BY_ID[shopId]; return !!g && g.kind !== 'gacha' && !this.owns(shopId) && !(g.unlocks && this.ownsWeapon(g.unlocks)) && state.coins >= g.price; },
    /**
     * 그 무기를 쓸 수 있는지: 전설 무기는 상점에서 사거나 뽑기에서 얻었을 때만, 해금 무기는 10코인을 냈을 때만, 나머지는 언제나.
     * 산·해금한 총은 이 기기의 다른 계정(1~4)에서도 함께 쓴다(코인·총기 스킨은 계정마다 따로).
     */
    ownsWeapon(weaponId) {
      const g = legendFor(weaponId);
      const shared = sharedOwned();
      if (g) return this.owns(g.id) || shared.owned.has(g.id);
      return !needsUnlock(weaponId) || state.unlocked.includes(weaponId) || shared.unlocked.has(weaponId);
    },
    /** 그 무기를 주무기(또는 보조무기)로 들 수 있는지. 권총·리볼버는 보조무기로는 공짜지만 주무기로는 해금해야 한다 */
    ownsPrimary(weaponId) { return PRIMARY_IDS.includes(weaponId) && this.ownsWeapon(weaponId); },
    ownsSecondary(weaponId) { return SECONDARY_IDS.includes(weaponId) && (!legendFor(weaponId) || this.ownsWeapon(weaponId)); },
    /** 전설 무기를 이미 가졌는지(이 계정이든 다른 계정이 샀든) */
    ownsLegend(shopId) { const g = SHOP_BY_ID[shopId]; return this.owns(shopId) || (!!g?.unlocks && this.ownsWeapon(g.unlocks)); },
    /** 그 캐릭터를 고를 수 있는지: 상점 탈것(shop)이면 샀을 때만 */
    ownsCharacter(character) { return !character?.shop || this.owns(character.shop); },
    /**
     * 상점 구매: 코인을 내고 그 총기 스킨의 파츠 한 벌을 배낭에 넣는다(영구 보관, 분해 불가). 산 총에 바로 장착한다.
     * 전설 무기는 파츠 없이 그 무기를 쓸 수 있게 된다(owns·ownsWeapon으로 확인).
     * 이미 샀거나 코인이 모자라면 아무것도 하지 않고 [].
     */
    buy(shopId) {
      const g = SHOP_BY_ID[shopId];
      if (!this.canBuy(shopId)) return [];
      state.coins -= g.price;
      state.owned.push(shopId);
      if (g.unlocks || g.kind === 'vehicle') { save(); return []; }
      const got = g.parts.map((part) => ({ id: state.nextId++, ...part, shop: shopId }));
      state.items.push(...got);
      state.equips[g.weapon] = { ...state.equips[g.weapon], ...Object.fromEntries(got.map((i) => [i.slot, i.id])) };
      save();
      return got;
    },
    /** 산 총기 스킨을 그 총에 한 번에 장착 */
    equipShop(shopId) {
      const g = SHOP_BY_ID[shopId];
      const got = state.items.filter((i) => i.shop === shopId);
      if (!g || !got.length) return false;
      state.equips[g.weapon] = { ...state.equips[g.weapon], ...Object.fromEntries(got.map((i) => [i.slot, i.id])) };
      save();
      return true;
    },
    /** 그 총기 스킨이 지금 그 총에 모두 장착돼 있는지 */
    shopEquipped(shopId) {
      const g = SHOP_BY_ID[shopId];
      const got = state.items.filter((i) => i.shop === shopId);
      return !!g && got.length > 0 && got.every((i) => state.equips[g.weapon]?.[i.slot] === i.id);
    },
    /** 총에 파츠 장착(그 칸에 붙일 수 없는 총이면 false) */
    equip(weapon, itemId) {
      const item = byId(itemId);
      if (!item || !canMount(weapon, item.slot)) return false;
      state.equips[weapon] = { ...state.equips[weapon], [item.slot]: item.id };
      save();
      return true;
    },
    unequip(weapon, slot) {
      if (!state.equips[weapon]?.[slot]) return;
      const next = { ...state.equips[weapon] };
      delete next[slot];
      state.equips[weapon] = next;
      save();
    },
    /** 파츠 분해(배낭에서 지움). 장착한 총에서도 떨어진다. 상점에서 산 파츠는 영구 보관이라 분해할 수 없다 */
    remove(itemId) {
      if (byId(itemId)?.shop) return;
      state.items = state.items.filter((i) => i.id !== itemId);
      for (const w of Object.keys(state.equips)) {
        for (const [slot, id] of Object.entries(state.equips[w])) if (id === itemId) delete state.equips[w][slot];
      }
      save();
    },
    /** 그 총에 장착한 파츠 { 칸: item } (붙일 수 있는 칸만) */
    equipped(weapon) {
      const out = {};
      for (const [slot, id] of Object.entries(state.equips[weapon] ?? {})) {
        const item = byId(id);
        if (item && canMount(weapon, slot)) out[slot] = item;
      }
      return out;
    },
    /** 장착 상태를 한 줄 글자로(같으면 같은 3D 모델을 다시 쓴다) */
    signature(weapon) {
      const e = this.equipped(weapon);
      return Object.keys(e).sort().map((s) => `${s}:${e[s].seed}:${e[s].grade}`).join('|');
    },
    isEquipped(weapon, itemId) {
      return Object.values(state.equips[weapon] ?? {}).includes(itemId);
    },
  };
}

let shared = null;
/** 게임 전체에서 함께 쓰는 배낭(작업실 화면과 1인칭 손에 든 총이 같은 것을 본다) */
export function modStore() {
  return (shared ??= createModStore());
}

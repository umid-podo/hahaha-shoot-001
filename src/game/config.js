// 논리 단위는 1600×1000 경기장 기준 (docs/02-game-design.md 기본 수치)
export const ARENA_WIDTH = 1600;
export const ARENA_HEIGHT = 1000;
// 팀이 처음 서는 줄(1인칭 3D에서도 시작 자리·연출 기준으로 쓴다). 경기 중에는 경기장 어디로든(상대 진영까지) 움직일 수 있다.
export const RAIL_Y = { isb: 92, earth: 892 };
/**
 * 팀 진영: 경기장의 위(ISB)·아래(지구방위팀) 절반. 예전에는 이 안에서만 움직였지만 지금은 상대 진영·가운데로도 넘어갈 수 있고,
 * AI가 주로 머무는 범위·전투기 미사일이 노리는 자리를 정할 때만 쓴다. 플레이어가 갈 수 있는 앞뒤 범위는 MIN_Y~MAX_Y.
 */
export const ZONE = { isb: { minY: 50, maxY: 430 }, earth: { minY: 570, maxY: 950 } };
export const MIN_Y = 50;
export const MAX_Y = 950;
/**
 * 점프·고지대. jump: 뛰어오르는 첫 속도(초당), gravity: 중력(초당²) → 최고 높이 jump²/(2·gravity) ≈ 80.
 * 높이(z)는 발바닥 높이. 엄폐물(높이 COVER_HEIGHT)은 그보다 높이 떠 있으면 넘어가고, 고지대는 그 높이 가까이 뛰어올라야 올라선다(step 이하 턱은 그냥 걸어 오름).
 * 탄은 쏜 사람 발 높이(z)에서 날아가, 높이 차이가 hitBelow~hitAbove 안인 사람만 맞힌다(점프로 낮은 탄을 피할 수 있음).
 * 쏜 자리가 coverClear보다 높으면(고지대·점프 중) 엄폐물 위로 넘어간다.
 */
/**
 * 점프 높이 줄임: 예전(살짝 ≈120, 꾹 ≈900)의 1/1.5. 속도·중력·밀어 올리는 힘을 모두 같은 비율로 줄여
 * 뛰는 시간(체공 시간)은 그대로이고 높이만 1/1.5(살짝 ≈80, 꾹 ≈600)가 된다.
 */
export const JUMP_SCALE = 1 / 1.5;
/**
 * 점프는 누르기만 하면 늘 가장 높이 뛴다(예전처럼 꾹 누를 필요 없음). 가장 높은 점프 높이는 예전(꾹 ≈600)의 절반(≈300, JUMP_PEAK).
 * jump는 그 높이까지 한 번에 뛰어오르는 첫 속도(√(2·gravity·JUMP_PEAK)), 공중에서는 늘 (1 + airBoost)배로 빨리 날아간다.
 */
export const JUMP_PEAK = 340; // 675를 1.5배 낮춘 450에서 다시 낮춤
export const JUMP = {
  jump: Math.sqrt(2 * 1600 * JUMP_SCALE * JUMP_PEAK), gravity: 1600 * JUMP_SCALE, step: 18, hitBelow: 100, hitAbove: 110, coverClear: 40,
  // 점프키를 누르고 있는 동안(최대 holdTime초) 위로 holdAccel(초당²)만큼 더 밀어 올린다 → 살짝 누르면 ≈80,
  // 끝까지 꾹 누르면 ≈600까지 뛰어오른다. 공중에서는 모은 만큼(0~1) 걷는 속도가 최대 (1 + airBoost)배라 훨씬 멀리 날아간다.
  holdTime: 0.45, holdAccel: 3000 * JUMP_SCALE, airBoost: 0.6,
};
/** 위아래 시선(1인칭): 고개를 들고 숙일 수 있는 최대 각도(라디안, 약 80°). 쏜 탄도 그 각도로 날아간다 */
export const PITCH = { max: 1.4 };
/**
 * 비행(강습 건쉽): climb는 고도를 올리고 내리는 최고 속도(초당), accel은 그 속도까지 붙는 가속(초당²).
 * 바닥(또는 그 아래 고지대) 위 minAlt보다 낮게 내려가지 못하고 maxAlt보다 높이 오르지 못한다(복도 홀은 천장 아래까지).
 * 처음엔 hoverAlt 높이에 떠 있고, 고도 입력이 없으면 그 높이에 멈춰 떠 있다(호버링).
 */
export const FLIGHT = { climb: 700, accel: 2600, minAlt: 40, maxAlt: 2600, hoverAlt: 260 };
/** 탄이 실제로 날아가는 높이: 발 높이(탄의 z) + SHOT_HEIGHT(총 높이). 구조물·바닥·천장 충돌에 쓴다 */
export const SHOT_HEIGHT = 84;
export const COVER_HEIGHT = 84;
/**
 * 슬라이딩: 누른 순간 움직이던 쪽(안 움직이면 앞)으로 time초 동안 초당 speed만큼 몸을 낮춰 미끄러진다.
 * 땅(고지대·다리 위 포함)에 발이 닿아 있을 때만 쓸 수 있고 공중에서는 쓸 수 없다. 미끄러지는 동안 받는 피해는 taken배(30% 덜 받음).
 * charges번 쓰고 나면, 마지막 슬라이딩이 끝나고 cooldown초가 지나야 다시 채워진다.
 */
export const EVADE = { speed: 2125, time: 0.45, charges: 1, cooldown: 1, taken: 0.7 }; // 걷는 속도에 맞춰(초당 850의 2.5배)
/**
 * 넓은 맵(2인 대결·자유 대전): 원래 옥상 경기장(1600×1000)을 가운데에 두고 사방으로 크게 넓힌 건물 옥상(5000×4000, 원래의 12.5배).
 * 시작 자리는 원래대로 가운데 근처이고, 둘레로 엄폐물·고지대·컨테이너·계단식 탑이 흩어져 있다. 스토리 모드는 원래 크기.
 */
export const FIELD = { minX: -1700, maxX: 3300, minY: -1500, maxY: 2500 };
/**
 * 고지대: 올라설 수 있는 높은 단(경기장 위에서 본 사각형, h는 높이). 가운데 양옆 둘(상대 진영으로 넘어가는 길목)과
 * 진영마다 하나씩(점대칭). 옥상·자유 대전·2인 대결·스토리 1~2스테이지에 있다.
 */
export const HIGHS = [
  { id: 'high-west', x: 230, y: 500, w: 240, h: 170, height: 92 },
  { id: 'high-east', x: 1370, y: 500, w: 240, h: 170, height: 92 },
  { id: 'high-earth', x: 1380, y: 700, w: 200, h: 110, height: 64 },
  { id: 'high-isb', x: 220, y: 300, w: 200, h: 110, height: 64 },
];
/**
 * 넓은 맵에만 있는 고지대: 북·남 계단식 탑(64 → 128 → 190, 한 칸씩 뛰어 올라감), 컨테이너(높이 92, 길쭉함),
 * 네 귀퉁이 전망대(계단식 두 칸). 점대칭으로 놓아 양 팀이 공평하다.
 */
export const WIDE_HIGHS = [
  { id: 'tower-n-1', x: 800, y: -620, w: 360, h: 260, height: 64 },
  { id: 'tower-n-2', x: 800, y: -620, w: 210, h: 150, height: 128 },
  { id: 'tower-n-3', x: 800, y: -620, w: 100, h: 90, height: 190 },
  { id: 'tower-s-1', x: 800, y: 1620, w: 360, h: 260, height: 64 },
  { id: 'tower-s-2', x: 800, y: 1620, w: 210, h: 150, height: 128 },
  { id: 'tower-s-3', x: 800, y: 1620, w: 100, h: 90, height: 190 },
  { id: 'box-1', x: -600, y: 150, w: 320, h: 100, height: 92, kind: 'container', color: '#B4472F' },
  { id: 'box-2', x: 2200, y: 850, w: 320, h: 100, height: 92, kind: 'container', color: '#B4472F' },
  { id: 'box-3', x: -300, y: 1300, w: 100, h: 320, height: 92, kind: 'container', color: '#2F6FB4' },
  { id: 'box-4', x: 1900, y: -300, w: 100, h: 320, height: 92, kind: 'container', color: '#2F6FB4' },
  { id: 'box-5', x: 2600, y: 1700, w: 320, h: 100, height: 92, kind: 'container', color: '#3E8A4A' },
  { id: 'box-6', x: -1000, y: -700, w: 320, h: 100, height: 92, kind: 'container', color: '#3E8A4A' },
  { id: 'box-7', x: 2500, y: -1000, w: 100, h: 320, height: 92, kind: 'container', color: '#C9A23A' },
  { id: 'box-8', x: -900, y: 2000, w: 100, h: 320, height: 92, kind: 'container', color: '#C9A23A' },
  { id: 'look-nw-1', x: -1350, y: -1150, w: 400, h: 400, height: 64 },
  { id: 'look-nw-2', x: -1420, y: -1220, w: 220, h: 220, height: 128 },
  { id: 'look-se-1', x: 2950, y: 2150, w: 400, h: 400, height: 64 },
  { id: 'look-se-2', x: 3020, y: 2220, w: 220, h: 220, height: 128 },
  { id: 'look-ne-1', x: 2950, y: -1150, w: 300, h: 300, height: 92 },
  { id: 'look-sw-1', x: -1350, y: 2150, w: 300, h: 300, height: 92 },
];
/** 넓은 맵에만 있는 엄폐물(내구도는 COVER.hp, 중립 색). 길목·탑 주변·컨테이너 사이에 흩어 놓음(점대칭) */
export const WIDE_COVERS = [
  { id: 'w1', x: 300, y: -250, w: 180, h: 44 }, { id: 'w2', x: 1300, y: 1250, w: 180, h: 44 },
  { id: 'w3', x: 1300, y: -250, w: 180, h: 44 }, { id: 'w4', x: 300, y: 1250, w: 180, h: 44 },
  { id: 'w5', x: -250, y: 500, w: 44, h: 220 }, { id: 'w6', x: 1850, y: 500, w: 44, h: 220 },
  { id: 'w7', x: 800, y: -1050, w: 260, h: 44 }, { id: 'w8', x: 800, y: 2050, w: 260, h: 44 },
  { id: 'w9', x: -800, y: -150, w: 200, h: 44 }, { id: 'w10', x: 2400, y: 1150, w: 200, h: 44 },
  { id: 'w11', x: 2300, y: 100, w: 44, h: 200 }, { id: 'w12', x: -700, y: 900, w: 44, h: 200 },
  { id: 'w13', x: -1200, y: 500, w: 200, h: 44 }, { id: 'w14', x: 2800, y: 500, w: 200, h: 44 },
  { id: 'w15', x: 1700, y: -900, w: 200, h: 44 }, { id: 'w16', x: -100, y: 1900, w: 200, h: 44 },
  { id: 'w17', x: 400, y: -1300, w: 44, h: 200 }, { id: 'w18', x: 1200, y: 2300, w: 44, h: 200 },
];
/**
 * 고공 요새 맵(스토리 1스테이지 옥상·2인 대결에서 고를 수 있음): 넓은 맵(FIELD) 크기에 원래 옥상 경기장을 가운데 두고,
 * 북쪽 양옆에 매우 높은 고지대 2개(높이 340), 그 둘을 잇는 높은 다리(같은 높이, 밑으로 지나다닐 수 있음),
 * 서쪽 고지대로 올라가는 오르막길 1개, 매우 높이 튀어 오르는 점프 패드 3개, 동쪽 고지대보다 조금 낮은(270) 남북으로 긴 다리.
 * bridge: 위에 설 수 있지만 그보다 아래에서는 밑으로 지나간다(벽이 아님). ramp: { axis, dir } 그 축을 따라 dir 쪽으로 0에서 height까지 오르는 비탈.
 */
export const FORTRESS_HEIGHT = 340;
export const FORTRESS_HIGHS = [
  { id: 'fort-west', x: -700, y: -700, w: 700, h: 600, height: FORTRESS_HEIGHT, kind: 'fortress' },
  { id: 'fort-east', x: 2300, y: -700, w: 700, h: 600, height: FORTRESS_HEIGHT, kind: 'fortress' },
  // 두 고지대를 잇는 높은 다리(가운데 탑 위를 지나감)
  { id: 'fort-bridge', x: 800, y: -700, w: 2340, h: 150, height: FORTRESS_HEIGHT, bridge: true },
  // 서쪽 고지대로 올라가는 오르막길(남쪽에서 북쪽으로 오른다)
  { id: 'fort-ramp', x: -700, y: 45, w: 220, h: 930, height: FORTRESS_HEIGHT, ramp: { axis: 'y', dir: -1 } },
  // 동쪽 고지대 남쪽 끝에서 남쪽으로 길게 뻗은, 고지대보다 조금 낮은 다리(끝에서 뛰면 고지대로 올라감)
  { id: 'fort-long', x: 2300, y: 860, w: 170, h: 2480, height: 270, bridge: true },
];
/** 점프 패드: 밟으면 power(초당) 속도로 매우 높이 튀어 오른다(고지대·다리로 올라가는 길). r은 밟는 판 반지름 */
export const PAD = { power: 1300, r: 70 };
export const FORTRESS_PADS = [
  { id: 'pad-west', x: -1000, y: -230 },
  { id: 'pad-east', x: 1950, y: -230 },
  { id: 'pad-long', x: 2080, y: 1300 },
];
/** 고공 요새의 엄폐물(내구도 COVER.hp): 고지대 아래·다리 밑·오르막길 둘레 */
export const FORTRESS_COVERS = [
  { id: 'f1', x: -350, y: -200, w: 180, h: 44 }, { id: 'f2', x: 1950, y: 300, w: 180, h: 44 },
  { id: 'f3', x: 800, y: -380, w: 260, h: 44 }, { id: 'f4', x: 800, y: 1400, w: 260, h: 44 },
  { id: 'f5', x: -350, y: 900, w: 44, h: 200 }, { id: 'f6', x: 2700, y: 600, w: 44, h: 200 },
  { id: 'f7', x: 2300, y: 1900, w: 200, h: 44 }, { id: 'f8', x: -900, y: 1600, w: 200, h: 44 },
  { id: 'f9', x: 300, y: -1100, w: 200, h: 44 }, { id: 'f10', x: 1300, y: -1100, w: 200, h: 44 },
  { id: 'f11', x: 1200, y: 2100, w: 44, h: 200 }, { id: 'f12', x: 400, y: 2100, w: 44, h: 200 },
];
/** 2인 대결에서 고르는 경기장 */
export const MAPS = {
  wide: { id: 'wide', name: '넓은 옥상', info: '계단식 탑·컨테이너·전망대가 흩어진 거대한 옥상' },
  fortress: { id: 'fortress', name: '고공 요새', info: '매우 높은 고지대 2개와 잇는 다리·오르막길·점프 패드 3개·긴 다리' },
  cloud: { id: 'cloud', name: '구름 위 하얀 섬', info: '구름 위에 뜬 하얀 블록 섬 — 탑·아치·공중 다리·계단·기둥 숲·점프 패드가 빽빽한 고저차' },
  rampart: { id: 'rampart', name: '성벽', info: '성문 네 개와 모서리 탑이 있는 성. 성벽 위 순찰길을 달리고 바깥 공성탑에서 성벽으로 건너간다' },
  icegrave: { id: 'icegrave', name: '얼음묘지', info: '비석이 줄지어 선 눈 덮인 묘지. 얼음 영묘와 솟은 수정이 있고, 비석은 부서지는 엄폐물' },
  battlefield: { id: 'battlefield', name: '전쟁터', info: '참호와 모래주머니, 무너진 건물과 벙커, 부서진 탱크가 널린 진흙 벌판' },
  icebreaker: { id: 'icebreaker', name: '쇄빙선', info: '빙산 사이에 낀 쇄빙선과 북극기지를 긴 다리가 잇는다. 먼 곳은 하얀 안개에 가려 흐릿하다' },
  mall: { id: 'mall', name: '대형쇼핑몰', info: '도시의 중앙 쇼핑몰과 똑같은 3층 건물과 주차장. 에스컬레이터로 층을 오가며 은은한 조명 아래 가게와 전시장 사이에서 싸운다' },
  resort: { id: 'resort', name: '고급 리조트', info: '호텔 두 채가 마주 보는 바닷가 리조트. 커다란 수영장과 워터 슬라이드, 카바나, 옥상 수영장을 누빈다' },
  dam: { id: 'dam', name: '거대한 댐', info: '물이 쏟아지는 높은 댐. 벽 위 도로와 점검 통로, 발전소 안과 옥상, 커다란 관 사이에서 싸운다' },
  sands: { id: 'sands', name: '마리나 베이 샌즈', info: '세 탑 위 하늘 공원과 수영장, 슈퍼트리 숲의 공중 산책로가 있는 싱가포르의 밤' },
  maze: { id: 'maze', name: '미로', info: '뛰어넘을 수 없는 높은 울타리 미로. 전망대에 올라 길을 살피고 울타리 위를 달릴 수도 있다' },
};
/**
 * 위아래 자동 조준: 높이가 다른 상대(고지대·다리 위, 또는 그 아래)를 조준 방향 cone도 안에서 겨누면,
 * 높이 차이가 minDz보다 클 때 탄이 그 높이로 기울어 날아간다(1인칭 화면은 위아래로 고개를 들지 않으므로).
 */
export const VERTICAL_AIM = { cone: 14, minDz: 30 };
export const MIN_X = 80;
export const MAX_X = 1520;
/** 원래 크기 경기장의 이동 범위(스토리 모드·건 카타 수련장) */
export const ARENA_BOUNDS = { minX: MIN_X, maxX: MAX_X, minY: MIN_Y, maxY: MAX_Y };
/**
 * 이동 속도 배율: 플레이어·요원 모두 원래(초당 300)의 4배였던 것을 1.5배 줄여 4/1.5배(초당 800), 다시 절반으로 줄여 4/3배(초당 400),
 * 다시 1.5배 늘려 2배(초당 600)
 */
export const SPEED_SCALE = 17 / 6; // 초당 1200, 1000을 거쳐 다시 약간(15%) 줄여 초당 850
export const MAX_SPEED = 300 * SPEED_SCALE;
export const BODY_RADIUS = 30;
export const SPRITE_SIZE = 128;
export const BULLET_RADIUS = 5;
export const MUZZLE_OFFSET = 38;
export const MAX_HP = 500;
export const DEADZONE = 0.15;
export const COUNTDOWN = 3;
export const KEY_AIM_SPEED = (120 * Math.PI) / 180;
export const TICK = 1 / 60;

/**
 * 무기표 (손글씨 메모 2장). 기본은 조준(스틱 드래그·발사키 누름)을 유지하는 동안 interval마다 자동 발사.
 * semi: 반자동(권총·리볼버·저격총·RPG·3점사 소총). 누르고 있어도 한 번만 쏘고, 쏠 때마다 발사 버튼을 다시 눌러야 한다(AI는 aiInterval초마다 알아서 누른다).
 * zoom: 조준키를 누르고 있는 동안 화면을 확대하는 배율(없으면 ADS_ZOOM). 모든 무기에 줌인이 있고, 조준 중에는 탄퍼짐이 줄어든다(ADS_BLOOM).
 * total: 한 판에 쓸 수 있는 총알 수(처음 탄창에 든 것 포함). 다 쓰면 그 무기는 그 판이 끝날 때까지 못 쓰고, 다음 판에 다시 채워진다(없으면 무제한).
 * trigger: 'release'인 무기는 조준한 뒤 손을 뗄 때 한 발 쏘고, interval은 발사 후 쿨타임이다.
 * burst는 한 번에 나가는 발 수, burstGap은 점사 사이 간격. splash는 RPG 폭발 범위 피해.
 * falloff: { near, far, min, max } 거리에 따라 피해가 달라진다(3점사 소총). near보다 가까우면 min배, far보다 멀면 max배, 그 사이는 고르게 늘어난다.
 * RPG는 유도 없이 똑바로 날아가고, 빗나가도 적 레일 선·경기장 끝·수명 끝에서 터진다.
 * battery: battery.shots발을 쏘면 방전되고, 마지막 발사 후 battery.recharge초가 지나면 가득 찬다(R-10 레이저 캐논).
 * 수동 장전: 총알이 남아 있어도 장전키를 누르면 탄창을 갈아 끼운다(남은 총알은 버리지 않는다).
 * mag·reload: 탄창에 든 총알 수(0이면 무제한)와 탄창을 갈아 끼우는 시간(초). 다 쏘면 그 무기를 든 채 reload초 동안 장전한 뒤 다시 가득 찬다.
 *   장전 중에 다른 무기로 바꾸면 장전이 끊기고, 다시 들면 처음부터 장전한다. 점사(쌍권총)는 한 발마다 1씩 쓴다.
 * heat: 연속 사격 max초를 채우면 과열되어 cooldown초 동안 쏘지 못한다. 쉬는 동안에는 초당 decay만큼 식는다.
 * ownCooldown: 쿨타임(interval)을 이 무기만 따로 센다(단검·샷건). 쿨타임 중에도 다른 무기는 바로 쏠 수 있다.
 * dash: 쏘는 대신 조준 방향으로 dash.speed(초당)로 돌진해 상대 몸에 닿으면 damage를 준다(단검).
 * pellets·spread: 한 번에 pellets발을 spread도 부채꼴로 고르게 쏜다(샷건).
 * arrows·arrowGap: 한 번에 arrows발을 arrowGap 간격으로 나란히 쏜다(라이트닝 기관포).
 * instakill: 거대한 레이저. 조준 방향에서 가장 가까운 상대 쪽으로 최대 homing도까지 휘어(180이면 어디를 겨눠도 명중),
 *   닿으면 damage 피해(기본 9999 = 즉사)를 준다. 엄폐물·무적은 무시한다. 경기 시작 readyAfter초 뒤부터 쓸 수 있고,
 *   쏜 뒤 interval초(쿨타임)가 지나면 다시 쓸 수 있다(제작자 전용).
 *   beamWidth는 레이저 굵기(명중 판정 여유).
 * flame: 화염방사기. 한 발이 flame.life초만 날아가다 사라지는 불꽃 덩어리이고, 쏠 때마다 ±flame.spread/2도 안에서 흩어진다(짧은 사거리).
 * bounces: 엄폐물·경기장 끝에 닿으면 그만큼 튕겨 나간다(에너지 돌격소총). 튕길 때도 엄폐물은 깎인다.
 * energy: 푸른 에너지 볼트를 쏘는 에너지 무기(탄 모양·총구 빛이 푸르다). alternate: 두 자루를 번갈아 쏜다(에너지 쌍권총).
 * wave: { radius } 초승달 검기(쌍 카타나). 명중 판정 반지름이 radius로 넓고, 적을 꿰뚫고 지나간다(한 적에게 한 번만 피해).
 * legendary: 전설 무기. 상점에서 사야(50코인) 무기 선택 목록에 나온다.
 * homing: { turnRate } 가장 가까운 적 쪽으로 초당 turnRate(라디안)까지 휘어 날아간다. shock: 폭발에 맞은 적이 감전되어 그 초만큼 움직이지도 쏘지도 못한다.
 * life: 탄 수명(초, 없으면 RULES.bulletLife). range: 던지는 무기가 날아가는 거리(없으면 RULES.throwRange).
 * field: 떨어진 자리에 퍼지는 전기 장판(전기충격기 발사기). 닿은 적은 field.freeze초 동안 움직이지 못한다.
 * thrown: 던지는 무기. 엄폐물·플레이어 위로 조준 방향으로 RULES.throwRange만큼 날아가 터진다(직격 없음, 폭발 피해만).
 * 폭발 무기(splash)는 맞히지 못하면 벽(경기장 끝)·수명 끝에서 터진다. 전투기·포탑처럼 목표를 노린 폭탄은 목표 자리(range)에서 터진다.
 */
export const WEAPONS = {
  rifle: { id: 'rifle', name: '돌격소총', interval: 0.2, damage: 7, speed: 760, burst: 1, mag: 30, reload: 2, total: 240, bloom: 3 },
  // 반자동: 쏠 때마다 발사 버튼을 누른다. 쏘면 슬라이드가 뒤로 빠르게 밀렸다 돌아온다. 주무기로도, 보조무기로도 들 수 있다
  pistol: { id: 'pistol', name: '권총', interval: 0.16, damage: 20, speed: 720, burst: 1, mag: 12, reload: 1.4, total: 84, bloom: 2, semi: true, aiInterval: 0.33, zoom: 1.6 },
  // 쌍권총: 연사 2배(0.5 → 0.25초마다 2발), 대신 한 발 피해는 절반(10 → 5)
  dual: { id: 'dual', name: '쌍권총', interval: 0.25, damage: 5, speed: 720, burst: 2, burstGap: 0.05, mag: 20, reload: 1.6, total: 160, bloom: 0 },
  // 쌍 RPG(윌슨 요원 전용): 쌍권총처럼 2점사로 쏘지만 탄이 작은 로켓이라 맞거나 레일 선에서 터진다(유도 없음, 지나간 길에 연기)
  dualrpg: {
    id: 'dualrpg', name: '쌍 RPG', interval: 0.5, damage: 10, speed: 720, burst: 2, burstGap: 0.1,
    splash: { damage: 8, radius: 90 },
  },
  // 존슨 요원(대교 보스) 전용 저격총: interval초마다 빨간 조준선(volley.aim초 동안 보임)을 따라 volley.count발을 부채꼴로 한꺼번에 쏜다.
  // 체력이 절반 아래로 내려가면 volley.rage발. 일반 사격 대신 story.js가 쏜다(조준선이 보인 뒤 발사).
  jsniper: {
    id: 'jsniper', name: '존슨 저격총', interval: 1.5, damage: 30, speed: 2000, burst: 1,
    volley: { count: 3, rage: 5, spread: 7, aim: 0.8 },
  },
  rpg: {
    id: 'rpg', name: 'RPG', interval: 1, damage: 40, speed: 900, burst: 1, semi: true, mag: 1, reload: 1, total: 16, bloom: 0, zoom: 1.8, // 탄퍼짐 없음
    splash: { damage: 10, radius: 120 }, // 유도 없이 똑바로 날아간다
  },
  // 크로스보우: 조준경 달린 컴파운드 석궁. 한 발씩 걸어 쏘는 강한 화살(탄퍼짐 없음), 쏠 때마다 시위를 다시 건다
  crossbow: { id: 'crossbow', name: '크로스보우', interval: 0.3, damage: 75, speed: 1500, burst: 1, semi: true, mag: 1, reload: 1.1, total: 24, bloom: 0, zoom: 3 },
  // 3점사 소총: 방아쇠를 당길 때마다 3발을 빠르게 연달아(점사, 누를 때마다 한 번). 가까이에서도 피해가 줄지 않고, 멀수록 늘어난다(falloff)
  burstrifle: {
    id: 'burstrifle', name: '3점사 소총', interval: 0.3, damage: 12, speed: 820, burst: 3, burstGap: 0.07, mag: 30, reload: 2, total: 180, bloom: 0,
    semi: true, aiInterval: 0.42, zoom: 2.2, falloff: { near: 300, far: 1800, min: 1, max: 2 },
  },
  // 개틀링: 총열 여섯 개가 돌며 아주 빠르게 연사. 한 발은 약하지만 200발 큰 탄통(장전은 1.2초로 빠르다).
  // charge: 공격키를 꾹 누르고 있는 동안 총열을 돌려 충전하고(최대 charge.max초), 떼면 모은 만큼(가득이면 charge.rounds발) 쏟아낸다
  gatling: {
    id: 'gatling', name: '개틀링', interval: 0.045, damage: 5, speed: 800, burst: 1, mag: 200, reload: 1.2, total: 1000, bloom: 6,
    trigger: 'charge', charge: { max: 1.5, rounds: 60, min: 0.15 },
  },
  // AK-47: 돌격소총보다 한 발이 세고 조금 느린 연사
  ak47: { id: 'ak47', name: 'AK-47', interval: 0.13, damage: 11, speed: 780, burst: 1, mag: 30, reload: 2.2, total: 210, bloom: 4 },
  // 투척용 쌍단검(주무기로도, 보조무기로도): 양손의 단검 2개를 빠르게 연달아(burstGap) 던진다. 탄속 5배(던지는 순간 꽂힌다). 왼손 칼은 역수로 든다.
  // 던진 뒤와 새 칼을 꺼낼 때(reload) 한 자루는 손가락에 걸어 돌리고 한 자루는 위로 던졌다가 잡는다
  throwknives: {
    id: 'throwknives', name: '투척용 쌍단검', interval: 0.3, damage: 26, speed: 6500, burst: 2, burstGap: 0.09, mag: 2, reload: 0.8, total: 60,
    life: 0.6, alternate: true, knife: true, bloom: 2,
  },
  // 화염방사기: 불꽃을 뿜는다. 가까이에서 아주 세다. 범위를 넓혀 사거리 2배(불꽃 0.9초 ≈ 660 거리)·흩어지는 각도 20도
  flamethrower: {
    id: 'flamethrower', name: '화염방사기', interval: 0.05, damage: 4, speed: 650, burst: 1, mag: 80, reload: 2.4, total: 560,
    flame: { life: 0.9, spread: 20 },
  },
  // ── 전설 무기(상점 150코인) ──
  // 에너지 돌격소총: 푸른 에너지 볼트. 탄속이 매우 빠르고 엄폐물·경기장 끝에 3번까지 튕긴다
  energyrifle: {
    id: 'energyrifle', name: '에너지 돌격소총', interval: 0.16, damage: 9, speed: 2400, burst: 1, mag: 30, reload: 1.8, total: 240,
    bounces: 3, energy: true, legendary: true, bloom: 2,
  },
  // 에너지 쌍권총: 푸른 에너지 볼트를 아주 빠르게 연사한다. 250발(다 쏘면 두 자루를 빠르게 돌리며 1.2초 장전)·탄속 매우 빠름, 대신 한 발 피해가 낮다
  energydual: {
    id: 'energydual', name: '에너지 쌍권총', interval: 0.06, damage: 3, speed: 2400, burst: 1, mag: 250, reload: 1.2, total: 1250,
    energy: true, alternate: true, legendary: true, bloom: 3,
  },
  /**
   * 만년서리(전설, 상점 200코인): 얼음을 채운 2점사 소총. 아주 빠르게 2발씩 쏘고, 맞은 적은 slow.time초 동안 이동 속도가 slow.factor배가 된다.
   * 조준키를 누르면 얼음광선(beam → WEAPONS.frostbeam)을 쏘고, 맞은 적은 beam.freeze초 동안 움직이지 못한다(쿨타임 beam.cooldown초).
   */
  frostburst: {
    id: 'frostburst', name: '만년서리', interval: 0.24, damage: 13, speed: 1500, burst: 2, burstGap: 0.05, mag: 24, reload: 1.7, total: 216,
    legendary: true, frost: true, bloom: 1, zoom: 1.4, slow: { factor: 0.5, time: 0.5 }, beam: { weapon: 'frostbeam', freeze: 2, cooldown: 4 },
  },
  // 만년서리의 얼음광선(고를 수 없는 내부 무기): 피해는 없고 맞은 적을 얼린다. 굵어서 맞히기 쉽다
  frostbeam: { id: 'frostbeam', name: '얼음광선', interval: 4, damage: 0, speed: 3000, burst: 1, frost: true, freeze: 2, hitRadius: 22 },
  // 쌍 카타나(투척용 쌍수단검의 전설 등급): 양손 카타나를 번갈아 휘둘러 초승달 모양 검기 2개를 날린다.
  // 검기는 폭이 넓어(wave.radius) 맞히기 쉽고, 피해가 단검보다 높으며 적을 꿰뚫고 지나가 뒤의 적도 벤다(한 적에게는 한 번만).
  // 두 번 다 휘두르면(mag 2) 칼을 칼집에 '철컥' 끼웠다 다시 뽑으며 reload초 만에 다시 채운다
  twinkatana: {
    id: 'twinkatana', name: '쌍 카타나', interval: 0.35, damage: 45, speed: 1150, burst: 2, burstGap: 0.12, mag: 2, reload: 1,
    life: 0.65, alternate: true, wave: { radius: 60 }, legendary: true, bloom: 2,
  },
  /**
   * 뽑기 전설 무기(랜덤 뽑기에서 0.3% 확률로만 나옴, 상점에서는 못 삼). 빛의 버전: 노랑·하양·검정에 황금 금속 날개.
   * 쏘는 법은 일반 쌍권총·돌격소총과 같지만, 탄이 닿은 자리(lightStrike)에 노란 마법진이 생기고
   * strike.delay초 뒤 하늘에서 노란 레이저가 마법진으로 내리꽂혀 반지름 strike.radius 안의 적에게 strike.damage 피해.
   */
  baekya: {
    id: 'baekya', name: '백야', interval: 0.5, damage: 10, speed: 720, burst: 2, burstGap: 0.1, mag: 20, reload: 1.6, total: 160,
    legendary: true, light: true, gacha: true, alternate: true, bloom: 0,
    lightStrike: { delay: 0.2, damage: 50, radius: 70 },
  },
  seomgwang: {
    id: 'seomgwang', name: '섬광성신', interval: 0.2, damage: 7, speed: 760, burst: 1, mag: 30, reload: 2, total: 240,
    legendary: true, light: true, gacha: true, bloom: 3,
    lightStrike: { delay: 0.2, damage: 50, radius: 70 },
  },
  // ── 새 주무기 ──
  /**
   * 총검: 총열 아래 긴 칼날을 단 소총. 처음엔 총 모드로 탄퍼짐 없는 강력한 총알(damage)을 쏘고, 그 총알이 상대에게 명중하면 칼 모드로 바뀐다.
   * 칼 모드에서는 앞쪽 slash.arc도 부채꼴·slash.range 거리 안을 slash.interval초마다 베고, 칼이 명중하면 다시 총 모드가 된다(반복).
   * 조준키를 누르면 바라보는 쪽(옆·뒤로 움직이고 있으면 그쪽)으로 lunge.time초 동안 돌진한다. 공중에서도 위아래 어느 방향으로든 된다(쿨타임 lunge.cooldown초).
   */
  bayonet: {
    id: 'bayonet', name: '총검', interval: 0.45, damage: 45, speed: 1500, burst: 1, bloom: 0, mag: 5, reload: 1.6, total: 40, zoom: 1.2,
    bayonet: true, slash: { range: 230, arc: 110, interval: 0.35 }, lunge: { speed: 2600, time: 0.3, cooldown: 1.5 },
  },
  /**
   * 산탄총(주무기): 한 번에 pellets발. 그중 exact발은 늘 조준점에 맞고 나머지는 둘레로 흩어진다(spread도). 조준하면 모두 조준점 높이의 가로 한 줄로 모인다.
   * shellReload: 총신을 앞으로 밀고 오른쪽 칸에 1발, 왼쪽 약실 셋에 1발씩 차례로 넣은 뒤 총신을 당긴다. 넣은 만큼 바로 쏠 수 있다(장전 중 사격 가능).
   */
  pumpshotgun: {
    id: 'pumpshotgun', name: '산탄총', interval: 0.85, damage: 12, speed: 900, burst: 1, mag: 4, reload: 2.4, total: 48,
    pellets: 9, exact: 3, spread: 20, life: 0.55, bloom: 0, shellReload: true,
  },
  /**
   * 와일드캣(주무기): 아주 긴 탄창을 끼운 스코프 없는 소총. 매우 빠르게 쏟아 내지만 장전이 느리다.
   * rage: 총알이 남아 있을 때 스스로 장전(수동 장전)하면 장전이 끝난 뒤 rage.time초 동안 피해가 rage.bonus(30%)만큼 는다.
   */
  wildcat: {
    id: 'wildcat', name: '와일드캣', interval: 0.05, damage: 7, speed: 860, burst: 1, mag: 70, reload: 3.6, total: 490, bloom: 4.5, zoom: 1.25,
    rage: { time: 2, bonus: 0.3 },
  },
  // 경기관총: 100발 탄띠, 꾸준히 빠르게 연사(장전이 길다)
  lmg: { id: 'lmg', name: '경기관총', interval: 0.09, damage: 8, speed: 820, burst: 1, mag: 100, reload: 4.2, total: 500, bloom: 5 },
  // 지정사수소총: 한 발이 세고 탄속이 빠른 반자동 소총(10발)
  dmr: { id: 'dmr', name: '지정사수소총', interval: 0.45, damage: 26, speed: 1300, burst: 1, mag: 10, reload: 2.3, total: 70, zoom: 2.5, bloom: 1.5 },
  // 리볼버: 느리지만 한 발이 매우 센 6연발 권총(반자동). 장전할 때 총알을 하나씩 넣는다. 조준키로 줌인한 채 쏘면 남은 총알을 fan초마다 빠르게 연사한다.
  // 주무기로도, 보조무기로도 들 수 있다
  revolver: {
    id: 'revolver', name: '리볼버', interval: 0.55, damage: 38, speed: 900, burst: 1, mag: 6, reload: 2.4, total: 48, bloom: 2.5, semi: true, aiInterval: 0.7, roundReload: true, fan: 0.09, zoom: 1.4,
  },
  // 기관권총: 한 손으로 쏘는 아주 빠른 연사 권총(한 발은 약함, 25발)
  machinepistol: { id: 'machinepistol', name: '기관권총', interval: 0.065, damage: 5, speed: 760, burst: 1, mag: 25, reload: 1.5, total: 300, bloom: 7 },
  sniper: {
    id: 'sniper', name: '저격총', interval: 1, damage: 60, speed: 1600, burst: 1, semi: true, mag: 5, reload: 2.4, total: 30,
    // 조준키를 누르고 있는 동안 스코프로 zoom배 확대해 본다. 발사 버튼을 누를 때마다 한 발. 헤드샷이면 즉사. 탄퍼짐 없음
    note: '팀 진영에 강철 엄폐물', zoom: 4, bloom: 0, headshotKill: true,
  },
  // 제작자 전용 주무기: 커다란 레이저포. 전투 시작 30초 뒤부터 쏠 수 있고, 쏘면 유도되는 거대 레이저가 상대를 즉사시킨다.
  instakill: {
    id: 'instakill', name: '즉사기', interval: 10, damage: 9999, burst: 1, instakill: true, readyAfter: 30, homing: 180, beamWidth: 40,
  },
  // 드론(R-10) 전용 주무기
  // R-10 레이저 캐논: 붉은 레이저 탄환을 3점사. 배터리 15발(5번 점사, 약 3초)을 쏘면 방전되고 2초 쉬면 가득 찬다.
  laser: {
    id: 'laser', name: '레이저 캐논', interval: 0.7, damage: 20, speed: 1400, burst: 3, burstGap: 0.08,
    battery: { shots: 15, recharge: 2 },
  },
  // 보조무기
  // 기관단총: 한 탄창(60발)을 순식간에 쏟아내는 대신 탄퍼짐이 심하고(bloom) 쏠수록 총구가 위로 튄다(반동 recoil: 한 발마다 라디안, 최대 recoil.max)
  smg: { id: 'smg', name: '기관단총', interval: 0.02, damage: 4, speed: 800, burst: 1, mag: 60, reload: 1.8, total: 720, bloom: 16, recoil: { kick: 0.012, max: 0.32, recover: 1.2 } },
  /**
   * 우지: 각진 검은 몸통에 긴 탄창이 손잡이 밑으로 나온 기관단총(우밋이 준 사진). 기관단총보다 연사는 느리지만 훨씬 정확하다.
   */
  uzi: { id: 'uzi', name: '우지', interval: 0.11, damage: 14, speed: 900, burst: 1, mag: 32, reload: 1.6, total: 256, bloom: 1.2, zoom: 1.7 },
  /**
   * 스프레이: 권총처럼 생긴 5점사 총(우밋이 준 사진). 옆으로 눕혀 들고 쏜다. guardBreak: 폭동 진압 방패의 방어와 카타나의 반사를 무시한다.
   */
  spray: {
    id: 'spray', name: '스프레이', interval: 0.5, damage: 8, speed: 850, burst: 5, burstGap: 0.045, mag: 20, reload: 1.5, total: 200, bloom: 5,
    guardBreak: true,
  },
  /**
   * 그래플러: 줄 달린 갈고리를 쏘아 맞은 자리(건물·고지대·엄폐물·바닥)에 걸고 그곳으로 빠르게 날아간다. 하늘처럼 걸릴 데가 없으면 쿨타임 없이 다시 쏠 수 있다.
   * 쿨타임 4초(메모에 적힌 값)
   */
  grappler: {
    id: 'grappler', name: '그래플러', interval: 4, damage: 0, burst: 1, semi: true, ownCooldown: true, grapple: { range: 3200, speed: 3400 },
  },
  // 단검: 조준한 뒤 떼면 조준 방향으로 매우 빠르게 돌진해, 상대 몸에 닿으면 큰 피해. 돌진 뒤 자기 레일로 돌아온다.
  dagger: {
    id: 'dagger', name: '단검', interval: 0.35, damage: 100, burst: 1, trigger: 'release', ownCooldown: true,
    dash: { speed: 2400 },
  },
  // 샷건: 조준한 뒤 떼면 부채꼴로 여러 발(쿨타임 대신 2발짜리 더블배럴 탄창)
  shotgun: {
    id: 'shotgun', name: '샷건', interval: 0.6, damage: 40, speed: 900, burst: 1, trigger: 'release', mag: 2, reload: 1.5, total: 16,
    pellets: 10, spread: 40, bloom: 2, // 유도 없이 총알 10개가 부채꼴로
  },
  // 화염폭탄(보조무기): 조준한 뒤 떼면 포물선으로 던진다. 떨어진 자리에서 터지고(폭발 splash), 바닥에 fire.life초 동안 반경 fire.radius의
  // 불길이 남아 그 안의 적에게 초당 fire.dps 피해를 계속 준다(높이 뛰어 있으면 닿지 않음). 쿨타임은 없고 한 판에 3개
  firebomb: {
    id: 'firebomb', name: '화염폭탄', interval: 0.6, damage: 0, speed: 760, burst: 1, trigger: 'release', mag: 3, total: 3,
    thrown: true, range: 650, splash: { damage: 15, radius: 150 }, fire: { radius: 2200, life: 5, dps: 30 }, // 불길 범위 10배(220 → 2200)
  },
  // 카타나(보조무기): 조준한 뒤 떼면 앞을 가로로 크게 벤다. 단검(몸에 닿아야 함)보다 훨씬 넓게:
  // 앞쪽 slash.arc도 부채꼴, slash.range 거리 안의 적 모두에게 피해. 쿨타임 없음(휘두르는 시간만)
  // reflect: 조준키를 누르면 time초 동안 날아오는 총알을 튕겨 내고 그 피해를 쏜 사람에게 돌려준다. 다시 쓸 때까지 cooldown초(메모에 적힌 값)
  katana: {
    id: 'katana', name: '카타나', interval: 0.55, damage: 120, burst: 1, trigger: 'release', ownCooldown: true, zoom: 1.2,
    slash: { range: 280, arc: 150 }, reflect: { time: 1, cooldown: 4 },
  },
  // 폭동 진압 방패(보조무기): 누르면 몸 앞에 방패를 세운다. shield.time초 동안(또는 shield.hp만큼 막을 때까지)
  // 앞쪽 shield.arc도 안에서 오는 공격(탄·폭발·칼)의 피해를 막는다(합쳐 500). 쿨타임은 없고 한 판에 방패 5장
  riotshield: {
    id: 'riotshield', name: '폭동 진압 방패', interval: 0.4, damage: 0, burst: 1, mag: 5, total: 5,
    shield: { hp: 500, time: 6, arc: 140 },
  },
  // 섬광탄 권총(보조무기): 조준한 뒤 떼면 섬광탄이 곡선(포물선)으로 날아가 떨어진 자리에서 번쩍 터진다.
  // 반경 flash.radius 안에서 섬광이 보이는(구조물에 가리지 않은) 적은 가까울수록 오래(최대 flash.blind초) 눈이 먼다. 쿨타임은 없고 한 판에 8발
  flaregun: {
    id: 'flaregun', name: '섬광탄 권총', interval: 0.6, damage: 0, speed: 900, burst: 1, trigger: 'release', mag: 1, reload: 1, total: 8,
    thrown: true, range: 900, flash: { radius: 2100, blind: 3 }, // 섬광 범위 5배(420 → 2100)
  },
  // 유탄 발사기(보조무기, 스코프 달림): 조준한 뒤 떼면 유탄 3발을 연달아 쏜다(burst). 유탄은 맞거나 엄폐물에 닿거나 life초 뒤 터진다.
  // 직격 25, 주변 폭발 25(직격 맞은 사람은 폭발 피해를 또 받지 않음). 다 쏜 뒤 쿨타임 15초(이 무기만 따로)
  grenadelauncher: {
    id: 'grenadelauncher', name: '유탄 발사기', interval: 15, damage: 25, speed: 860, burst: 3, burstGap: 0.22, trigger: 'release', ownCooldown: true, mag: 18, total: 18,
    splash: { damage: 25, radius: 220 }, life: 1.25, scoped: true, zoom: 2, bloom: 3, // 폭발 범위 2배(110 → 220)
  },
  // 전기충격기 발사기(보조무기): 조준한 뒤 떼면 전기충격기를 포물선으로 던지듯 쏜다(엄폐물·사람 위로 range만큼).
  // 떨어진 자리에서 원형으로 전기가 퍼져 나가고(field.spread초 동안 반지름 field.radius까지, field.life초 동안 남음),
  // 그 전기에 닿은 적은 freeze초 동안 움직이지 못한다(공중에 높이 뛰어 있으면 닿지 않음). 쿨타임은 없고 한 판에 6발
  stunlauncher: {
    id: 'stunlauncher', name: '전기충격기 발사기', interval: 0.6, damage: 0, speed: 760, burst: 1, trigger: 'release', mag: 1, reload: 1.2, total: 6,
    thrown: true, range: 650, field: { radius: 630, spread: 0.45, life: 1.6, freeze: 2 }, // 범위 3배(210 → 630)
  },
  /** 연막탄(보조무기): 조준한 뒤 떼면 던진다. 떨어진 자리에 smoke.life초 동안 짙은 연기가 차고, 연기 너머는 보이지 않아 AI도 겨누지 못한다. 한 판에 4개 */
  smokebomb: {
    id: 'smokebomb', name: '연막탄', interval: 0.6, damage: 0, speed: 820, burst: 1, trigger: 'release', mag: 4, total: 4,
    thrown: true, range: 700, smoke: { radius: 480, spread: 0.8, life: 12 },
  },
  /**
   * 터렛(보조무기): 누르면 바라보는 쪽 바로 앞에 자동 포탑을 세운다. 체력 turret.hp, 사거리 안의 가장 가까운 적을 turret.interval초마다 쏜다.
   * 부서질 때까지 서 있고 한 판에 2개까지 세운다.
   */
  turret: {
    id: 'turret', name: '터렛', interval: 0.8, damage: 6, burst: 1, semi: true, mag: 2, total: 2,
    turret: { hp: 300, range: 1700, interval: 0.14, turn: 5, build: 0.7 },
  },
  // 터렛이 쏘는 총알(고를 수 없는 내부 무기)
  turretshot: { id: 'turretshot', name: '터렛', interval: 0.14, damage: 6, speed: 900, burst: 1 },
  /**
   * 창(보조무기): 발사키는 앞으로 빠르게 thrust.count번 찌르기(사거리가 길다). 조준키를 누른 채 발사하면 창을 던진다.
   * 던진 창은 벽이나 바닥에 박혀 남고 다시 주울 수 있다(바닥의 창은 다가가면, 벽의 창은 장전키로). 벽에 박힌 창 위에는 우리 팀만 올라설 수 있다.
   */
  spear: {
    id: 'spear', name: '창', interval: 0.62, damage: 45, burst: 3, burstGap: 0.12, mag: 3, total: 3, zoom: 1.3,
    thrust: { range: 430, arc: 26 }, hurl: { weapon: 'spearthrow', interval: 0.7 },
  },
  // 던진 창(고를 수 없는 내부 무기): 묵직하게 날아가 닿은 자리에 박힌다
  spearthrow: { id: 'spearthrow', name: '창 던지기', interval: 0.7, damage: 130, speed: 1100, burst: 1, life: 3, hitRadius: 12, spear: true, gravity: 380 },
  /**
   * 구급상자(전설 보조무기, 상점 150코인): 경기마다 uses번(1번)만 쓸 수 있다. 누르면 heal.time초 동안 팔에 붕대를 감고(그동안 못 쏨),
   * 다 감으면 체력을 heal.amount(200) 회복한다(최대 체력까지). 감는 도중에 쓰러지면 회복하지 않는다.
   */
  medkit: {
    id: 'medkit', name: '구급상자', interval: 1, damage: 0, burst: 1, ownCooldown: true, legendary: true, uses: 1,
    heal: { amount: 200, time: 1.4 },
  },
  /**
   * 워프스톤(전설 보조무기, 상점 150코인): 조준한 뒤 떼면 포물선을 그리며 곡선으로 날아가(고개를 들수록 멀리) 떨어진 자리로
   * 순간이동한다. 쿨타임은 없고 한 판에 10개
   */
  warpstone: {
    id: 'warpstone', name: '워프스톤', interval: 0.5, damage: 0, speed: 900, burst: 1, trigger: 'release', mag: 10, total: 10,
    thrown: true, range: 900, warp: true, legendary: true,
  },
  // ── 랭크전 단검 배틀 전용(모든 무기 대신 단검만) ──
  // 투척 단검(주무기): 누르면 조준 방향으로 단검을 던진다(빠르게 날아가 life초 뒤 떨어짐). 쿨타임 1초
  rknife: { id: 'rknife', name: '투척 단검', interval: 1, damage: 60, speed: 1300, burst: 1, life: 0.6, knife: true, ownCooldown: true },
  // 단검 돌진(보조무기): 조준한 뒤 떼면 조준 방향으로 돌진해 닿으면 피해. 쿨타임 1초
  rdash: { id: 'rdash', name: '단검 돌진', interval: 1, damage: 100, burst: 1, trigger: 'release', ownCooldown: true, dash: { speed: 2400 } },
  // 수류탄(아이템): 아이템 버튼으로 지금 조준 방향에 바로 던진다. interval은 던진 뒤의 쿨타임
  grenade: {
    id: 'grenade', name: '수류탄', interval: 50, damage: 0, speed: 700, burst: 1, thrown: true,
    splash: { damage: 50, radius: 600 }, // 폭발 범위 절반(1200 → 600)
  },
  // ── 강습 건쉽(상점 100코인 캐릭터) 전용 무기 ──
  /**
   * 유도미사일(보조무기): 한 발 50. pattern 'loiter': 쏘면 공중으로 솟으며 orbit초 동안 빠르게 원을 그리고(초당 omega 라디안),
   * hover초 동안 공중에 멈춰 가장 가까운 적을 조준한 뒤, 그 적에게 dash배 빠르기로 날아간다(그 뒤로도 위아래까지 약하게 유도).
   * 맞거나 끝에서 터진다. 쿨타임 4초
   */
  gsmissile: {
    id: 'gsmissile', name: '유도미사일', interval: 4, damage: 50, speed: 750, burst: 1, ownCooldown: true,
    splash: { damage: 15, radius: 120 }, homing: { turnRate: 0.9, vertical: true }, life: 4, // 유도 약하게(2 → 0.9)
    pattern: { kind: 'loiter', orbit: 0.55, omega: 11, rise: 260, hover: 0.4, dash: 1.4 },
  },
  /**
   * 미사일 5연발(주무기): 작은 미사일 5발을 연달아 쏜다. 각각 7(맞히면 직격 7, 빗나가면 터져 근처에 7).
   * autoFire: 발사키와 상관없이 살아 있는 동안 interval초마다 5발씩 계속 쏜다(다른 무기를 들고 있어도).
   * pattern 'swarm': 5발이 spread도 부채꼴로 흩어져 나가 공중에서 저마다 빠르게 원을 turns바퀴 그리며 돈 뒤(omega, 방향은 번갈아),
   * 가장 가까운 적에게 세게 유도되어(위아래 포함) 날아간다.
   */
  gsrockets: {
    id: 'gsrockets', name: '미사일 5연발', interval: 1, damage: 7, speed: 750, burst: 5, burstGap: 0.08, autoFire: true,
    splash: { damage: 7, radius: 90 }, homing: { turnRate: 2.5, vertical: true }, life: 5.5, // 유도 약하게(6 → 2.5)
    pattern: { kind: 'swarm', spread: 100, turns: 3, omega: 12, rise: 160 },
  },
  /**
   * 게틀링(강습 건쉽 아이템, 수류탄 대신): 아이템 버튼을 누르고 있는 동안(hold) interval초마다 탄속이 매우 빠른 총알을 연사한다.
   * 앞부분 총열 묶음이 돌며 쏜다
   */
  gsgatling: {
    id: 'gsgatling', name: '게틀링', interval: 0.05, damage: 4, speed: 3200, burst: 1, hold: true,
  },
  // ── 스토리 모드 3스테이지(하늘) 공중전 ──
  // 라이트닝(주인공 전용기) 기관포: 20mm·12.7mm 기관포를 한꺼번에 쏜다(2발이 나란히)
  lightning: { id: 'lightning', name: '라이트닝 기관포', interval: 0.16, damage: 9, speed: 1300, burst: 1, arrows: 2, arrowGap: 30 },
  // 과냉각(공중전 보조무기): 누르면 active초 동안 주무기 연사 간격이 rate배로 짧아지고 한 발 피해는 boost.damage(3)가 된다. interval은 다시 쓸 때까지의 쿨타임
  overcool: { id: 'overcool', name: '과냉각', interval: 15, damage: 0, burst: 1, ownCooldown: true, boost: { active: 5, rate: 0.3, damage: 3 } },
  // 미사일(공중전 아이템): 아이템 버튼으로 쏘는 미사일(유도 없음)
  missile: {
    id: 'missile', name: '미사일', interval: 6, damage: 60, speed: 950, burst: 1,
    splash: { damage: 25, radius: 150 },
  },
  // ISB 건쉽 미사일 3연발(아이템): 유도 없이 똑바로 날아가는 미사일 3발을 burstGap 간격으로 연달아 쏜다. 맞거나 끝에서 터진다
  gsmissile3: {
    id: 'gsmissile3', name: '미사일 3연발', interval: 7, damage: 22, speed: 900, burst: 3, burstGap: 0.18, life: 1.4,
    splash: { damage: 10, radius: 120 },
  },
  // ISB 건쉽 기관포
  gunship: { id: 'gunship', name: '건쉽 기관포', interval: 0.8, damage: 14, speed: 820, burst: 2, burstGap: 0.12 },
  // 데스스타(거대 비행선) 산탄포: 부채꼴로 여러 발
  flak: { id: 'flak', name: '데스스타 산탄포', interval: 1.3, damage: 14, speed: 640, burst: 1, pellets: 7, spread: 70 },
  // 데스스타 3갈래 미사일: interval초마다 가장 가까운 라이트닝 쪽으로 volley.count발을 volley.spread도 간격 부채꼴로(유도 없음)
  dsmissile: {
    id: 'dsmissile', name: '데스스타 미사일', interval: 4, damage: 30, speed: 560, burst: 1,
    splash: { damage: 15, radius: 120 }, volley: { count: 3, spread: 28 },
  },
};
/**
 * 탄속 배율: 모든 총기(던지는 무기 빼고)의 탄속을 원래 표의 3배로. 화염방사기는 사거리가 그대로 짧도록 불꽃 수명을 그만큼 줄인다.
 */
export const BULLET_SPEED_SCALE = 3;
for (const w of Object.values(WEAPONS)) {
  if (!w.speed || w.thrown) continue;
  w.speed *= BULLET_SPEED_SCALE;
  if (w.flame) w.flame.life /= BULLET_SPEED_SCALE;
}
/**
 * 탄속 무한(히트스캔): RPG·화염방사기·유탄 발사기·전기충격기 발사기·수류탄·화염폭탄을 뺀 모든 총은 쏘는 순간 맞는다.
 * 한 틱(1/60초) 만에 맵 끝까지 가는 빠르기(HITSCAN_SPEED)로 쏘아, 그 선분에서 처음 닿는 사람·엄폐물·구조물에 맞는다(탄 대신 빛줄기가 보인다).
 * 폭발하는 미사일·로켓(splash), 원을 그리며 나는 미사일(pattern), 포물선으로 던지는 무기(thrown)는 그대로 날아간다.
 */
export const HITSCAN_SPEED = 1e6;
export const NOT_HITSCAN = ['rpg', 'flamethrower', 'grenadelauncher', 'stunlauncher', 'grenade', 'firebomb', 'spearthrow'];
for (const w of Object.values(WEAPONS)) {
  if (!w.speed || w.thrown || w.splash || w.flame || w.pattern || NOT_HITSCAN.includes(w.id)) continue;
  w.travelSpeed = w.speed; // 날아가는 탄이었을 때의 빠르기(시험에서 히트스캔을 끌 때)
  w.speed = HITSCAN_SPEED;
  w.hitscan = true;
}

/**
 * 스토리 모드 3스테이지 하늘(공중전) 공통 수치. planeSpeed는 라이트닝 이동 속도 배율(캐릭터 기본 속도 대비),
 * enemyFlyIn은 건쉽이 화면 위에서 날아 들어오는 시간(초), dsFirstVolley는 데스스타 전투 시작 뒤 첫 미사일까지(초).
 */
export const SKY = { planeSpeed: 1.3, enemyFlyIn: 1.2, dsFirstVolley: 2.5 };
/**
 * 공중전(하늘) 고도: 라이트닝·강습 건쉽·적 건쉽 모두 점프키(위)·회피키(아래)로 고도를 바꾼다(AI도).
 * start: 시작 고도(예전 공중전 높이가 0), min·max: 오르내릴 수 있는 범위(아래로도 내려갈 수 있다), climb: 초당 오르내리는 빠르기. 데스스타는 start 높이에 떠 있다.
 * 높이가 다르면 위아래로 겨눠야 맞는다(커다란 비행체는 몸 크기만큼 위아래로도 크다).
 */
export const SKY_ALT = { start: 0, min: -400, max: 500, climb: 450 };
/**
 * 밸런스 메뉴에서 조정하는 공통 규칙.
 * swapTime: 경기 중 무기 교체 후 다시 쏠 수 있을 때까지의 시간(초). 교체로 쿨타임을 건너뛰지 못하게 한다.
 * bulletLife: 탄환 수명(초). throwRange: 수류탄이 날아가 터지는 거리. dashRange: 단검 돌진이 돌아오기 전까지 가는 최대 거리.
 */
/**
 * spreadScale: 탄퍼짐 정도(%). 무기마다 bloom(도)만큼 조준 방향 둘레로 무작위로 흩어지는데, 그 각도에 이 배율을 곱한다(0이면 탄퍼짐 없음).
 * headshotBonus: 머리를 맞히면 더하는 피해(저격총은 즉사).
 */
/** 조준키 줌인: 무기에 zoom이 없으면 이만큼 확대하고, 조준하고 있는 동안 탄퍼짐은 ADS_BLOOM배로 줄고 걷는 속도는 ADS_WALK배가 된다 */
/** 이 배율부터는 스코프 화면(둥근 조준경)으로 보고 손에 든 총을 숨긴다 */
export const SCOPE_ZOOM = 3;
export const ADS_ZOOM = 1.5;
export const ADS_BLOOM = 0.45;
export const ADS_WALK = 0.75;
/** 반자동 무기: 쿨타임이 끝나기 이만큼(초) 전에 누른 발사도 받아 준다 */
export const TRIGGER_BUFFER = 0.15;
export const RULES = { swapTime: 0.4, bulletLife: 2, throwRange: 600, dashRange: 900, spreadScale: 100, headshotBonus: 15 };
export const WEAPON_IDS = Object.keys(WEAPONS);
/**
 * 준비 화면에서 고르는 주무기·보조무기. 경기 중에는 고른 주무기·보조무기 사이만 바꾸고,
 * 수류탄은 아이템 버튼으로 바로 던진다.
 */
export const PRIMARY_IDS = ['rifle', 'pistol', 'dual', 'rpg', 'sniper', 'crossbow', 'flamethrower', 'burstrifle', 'gatling', 'ak47', 'throwknives',
  'bayonet', 'pumpshotgun', 'wildcat', 'lmg', 'dmr', 'revolver', 'machinepistol',
  'energyrifle', 'energydual', 'frostburst', 'twinkatana', 'baekya', 'seomgwang'];
/**
 * 공짜 주무기는 없다: 전설 무기를 뺀 모든 주무기는 무기 선택에서 10코인(UNLOCK_PRICE)을 내고 산다. 보조무기는 전설만 빼고 모두 공짜.
 * 아직 산 주무기가 없으면 보조무기 권총(FALLBACK_WEAPON)을 주무기 자리에 들고 나간다.
 */
export const FREE_WEAPONS = [];
export const FALLBACK_WEAPON = 'pistol';
export const UNLOCK_PRICE = 10;
/** 상점에서 사야 쓸 수 있는 전설 무기 */
export const LEGENDARY_IDS = PRIMARY_IDS.filter((id) => WEAPONS[id].legendary);
export const SECONDARY_IDS = ['pistol', 'revolver', 'uzi', 'spray', 'smg', 'grappler', 'dagger', 'shotgun', 'grenadelauncher', 'stunlauncher', 'firebomb', 'katana', 'riotshield', 'flaregun', 'smokebomb', 'throwknives', 'spear', 'turret', 'medkit', 'warpstone'];
export const DEFAULT_SECONDARY = 'smg';
/** 보조무기는 최대 MAX_SECONDARIES개까지 골라 들고 간다(칸 이름 secondary·secondary2·secondary3) */
export const MAX_SECONDARIES = 3;
export const SLOT_ORDER = ['primary', 'secondary', 'secondary2', 'secondary3'];
export const SLOT_NAME = { primary: '주무기', secondary: '보조무기', secondary2: '보조무기 2', secondary3: '보조무기 3' };
/** 칸 이름 → 보조무기 순번(0부터). 주무기면 -1 */
export const secondaryIndex = (slot) => (slot === 'secondary' ? 0 : slot === 'secondary2' ? 1 : slot === 'secondary3' ? 2 : -1);
/** 보조무기 순번 → 칸 이름 */
export const secondarySlot = (i) => (i === 0 ? 'secondary' : `secondary${i + 1}`);
/** 고른 보조무기 목록 정리: 목록에 있는 것만, 겹치지 않게, 최대 MAX_SECONDARIES개(없으면 기본 하나) */
export function normalizeSecondaries(list) {
  const out = [];
  for (const id of Array.isArray(list) ? list : [list]) if (SECONDARY_IDS.includes(id) && !out.includes(id)) out.push(id);
  return out.length ? out.slice(0, MAX_SECONDARIES) : [DEFAULT_SECONDARY];
}

/**
 * weapon이 있는 캐릭터는 주무기가 그 무기로 고정되고 보조무기·수류탄을 쓸 수 없다(R-10, 제작자).
 * drone: 떠 있는 드론(둥실 뜨는 모습). hidden: 선택 화면에 보이지 않는 숨겨진 캐릭터로,
 * unlockFrom 캐릭터 버튼을 빠르게 unlockTaps번(기본 3번) 누르면 그 자리에 나타난다.
 * bonusDamage: 상대 플레이어에게 피해를 줄 때마다 더하는 추가 피해.
 * jetpack: 제트팩으로 떠서 움직이고, 움직일 때 제트팩에서 불꽃이 나온다(아크 트루퍼). jetpackNozzle은 그림 안 분사구 위치(0~1).
 * pictured: 그림에서 들고 있는 주무기. 선택 화면에서 그 캐릭터를 고르면 주무기도 이 무기로 바뀐다(바꿀 수 있음).
 * maxHp는 최대 체력, radius는 몸 판정(히트 박스) 반지름, speed는 초당 이동 속도, scale은 그림 크기 배율.
 * maxHp·radius·speed는 밸런스 메뉴에서 캐릭터별로 조정한다.
 */
export const CHARACTERS = [
  { id: 'earth-arrow', name: '온이름', maxHp: 1000, radius: BODY_RADIUS, speed: MAX_SPEED },
  { id: 'earth-pizza', name: '피자럭스', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED },
  // 지구방위팀 요원들(사용자가 준 캐릭터 소개 그림). 키 큰 전신 그림이라 조금 크게 그린다.
  { id: 'codename-x', name: '코드네임 X', pictured: 'rifle', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED, scale: 1.2 },
  { id: 'codename-v', name: '코드네임 V', pictured: 'dual', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED, scale: 1.2 },
  { id: 'codename-r', name: '코드네임 R', pictured: 'sniper', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED, scale: 1.2 },
  { id: 'sirius-k', name: '시리우스 K', pictured: 'pistol', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED, scale: 1.2 },
  { id: 'isb-agent-1', name: '요원 1', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED },
  { id: 'isb-agent-2', name: '요원 2', maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED },
  {
    id: 'r10', name: 'R-10', drone: true, weapon: 'laser', maxHp: 400, radius: 48, speed: MAX_SPEED, scale: 1.4,
    image: 'assets/characters/r10.svg',
  },
  // 스토리 모드 4스테이지(도로)의 보스: RPG 두 자루를 든 윌슨 요원(쌍 RPG 전용). 그림은 요원 2에 RPG 두 자루를 덧그린다.
  {
    id: 'wilson', name: '윌슨 요원', hidden: true, weapon: 'dualrpg', maxHp: 800, radius: BODY_RADIUS, speed: MAX_SPEED, scale: 1.2,
    image: 'assets/characters/isb-agent-2.png',
  },
  // 스토리 모드 5스테이지(대교)의 보스: 저격총을 든 존슨 요원(빨간 조준선 3발·체력 절반 아래면 5발). 그림은 요원 1에 저격총을 덧그린다.
  {
    id: 'johnson', name: '존슨 요원', hidden: true, weapon: 'jsniper', maxHp: 800, radius: BODY_RADIUS, speed: MAX_SPEED, scale: 1.2,
    image: 'assets/characters/isb-agent-1.png',
  },
  // 건 카타 수련장의 상대: 훈련용 전투 로봇(선택 화면에는 나오지 않음)
  {
    id: 'training-bot', name: '훈련용 전투 로봇', hidden: true, maxHp: MAX_HP, radius: BODY_RADIUS, speed: MAX_SPEED,
    image: 'assets/characters/training-bot.svg',
  },
  // 스토리 모드 3스테이지(하늘)의 적: 선택 화면에는 나오지 않는다(hidden). aircraft는 위에서 본 비행체로 그린다.
  {
    id: 'gunship', name: '건쉽', hidden: true, aircraft: true, weapon: 'gunship', maxHp: 300, radius: 46, speed: 240 * SPEED_SCALE,
    image: 'assets/characters/gunship.svg',
  },
  {
    id: 'deathstar', name: '데스스타', hidden: true, aircraft: true, weapon: 'flak', maxHp: 3000, radius: 130, speed: 70 * 2,
    image: 'assets/characters/deathstar.svg',
  },
  /**
   * 강습 건쉽: 캐릭터 선택에는 없다(hidden). 스토리 공중전(3스테이지 하늘)에서 라이트닝 대신 고를 수 있다. 체력이 매우 높고,
   * 주무기는 계속 쏘는 미사일 5연발, 보조무기는 유도미사일로 고정(loadout), 아이템은 수류탄 대신 게틀링(item, 누르고 있는 동안 연사).
   * flier: 스테이지 위를 날아다니며 고도를 올리고 내린다(점프키 위로, 회피키 아래로). 1인칭 대신 뒤에서 보는 3인칭 화면.
   * 사지 않아도 스토리 공중전(3스테이지 하늘)에서는 라이트닝 대신 탈 수 있다(skyCraft).
   */
  {
    id: 'assault-gunship', name: '강습 건쉽', hidden: true, flier: true, item: 'gsgatling',
    loadout: { primary: 'gsrockets', secondaries: ['gsmissile'] },
    maxHp: 3000, radius: 80, speed: MAX_SPEED * 1.2, image: 'assets/characters/assault-gunship.svg',
  },
];

/**
 * 전투기: 경기장 가운데 하늘 위를 가로로 지나간다. 높이 날기 때문에 양 팀 탄환은 전투기 밑으로 그냥 지나간다.
 * 화면 안에 있는 동안 missile.interval마다 위(ISB)·아래(지구방위) 양쪽으로 미사일을 한 발씩 쏜다.
 * 미사일은 RPG처럼 터져 폭발 피해를 주고(양 팀 모두 맞음), 유도 없이 똑바로 날아가며,
 * 엄폐물 위로 넘어가 막히지도 깎지도 않는다. 빗나가면 목표 레일 선에서 터진다.
 */
export const JET = {
  y: ARENA_HEIGHT / 2,
  speed: 160,
  firstDelay: [3, 6],
  delay: [5, 11],
  length: 260,
  missile: {
    interval: 1, damage: 5, speed: 640, offset: 60, // 미사일 피해 20 → 5(폭발 범위 피해도 5)
    splash: { damage: 5, radius: 120 },
  },
};

/**
 * 탱크: 스토리 4스테이지(도로)에서 전투기 대신 나온다. 도로 가운데 차선을 따라 가로로 지나가며,
 * 화면 안에 있는 동안 shell.interval마다 위(ISB)·아래(지구방위) 양쪽으로 포탄을 한 발씩 쏜다(전투기 미사일과 같은 규칙:
 * 양 팀 모두 맞고, 엄폐물 위로 넘어가며, 빗나가면 목표 레일 선에서 터진다). 탄환은 탱크를 맞히지 못하고 그냥 지나간다.
 */
export const TANK = {
  y: 380, // 가운데 엄폐물(트럭)과 겹치지 않는 차선
  speed: 130,
  firstDelay: [3, 6],
  delay: [6, 12],
  length: 300,
  missile: {
    interval: 1.4, damage: 5, speed: 720, offset: 70,
    splash: { damage: 2, radius: 130 },
  },
};

/**
 * 건 카타 모드(스토리 모드·건 카타 수련장). warn: 버튼이 빛나는 시간 = 눌러야 하는 시간제한(초),
 * gap: 한 공격이 끝나고 다음 공격까지 쉬는 시간 [최소, 최대](초, 그 사이에서 무작위), damage: 못 막았을 때 깎이는 체력.
 * 밸런스 조정의 '건 카타' 칸에서 바꾼다.
 */
export const KATA = { warn: 1.5, gap: [0.55, 0.55], damage: 100 };

/**
 * 배: 스토리 5스테이지(대교)에서 전투기 대신 나온다. 다리 가운데가 벌어지면(openTime초 동안 열림) 그 틈의 강을 따라 가로로 지나가며,
 * 화면 안에 있는 동안 missile.interval마다 위(ISB)·아래(지구방위) 양쪽으로 대포를 한 발씩 쏜다(전투기 미사일과 같은 규칙).
 * 대포알은 맞으면(명중) damage(5), 폭발 범위에 닿으면 splash.damage(2). 배가 지나가면 다리가 다시 닫힌다.
 */
export const SHIP = {
  y: ARENA_HEIGHT / 2,
  speed: 200,
  firstDelay: [5, 8],
  delay: [8, 14],
  length: 460,
  openTime: 1.5,
  missile: {
    interval: 1.2, damage: 5, speed: 700, offset: 70,
    splash: { damage: 2, radius: 120 },
  },
};

/**
 * 대교로 가는 길(윌슨 요원을 물리친 뒤): 눈 내리는 길을 자동차로 달리며 구멍을 피한다. time초 동안 달리면 대교에 도착한다.
 * 구멍에 빠지면 체력 damage가 깎이고(1 아래로는 안 깎임) 잠깐(safe초) 다시 빠지지 않는다. 눈더미에 부딪히면 잠깐 느려진다.
 * steer는 좌우로 움직이는 속도(초당), speed는 길이 흘러가는 속도(초당), holes·drifts는 길 1000마다 놓이는 구멍·눈더미 수.
 */
export const DRIVE = { time: 20, speed: 700, steer: 560, damage: 20, safe: 0.8, holes: 2.4, drifts: 0.6 };

/**
 * 엄폐물: 모든 탄환(아군·적·전투기)을 막는 고정 사각형. 가운데 1개 + 팀 진영마다 1개(점대칭 배치).
 * 내구도 hp가 0이 되면 부서져 그 경기 동안 사라진다. 양 팀 총알과 RPG 폭발 범위가 내구도를 깎고,
 * RPG 직격은 rpgMultiplier배 피해를 준다. 전투기 미사일은 엄폐물을 넘어가 내구도를 깎지 않는다.
 */
export const COVER = { hp: 200, rpgMultiplier: 2 };
/**
 * 강철 엄폐물: 주무기로 저격총을 고른 플레이어마다 그 팀 진영에 경기 내내 하나씩 생긴다.
 * 부서지지 않고 양 팀 총알을 모두 막는다. 팀 엄폐물과 겹치지 않게 진영 반대쪽부터 채운다.
 */
export const STEEL = { w: 160, h: 44 };
export const COVERS = [
  { id: 'center', x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, w: 200, h: 48 },
  { id: 'earth', team: 'earth', x: 480, y: RAIL_Y.earth - 160, w: 170, h: 44 },
  { id: 'isb', team: 'isb', x: ARENA_WIDTH - 480, y: RAIL_Y.isb + 160, w: 170, h: 44 },
];
export const STEEL_SPOTS = {
  earth: [{ x: ARENA_WIDTH - 480, y: RAIL_Y.earth - 160 }, { x: ARENA_WIDTH / 2, y: RAIL_Y.earth - 160 }],
  isb: [{ x: 480, y: RAIL_Y.isb + 160 }, { x: ARENA_WIDTH / 2, y: RAIL_Y.isb + 160 }],
};

/**
 * 스토리 모드 2스테이지(복도)의 벽 포탑: 전투기 대신 나온다. 왼쪽 벽 위쪽·오른쪽 벽 아래쪽에 하나씩 붙어 있다.
 * 웨이브 전투 중 burst초 동안 interval마다 플레이어 쪽으로 포탄을 쏘고, rest초 쉬었다가 다시 쏜다(처음엔 firstDelay초 뒤).
 * 포탄은 엄폐물에 막히고, 맞으면 damage, 폭발 범위(splash)에 닿으면 splash.damage. ISB팀(요원)은 맞지 않는다.
 */
export const TURRET = {
  firstDelay: 4, burst: 5, rest: 10, interval: 1, damage: 5, speed: 620,
  splash: { damage: 2, radius: 100 },
};
export const TURRETS = [
  { id: 'turret-left', x: 46, y: 340, dir: 1 },
  { id: 'turret-right', x: ARENA_WIDTH - 46, y: 680, dir: -1 },
];

/**
 * 랭크전(2:2, 나 + AI 동료 vs AI 둘): 코인은 받지 않는 대신 이기면 랭크 레벨이 일반 전투의 2배(levels)로 오른다.
 * respawn: 탱크 쟁탈전·모함 점령전에서 쓰러진 뒤 자기 팀 시작 자리에서 다시 살아나기까지(초). 단검 배틀은 다시 살아나지 않는다(전멸하면 패배).
 * tank: 탱크 쟁탈전. 수비팀 시작 자리에 체력 hp의 거대한 탱크가 생기고, 둘레 radius 안에 수비팀이 있으면 초당 speed로 공격팀 시작 자리 쪽으로 간다.
 *   포탑은 interval초마다 range 안의 가장 가까운 공격팀에게 유도 없는 미사일(damage, 폭발 splash)을 쏜다. 공격팀은 맵에 숨겨진 폭탄 hidden개와
 *   수비팀에게 피해를 bombDamage 줄 때마다 얻는 폭탄(최대 earned개)을 모아 가운데 대포에 needed개를 넣으면 대포가 탱크를 부순다.
 * capture: 모함 점령전. 수비팀 마커 3개 중 win개를 점령하면 공격팀 승리, time초가 지나면 수비팀 승리. 마커 radius 안에 공격팀만 있으면
 *   fill초 만에 게이지가 차고(수비팀이 있으면 멈춤), 공격팀이 없으면 decay초 만에 다 빠진다. 한 번 점령한 마커는 되돌릴 수 없다.
 * dagger: 단검 배틀. 투척 단검·단검 돌진만(쿨타임 cooldown초).
 */
export const RANKED = {
  levels: 2, respawn: 5,
  tank: { hp: 3000, radius: 330, speed: 100, interval: 1.5, range: 1700, damage: 20, missileSpeed: 1100, splash: { damage: 6, radius: 100 },
    hidden: 2, earned: 2, bombDamage: 300, needed: 4, pickup: 70, deposit: 180, sight: 650 },
  capture: { time: 180, win: 2, radius: 230, fill: 12, decay: 6 },
  dagger: { cooldown: 1 },
};

export const TEAM_COLOR = { earth: '#247BDB', isb: '#D56A26' };
export const TEAM_NAME = { earth: '지구방위팀', isb: 'ISB팀' };

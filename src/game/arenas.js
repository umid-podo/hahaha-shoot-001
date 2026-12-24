import { ARENA_WIDTH, ARENA_HEIGHT, JUMP } from './config.js';
import { Plan, parkedWalls } from './plan.js';
import { buildMall, MALL } from './mall.js';
import { buildResort, buildDam, RESORT, DAM } from './resortdam.js';

/**
 * 손으로 꾸민 경기장 9곳: 성벽·얼음묘지·전쟁터·쇄빙선·대형쇼핑몰·리조트·댐·마리나 베이 샌즈·미로.
 * 가운데(시작 자리 0~1600 × 0~1000)는 비우고 그 둘레를 맵에 어울리는 구조물로 채운다.
 * 두 팀은 위(북)·아래(남)에서 시작하므로, 배·호텔처럼 하나뿐인 큰 구조물은 동서로 놓아 양 팀에서 같은 거리가 되게 한다.
 * skin은 고지대의 겉모습(render/skins.js), 엄폐물의 kind는 엄폐물 모양이다. deco는 충돌이 없는 장식 자리(render/stages.js).
 */
const CX = ARENA_WIDTH / 2, CY = ARENA_HEIGHT / 2;
const around = (hw, hh) => ({ minX: CX - hw, maxX: CX + hw, minY: CY - hh, maxY: CY + hh });
const padPower = (height) => Math.round(Math.sqrt(2 * JUMP.gravity * (height + 140)));
const pad = (id, x, y, height, h = 0) => ({ id, x, y, h, power: padPower(height - h) });

/** 가운데를 기준으로 점대칭인 짝까지 만든다(오르막길 방향도 뒤집는다) */
const pair = (list) => list.flatMap((o) => [o, {
  ...o, id: `${o.id}-m`, x: 2 * CX - o.x, y: 2 * CY - o.y, ...(o.ramp ? { ramp: { ...o.ramp, dir: -o.ramp.dir } } : {}),
}]);

/** 남북으로 뒤집은 짝까지 만든다 */
const mid = (list) => list.flatMap((o) => [o, { ...o, id: `${o.id}-m`, y: 2 * CY - o.y, ...(o.ramp ? { ramp: { ...o.ramp, dir: o.ramp.axis === 'y' ? -o.ramp.dir : o.ramp.dir } } : {}) }]);

/** 성벽: 성문 네 개가 뚫린 성벽과 모서리 탑, 성벽 위 순찰길, 바깥의 공성탑과 부서진 돌담 */
function rampart() {
  const S = { skin: 'stone' }, T = 240, H = 460;
  const W = 2700, D = 2100; // 가운데에서 성벽까지
  const side = (W - 280) - 260, front = D - 260;
  const highs = pair([
    // 북쪽 성벽 두 조각과 그 사이 성문 위 다리
    { id: 'rp-n1', x: CX - 280 - side / 2, y: CY - D, w: side, h: T, height: H, ...S, merlon: true },
    { id: 'rp-n2', x: CX + 280 + side / 2, y: CY - D, w: side, h: T, height: H, ...S, merlon: true },
    { id: 'rp-ngate', x: CX, y: CY - D, w: 562, h: T, height: H, bridge: true, ...S, merlon: true },
    // 서쪽 성벽
    { id: 'rp-w1', x: CX - W, y: CY - 280 - (front - 280) / 2, w: T, h: front - 280, height: H, ...S, merlon: true },
    { id: 'rp-w2', x: CX - W, y: CY + 280 + (front - 280) / 2, w: T, h: front - 280, height: H, ...S, merlon: true },
    { id: 'rp-wgate', x: CX - W, y: CY, w: T, h: 562, height: H, bridge: true, ...S, merlon: true },
    // 모서리 탑
    { id: 'rp-tnw', x: CX - W, y: CY - D, w: 520, h: 520, height: 700, ...S, merlon: true, roof: true },
    { id: 'rp-tne', x: CX + W, y: CY - D, w: 520, h: 520, height: 700, ...S, merlon: true, roof: true },
    // 성벽으로 올라가는 돌 비탈
    { id: 'rp-rn', x: CX - 1500, y: CY - D + T / 2 + 109, w: 1100, h: 220, height: H, ramp: { axis: 'x', dir: -1 }, ...S },
    { id: 'rp-rw', x: CX - W + T / 2 + 109, y: CY + 1150, w: 220, h: 1000, height: H, ramp: { axis: 'y', dir: 1 }, ...S },
    // 안뜰의 본성(시작 자리 양옆)과 둘을 잇는 높은 다리
    { id: 'rp-keep', x: CX - 1550, y: CY, w: 520, h: 560, height: 620, ...S, merlon: true },
    { id: 'rp-keep-step', x: CX - 1550, y: CY + 440, w: 520, h: 320, height: 300, ...S },
    // 안뜰의 우물·창고·낮은 담
    { id: 'rp-store', x: CX - 1850, y: CY - 1250, w: 420, h: 300, height: 220, skin: 'wood' },
    { id: 'rp-wall1', x: CX - 700, y: CY - 1150, w: 520, h: 90, height: 200, ...S },
    { id: 'rp-wall2', x: CX + 900, y: CY - 1300, w: 90, h: 520, height: 260, ...S },
    // 바깥의 공성탑: 꼭대기에서 성벽 위로 다리를 내린다
    { id: 'rp-siege', x: CX + 1300, y: CY - D - 760, w: 300, h: 300, height: 540, skin: 'wood', siege: true },
    { id: 'rp-siege-br', x: CX + 1300, y: CY - D - 365, w: 170, h: 510, height: 480, bridge: true, skin: 'wood' },
    { id: 'rp-siege-st', x: CX + 1010, y: CY - D - 760, w: 280, h: 260, height: 270, skin: 'wood' },
    // 부서진 바깥 돌담
    { id: 'rp-ruin1', x: CX - 1500, y: CY - D - 900, w: 700, h: 110, height: 240, ...S },
    { id: 'rp-ruin2', x: CX - 1905, y: CY - D - 700, w: 110, h: 500, height: 330, ...S },
    { id: 'rp-ruin3', x: CX + W + 900, y: CY - 700, w: 110, h: 900, height: 280, ...S },
    { id: 'rp-ruin4', x: CX + W + 1250, y: CY + 300, w: 420, h: 420, height: 420, ...S, merlon: true },
  ]);
  highs.push({ id: 'rp-long', x: CX, y: CY, w: 2600, h: 170, height: 620, bridge: true, ...S, merlon: true });
  const pads = pair([
    pad('rp-p1', CX - W + 500, CY - D + 500, 700), pad('rp-p2', CX - 1130, CY - 250, 620), pad('rp-p3', CX + 1650, CY - D - 700, 540),
    pad('rp-p4', CX + W + 900, CY + 300, 420),
  ]);
  const covers = pair([
    { id: 'rp-c1', x: CX - 330, y: CY - D - 420, w: 200, h: 44 }, { id: 'rp-c2', x: CX + 420, y: CY - 1650, w: 200, h: 44 }, { id: 'rp-c3', x: CX - 2050, y: CY + 330, w: 44, h: 200 },
    { id: 'rp-c4', x: CX - 1250, y: CY - 700, w: 200, h: 44 }, { id: 'rp-c5', x: CX - W - 420, y: CY + 330, w: 44, h: 200 }, { id: 'rp-c6', x: CX + 1600, y: CY - 900, w: 44, h: 200 },
  ].map((c) => ({ ...c, kind: 'crate' })));
  return { highs, pads, covers };
}

/** 얼음묘지: 얼음에 덮인 비석이 줄지어 서고, 얼음 영묘와 얼음 기둥, 솟은 수정이 있는 묘지 */
function icegrave() {
  const I = { skin: 'ice' };
  const highs = pair([
    // 북쪽 대영묘: 계단 세 단과 기둥, 꼭대기
    ...[0, 1, 2].map((i) => ({ id: `ig-st${i}`, x: CX, y: CY - 2300, w: 1500 - i * 260, h: 1100 - i * 220, height: 90 * (i + 1), ...I })),
    { id: 'ig-hall', x: CX, y: CY - 2380, w: 620, h: 420, height: 640, ...I, cross: true },
    ...[[-440, -330], [440, -330], [-440, 210], [440, 210]].map(([dx, dy], i) => ({ id: `ig-col${i}`, x: CX + dx, y: CY - 2300 + dy, w: 90, h: 90, height: 640, skin: 'icepillar' })),
    { id: 'ig-lintel', x: CX, y: CY - 2090, w: 970, h: 150, height: 670, bridge: true, ...I },
    // 옆 영묘 넷
    { id: 'ig-m1', x: CX - 2100, y: CY - 1500, w: 560, h: 460, height: 360, ...I, cross: true },
    { id: 'ig-m1s', x: CX - 2100, y: CY - 1150, w: 300, h: 250, height: 180, ...I },
    { id: 'ig-m2', x: CX + 2300, y: CY - 1250, w: 460, h: 560, height: 420, ...I, cross: true },
    { id: 'ig-m2s', x: CX + 1930, y: CY - 1250, w: 280, h: 300, height: 210, ...I },
    // 서쪽 얼음 다리
    { id: 'ig-t1', x: CX - 2700, y: CY - 420, w: 320, h: 320, height: 480, ...I },
    { id: 'ig-br', x: CX - 2700, y: CY + 260, w: 160, h: 1080, height: 480, bridge: true, ...I },
    { id: 'ig-t2', x: CX - 2700, y: CY + 940, w: 320, h: 320, height: 480, ...I },
    { id: 'ig-rp', x: CX - 2350, y: CY - 400, w: 384, h: 200, height: 240, ramp: { axis: 'x', dir: -1 }, ...I },
    // 솟은 얼음 수정
    ...[[-1250, -500, 760], [-1400, 700, 520], [-600, -1500, 620], [1300, -1900, 820], [-3400, -1700, 900], [-3500, 200, 640], [-900, 1550, 460], [3300, -2500, 700]]
      .map(([dx, dy, h], i) => ({ id: `ig-sp${i}`, x: CX + dx, y: CY + dy, w: 150, h: 150, height: h, skin: 'crystal' })),
  ]);
  // 비석: 커다란 것은 올라설 수 있고, 작은 것은 부서지는 엄폐물
  const rows = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) rows.push([-1900 + c * 330 + (r % 2) * 120, 1050 + r * 330 + ((c * 37) % 60)]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) rows.push([-3300 + c * 300, 1400 + r * 360 + ((c * 53) % 70)]);
  const clear = ([x, y]) => !highs.some((g) => Math.abs(CX + x - g.x) < g.w / 2 + 150 && Math.abs(CY + y - g.y) < g.h / 2 + 130);
  const graves = rows.filter(clear);
  highs.push(...pair(graves.filter((_, i) => i % 4 === 0).map(([x, y], i) => ({ id: `ig-g${i}`, x: CX + x, y: CY + y, w: 150, h: 60, height: 190, skin: 'grave' }))));
  const covers = pair(graves.filter((_, i) => i % 4 !== 0).map(([x, y], i) => ({ id: `ig-c${i}`, x: CX + x, y: CY + y, w: 96, h: 36, kind: 'tomb' })));
  covers.push(...pair([[-700, -800], [500, -1100], [-1700, 0], [1850, -650]].map(([x, y], i) => ({ id: `ig-f${i}`, x: CX + x, y: CY + y, w: 200, h: 80, kind: 'coffin' }))));
  const pads = pair([pad('ig-p1', CX - 900, CY - 2300, 640), pad('ig-p2', CX - 2350, CY + 900, 480), pad('ig-p3', CX + 2300, CY - 700, 420)]);
  return { highs, pads, covers };
}

/** 전쟁터: 참호를 이루는 흙둑과 모래주머니, 무너진 건물, 벙커, 부서진 탱크 */
function battlefield() {
  const M = { skin: 'mud' }, R = { skin: 'ruin' }, B = { skin: 'bunker' };
  // 참호: 나란한 흙둑 두 줄(사이 240을 걸어 다닌다), 군데군데 끊겨 드나드는 길이 있다
  const trench = (id, x, y, n) => Array.from({ length: n }, (_, i) => [-1, 1].map((s) => ({ id: `${id}-${i}${s > 0 ? 'b' : 'a'}`, x: x + i * 760 + (s > 0 ? 130 : 0), y: y + s * 190, w: 620, h: 130, height: 110, ...M }))).flat();
  const ruin = (id, x, y, k = 1) => [
    { id: `${id}-1`, x, y: y - 260, w: 640, h: 70, height: 420 * k, ...R }, { id: `${id}-2`, x: x - 285, y: y - 15, w: 70, h: 420, height: 300 * k, ...R },
    { id: `${id}-3`, x: x + 285, y: y - 105, w: 70, h: 240, height: 360 * k, ...R }, { id: `${id}-f`, x: x - 80, y: y - 120, w: 340, h: 210, height: 230, bridge: true, ...R },
  ];
  const highs = pair([
    ...trench('bf-t1', CX - 1900, CY - 1150, 3), ...trench('bf-t2', CX - 3600, CY - 2300, 5),
    ...ruin('bf-r1', CX - 1500, CY + 200), ...ruin('bf-r2', CX + 1900, CY - 1500, 1.3), ...ruin('bf-r3', CX - 3000, CY - 900, 1.1),
    // 벙커: 비탈로 지붕에 오른다
    { id: 'bf-b1', x: CX + 300, y: CY - 1800, w: 620, h: 420, height: 230, ...B }, { id: 'bf-b1r', x: CX + 300, y: CY - 2279, w: 240, h: 540, height: 230, ramp: { axis: 'y', dir: 1 }, ...B },
    { id: 'bf-b2', x: CX - 3300, y: CY + 500, w: 460, h: 560, height: 230, ...B }, { id: 'bf-b2r', x: CX - 2801, y: CY + 500, w: 540, h: 240, height: 230, ramp: { axis: 'x', dir: -1 }, ...B },
    // 감시탑
    { id: 'bf-w1', x: CX + 3300, y: CY - 600, w: 260, h: 260, height: 640, skin: 'wood', siege: true },
    // 부서진 탱크·트럭
    { id: 'bf-k1', x: CX - 1100, y: CY - 700, w: 260, h: 150, height: 110, skin: 'wreck' }, { id: 'bf-k2', x: CX + 1450, y: CY - 400, w: 260, h: 150, height: 110, skin: 'wreck' },
    { id: 'bf-k3', x: CX - 2300, y: CY - 1750, w: 260, h: 150, height: 110, skin: 'wreck' }, { id: 'bf-k4', x: CX + 2700, y: CY - 2400, w: 260, h: 150, height: 110, skin: 'wreck' },
  ]);
  const covers = pair([[-500, -820], [-1700, -650], [700, -900], [1250, -1150], [-2400, 100], [2500, -200], [-1200, -1600], [1600, -2100], [2700, -1100], [-700, -2600], [900, -2900], [-3700, -1500], [3500, -1500]]
    .map(([x, y], i) => ({ id: `bf-c${i}`, x: CX + x, y: CY + y, w: i % 3 === 2 ? 60 : 230, h: i % 3 === 2 ? 230 : 60, kind: i % 4 === 3 ? 'crate' : 'sandbag' })));
  const pads = pair([pad('bf-p1', CX + 3300, CY - 880, 640), pad('bf-p2', CX - 1060, CY + 180, 420)]);
  return { highs, pads, covers };
}

/** 쇄빙선: 서쪽에는 빙산 사이에 낀 쇄빙선, 동쪽에는 북극기지. 배의 갑판과 기지 지붕이 긴 다리 두 개로 이어진다 */
function icebreaker() {
  const SX = CX - 2500, BX = CX + 2500, DECK = 420;
  const hull = { skin: 'hull' }, berg = { skin: 'berg' }, base = { skin: 'module' };
  const highs = [
    // 배: 가운데 몸통, 앞(북)과 뒤(남)
    { id: 'ib-hull', x: SX, y: CY, w: 780, h: 2400, height: DECK, ...hull },
    { id: 'ib-bow1', x: SX, y: CY - 1370, w: 600, h: 342, height: DECK, ...hull }, { id: 'ib-bow2', x: SX, y: CY - 1660, w: 380, h: 242, height: DECK, ...hull }, { id: 'ib-bow3', x: SX, y: CY - 1850, w: 170, h: 142, height: DECK, ...hull },
    { id: 'ib-stern', x: SX, y: CY + 1390, w: 660, h: 382, height: DECK, ...hull },
    // 갑판 위 선실과 조타실, 굴뚝
    { id: 'ib-cabin', x: SX, y: CY - 100, w: 520, h: 640, height: DECK + 320, skin: 'cabin' }, { id: 'ib-wheel', x: SX, y: CY - 240, w: 620, h: 260, height: DECK + 520, skin: 'cabin', wheel: true },
    { id: 'ib-funnel', x: SX, y: CY + 330, w: 190, h: 200, height: DECK + 460, skin: 'funnel' },
    { id: 'ib-box1', x: SX - 180, y: CY - 850, w: 260, h: 110, height: DECK + 92, skin: 'cargo', color: '#C9482F' }, { id: 'ib-box2', x: SX + 180, y: CY - 1000, w: 260, h: 110, height: DECK + 92, skin: 'cargo', color: '#2F6FB4' },
    // 배를 끼운 빙산(양쪽)
    ...mid([
      { id: 'ib-ice1', x: SX - 830, y: CY - 900, w: 860, h: 1100, height: 560, ...berg }, { id: 'ib-ice2', x: SX - 1050, y: CY - 1050, w: 420, h: 520, height: 960, ...berg, peak: true },
      { id: 'ib-ice3', x: SX + 790, y: CY - 1450, w: 780, h: 900, height: 520, ...berg }, { id: 'ib-ice4', x: SX + 830, y: CY - 1600, w: 420, h: 420, height: 880, ...berg, peak: true },
      { id: 'ib-ice5', x: SX - 800, y: CY - 175, w: 780, h: 352, height: 300, ...berg },
      // 얼음에서 배로 오르는 비탈
      { id: 'ib-gang', x: SX + 389 + 400, y: CY - 330, w: 802, h: 180, height: DECK, ramp: { axis: 'x', dir: -1 }, skin: 'steel' },
      // 배와 기지를 잇는 긴 다리와 다리 받침 탑
      { id: 'ib-bridge', x: CX + 55, y: CY - 780, w: 5000 - 390 - 280 + 20, h: 190, height: DECK, bridge: true, skin: 'steel' },
      { id: 'ib-tower', x: CX, y: CY - 780, w: 260, h: 260, height: DECK, skin: 'steel' },
      // 북극기지: 기둥 위 붉은 건물(지붕에 선다)과 돔
      { id: 'ib-base1', x: BX, y: CY - 780, w: 560, h: 640, height: DECK, ...base }, { id: 'ib-base2', x: BX + 760, y: CY - 700, w: 620, h: 480, height: 330, ...base, color: '#2F6FB4' },
      { id: 'ib-dome', x: BX + 760, y: CY - 1500, w: 620, h: 620, height: 360, skin: 'dome' }, { id: 'ib-base3', x: BX + 60, y: CY - 1650, w: 420, h: 520, height: 260, ...base, color: '#E0A22A' },
      { id: 'ib-tube', x: BX + 60, y: CY - 1250, w: 150, h: 310, height: 200, skin: 'steel' },
      { id: 'ib-brp', x: BX - 279 - 400, y: CY - 330, w: 802, h: 180, height: DECK, ramp: { axis: 'x', dir: 1 }, skin: 'steel' },
      // 떠밀려 온 얼음덩이
      { id: 'ib-f1', x: CX - 500, y: CY - 1500, w: 520, h: 420, height: 260, ...berg }, { id: 'ib-f2', x: CX + 900, y: CY - 1900, w: 640, h: 480, height: 420, ...berg }, { id: 'ib-f3', x: CX - 300, y: CY - 2500, w: 900, h: 420, height: 620, ...berg, peak: true },
    ]),
    { id: 'ib-core', x: BX, y: CY, w: 560, h: 922, height: DECK, ...base }, { id: 'ib-mast', x: BX + 120, y: CY, w: 150, h: 150, height: DECK + 420, skin: 'mast' },
    { id: 'ib-lab', x: BX + 760, y: CY, w: 560, h: 520, height: 300, ...base, color: '#EDEFF2' },
  ];
  const covers = mid([
    { id: 'ib-c1', x: SX, y: CY - 1300, w: 200, h: 44, kind: 'crate' }, { id: 'ib-c2', x: SX + 200, y: CY - 620, w: 44, h: 200, kind: 'crate' }, { id: 'ib-c3', x: BX, y: CY - 900, w: 200, h: 44, kind: 'crate' },
    { id: 'ib-c4', x: CX - 950, y: CY - 200, w: 44, h: 200, kind: 'snow' }, { id: 'ib-c5', x: CX + 950, y: CY - 200, w: 44, h: 200, kind: 'snow' }, { id: 'ib-c6', x: CX, y: CY - 1200, w: 240, h: 60, kind: 'snow' },
    { id: 'ib-c7', x: CX + 1500, y: CY - 1300, w: 240, h: 60, kind: 'snow' }, { id: 'ib-c8', x: CX - 1100, y: CY - 1100, w: 60, h: 240, kind: 'snow' }, { id: 'ib-c9', x: CX - 300, y: CY - 900, w: 200, h: 44, kind: 'crate' },
  ]);
  const pads = mid([pad('ib-p1', CX, CY - 1010, DECK), pad('ib-p2', SX + 1360, CY - 1500, 880), pad('ib-p3', BX - 420, CY - 1500, 360)]);
  return { highs, pads, covers };
}

/** 대형쇼핑몰: 도시의 중앙 쇼핑몰과 똑같은 건물과 앞 주차장(mall.js) */
export const MALL_CEILING = 2600;
const plans = new Map();
/** 설계도(plan.js)로 지은 맵: 벽과 3D 모습이 함께 나온다. 한 번만 만든다 */
export function stagePlan(id) {
  if (plans.has(id)) return plans.get(id);
  const p = new Plan();
  Object.assign(p, { zone: id, parked: [], landmarks: {}, trees: [], clerks: [] });
  ({ mall: buildMall, resort: buildResort, dam: buildDam })[id](p, CX, CY);
  parkedWalls(p);
  plans.set(id, p);
  return p;
}
const mallPlan = () => stagePlan('mall');
function mall() {
  const covers = pair([[-300, -1160], [420, -930], [-980, -1180], [1180, -900], [-2160, -420], [-2180, 360]]
    .map(([x, y], i) => ({ id: `ml-k${i}`, x: CX + x, y: CY + y, w: i % 2 ? 60 : 220, h: i % 2 ? 220 : 60, kind: ['kiosk', 'planter', 'bench'][i % 3] })));
  return { highs: mallPlan().highs, pads: pair([pad('ml-p1', CX - 480, CY - 540, MALL.F * 2)]), covers };
}
/** 리조트: 마주 보는 호텔 두 채와 옥상 수영장, 석호 수영장·워터 슬라이드·카바나 */
function resort() {
  const covers = mid([[-420, -640], [420, -640], [-1750, -1560], [1750, -1560], [-3120, -2250], [3120, -2250], [-700, -2420], [700, -2420], [-3250, 0], [3250, 0]]
    .map(([x, y], i) => ({ id: `rs-k${i}`, x: CX + x, y: CY + y, w: i % 2 ? 60 : 220, h: i % 2 ? 220 : 60, kind: ['planter', 'bench', 'kiosk'][i % 3] })));
  return { highs: stagePlan('resort').highs, pads: mid([pad('rs-p1', CX - 1160, CY - 1880, 800), pad('rs-p2', CX + 1160, CY - 1880, 800), pad('rs-p3', CX - 3100, CY - 1150, 520), pad('rs-p4', CX + 3100, CY - 1150, 520)]), covers };
}
/** 댐: 높이 1300의 벽 위 도로와 점검 통로, 물이 쏟아지는 수문, 발전소 두 채 */
function dam() {
  const covers = mid([[-900, -900], [250, -820], [700, -1050], [-600, -1700], [1900, -900], [-1900, -1350], [3000, -350], [1150, -1790], [2300, -1900]]
    .map(([x, y], i) => ({ id: `dm-k${i}`, x: CX + x, y: CY + y, w: i % 2 ? 60 : 220, h: i % 2 ? 220 : 60, kind: ['crate', 'sandbag'][i % 2] })));
  return { highs: stagePlan('dam').highs, pads: mid([pad('dm-p1', CX - 1750, CY - 850, 1300), pad('dm-p2', CX - 250, CY - 1450, 650), pad('dm-p3', CX + 3300, CY - 380, 650)]), covers };
}
/** 설계도의 계단(에스컬레이터)을 층을 오가는 길로 적는다(nav.js) */
export const linksOf = (highs, F) => highs.filter((g) => g.ramp && g.hidden && Math.abs(g.height - (g.base ?? 0) - F) < 20).map((g) => {
  const { axis, dir } = g.ramp, half = (axis === 'x' ? g.w : g.h) / 2 + 50, end = (s) => (axis === 'x' ? [g.x + s * dir * half, g.y] : [g.x, g.y + s * dir * half]);
  return { level: Math.round((g.base ?? 0) / F), low: end(-1), high: end(1), x: g.x, y: g.y, w: g.w, h: g.h };
});

/** 싱가포르 마리나 베이 샌즈: 동쪽에 세 탑과 하늘 공원, 서쪽에 슈퍼트리 숲과 공중 산책로, 북·남에 연꽃 박물관과 머라이언 광장 */
export const SKYPARK = 1560;
function sands() {
  const HX = CX + 2700, GX = CX - 2500;
  const hotel = { skin: 'hotel' };
  const tree = (id, dx, dy, height, r) => [
    { id: `${id}-t`, x: GX + dx, y: CY + dy, w: 130, h: 130, height, skin: 'trunk' }, { id: `${id}-c`, x: GX + dx, y: CY + dy, w: r, h: r, height, bridge: true, skin: 'canopy' },
  ];
  const highs = [
    { id: 'mb-t2', x: HX, y: CY, w: 440, h: 620, height: SKYPARK, ...hotel },
    { id: 'mb-deck', x: HX, y: CY, w: 620, h: 4100, height: SKYPARK, bridge: true, skin: 'skypark' },
    ...mid([
      { id: 'mb-t1', x: HX, y: CY - 1350, w: 440, h: 620, height: SKYPARK, ...hotel },
      // 호텔 앞 낮은 유리 건물(상점가)과 오르는 비탈
      { id: 'mb-shop', x: HX - 620, y: CY - 900, w: 560, h: 1000, height: 300, skin: 'glass' }, { id: 'mb-shr', x: HX - 1179, y: CY - 1200, w: 560, h: 200, height: 300, ramp: { axis: 'x', dir: 1 }, skin: 'steel' },
      { id: 'mb-walk', x: HX - 620, y: CY - 200, w: 200, h: 402, height: 300, bridge: true, skin: 'glass' },
      // 연꽃 박물관(북)·머라이언 광장(남)은 모양만 다르고 크기가 같다
      { id: 'mb-land', x: CX, y: CY - 2200, w: 900, h: 620, height: 260, skin: 'plinth' }, { id: 'mb-landr', x: CX - 700, y: CY - 2200, w: 502, h: 220, height: 260, ramp: { axis: 'x', dir: 1 }, skin: 'plinth' },
      // 나선 다리
      { id: 'mb-helix', x: CX + 1140, y: CY - 2200, w: 1382, h: 190, height: 260, bridge: true, skin: 'helix' }, { id: 'mb-helt', x: CX + 1950, y: CY - 2200, w: 260, h: 300, height: 260, skin: 'plinth' },
      // 정원의 돔 온실
      { id: 'mb-dome', x: GX - 200, y: CY - 2150, w: 1000, h: 760, height: 330, skin: 'greenhouse' },
      ...tree('mb-s1', 0, -900, 820, 460), ...tree('mb-s2', 620, -500, 560, 380), ...tree('mb-s3', -700, -420, 640, 400), ...tree('mb-s4', 950, -1500, 480, 340),
      { id: 'mb-sky', x: GX, y: CY - 525, w: 150, h: 1052, height: 420, bridge: true, skin: 'steel' }, { id: 'mb-skyr', x: GX + 475, y: CY - 1000, w: 802, h: 160, height: 420, ramp: { axis: 'x', dir: -1 }, skin: 'steel' },
    ]),
    ...tree('mb-s0', -150, 0, 1000, 520),
  ];
  const covers = mid([[-1100, -500], [-1300, 200], [1100, -300], [1300, -900], [-500, -1200], [500, -1500], [-1200, -1650], [1500, -1700], [1650, -300], [-600, -1700]]
    .map(([x, y], i) => ({ id: `mb-c${i}`, x: CX + x, y: CY + y, w: i % 2 ? 60 : 220, h: i % 2 ? 220 : 60, kind: i % 3 === 1 ? 'bench' : 'planter' })));
  covers.push(...mid([{ id: 'mb-roof', x: HX, y: CY - 1450, w: 220, h: 60, kind: 'planter' }]));
  const pads = [pad('mb-p0', HX - 420, CY, SKYPARK), ...mid([pad('mb-p1', HX - 480, CY - 1700, SKYPARK), pad('mb-p2', GX + 250, CY - 740, 820)]), pad('mb-p3', GX + 260, CY, 1000)];
  return { highs, pads, covers };
}

/** 미로: 뛰어넘을 수 없는 높은 나무 울타리. 가운데에 넓은 마당, 군데군데 전망대와 쉼터 */
export const MAZE = { cell: 620, cols: 13, rows: 11, wall: 130, height: 620 };
function maze() {
  const { cell, cols, rows, wall, height } = MAZE;
  const x0 = CX - (cols * cell) / 2, y0 = CY - (rows * cell) / 2;
  let a = 20261222;
  const rng = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
  // right[r][c]: (c, r)과 오른쪽 칸 사이 벽, down[r][c]: 아래 칸 사이 벽
  const right = Array.from({ length: rows }, () => Array(cols).fill(true)), down = Array.from({ length: rows }, () => Array(cols).fill(true));
  const open = (c, r, dc, dr) => {
    const cut = (c1, r1, c2, r2) => { if (r1 === r2) right[r1][Math.min(c1, c2)] = false; else down[Math.min(r1, r2)][c1] = false; };
    cut(c, r, c + dc, r + dr);
    cut(cols - 1 - c, rows - 1 - r, cols - 1 - c - dc, rows - 1 - r - dr); // 점대칭
  };
  // 위쪽 절반(가운데 줄은 왼쪽만)에 길을 내면 아래쪽 절반은 점대칭으로 따라온다. 두 절반은 가운데 칸에서 만난다
  const half = (c, r) => r < 5 || (r === 5 && c <= 6);
  const seen = new Set(['6,5']), stack = [[6, 5]];
  while (stack.length) {
    const [c, r] = stack.at(-1);
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dc, dr]) => c + dc >= 0 && c + dc < cols && r + dr >= 0 && half(c + dc, r + dr) && !seen.has(`${c + dc},${r + dr}`));
    if (!next.length) { stack.pop(); continue; }
    const [dc, dr] = next[Math.floor(rng() * next.length)];
    open(c, r, dc, dr);
    seen.add(`${c + dc},${r + dr}`);
    stack.push([c + dc, r + dr]);
  }
  // 막다른 길이 너무 많지 않게 벽을 조금 더 튼다
  for (let i = 0; i < 9; i++) { const c = Math.floor(rng() * (cols - 1)), r = Math.floor(rng() * (rows - 1)); open(c, r, ...(rng() < 0.5 ? [1, 0] : [0, 1])); }
  // 가운데 마당(3×3칸)
  for (let r = 4; r <= 6; r++) for (let c = 5; c <= 7; c++) { if (c < 7) right[r][c] = false; if (r < 6) down[r][c] = false; }
  // 이어진 벽은 하나로 합친다
  const highs = [];
  let n = 0;
  const hedge = (x, y, w, h) => highs.push({ id: `mz-${n++}`, x, y, w, h, height, skin: 'hedge' });
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) {
    if (!down[r][c]) continue;
    const from = c;
    while (c + 1 < cols && down[r][c + 1]) c++;
    hedge(x0 + ((from + c + 1) / 2) * cell, y0 + (r + 1) * cell, (c - from + 1) * cell + wall, wall);
  }
  for (let c = 0; c < cols - 1; c++) for (let r = 0; r < rows; r++) {
    if (!right[r][c]) continue;
    const from = r;
    while (r + 1 < rows && right[r + 1][c]) r++;
    hedge(x0 + (c + 1) * cell, y0 + ((from + r + 1) / 2) * cell, wall, (r - from + 1) * cell + wall);
  }
  const at = (c, r) => [x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell];
  // 전망대 넷: 점프 패드로 올라 울타리 위 길을 내려다본다
  const pads = [];
  [[2, 2], [10, 2]].forEach(([c, r], i) => {
    const [x, y] = at(c, r);
    highs.push(...pair([{ id: `mz-look${i}`, x: x - 130, y: y - 130, w: 220, h: 220, height: 760, skin: 'wood', siege: true }]));
    pads.push(...pair([pad(`mz-pad${i}`, x + 130, y + 130, 760)]));
  });
  const covers = pair([[0, 0], [4, 1], [8, 0], [12, 3], [1, 5], [3, 4], [9, 2], [6, 2]].map(([c, r], i) => {
    const [x, y] = at(c, r);
    return { id: `mz-c${i}`, x, y, w: 170, h: 60, kind: i % 2 ? 'bench' : 'planter' };
  }));
  return { highs, pads, covers };
}

/**
 * 맵 크기와 만드는 함수(이름·설명은 config.js의 MAPS). hills: 덧놓을 언덕 쌍 수, scatter: 덧놓을 엄폐물 쌍 수와 모양(빈 자리에 고정 시드로), nav: 높은 벽이 많아 AI가 길을 찾아 돌아간다.
 */
export const ARENAS = {
  rampart: { bounds: around(4600, 3700), build: rampart, hills: 6, scatter: [6, 'crate'], hillColor: '#6B7F45', seed: 101, nav: true },
  icegrave: { bounds: around(4400, 3500), build: icegrave, hills: 5, scatter: [4, 'coffin'], hillColor: '#C9D8E8', seed: 113, nav: true },
  battlefield: { bounds: around(4600, 3600), build: battlefield, hills: 8, scatter: [7, 'sandbag'], hillColor: '#5A4A38', seed: 127, nav: true },
  icebreaker: { bounds: around(4500, 3300), build: icebreaker, hills: 4, scatter: [5, 'snow'], hillColor: '#DCE8F2', seed: 131, nav: true },
  mall: {
    bounds: { minX: CX - MALL.w / 2 - 220, maxX: CX + MALL.w / 2 + 220, minY: CY - MALL.h / 2 - MALL.back, maxY: CY + MALL.h / 2 + MALL.front }, build: mall, hills: 0, scatter: [0, 'planter'], seed: 139, ceiling: MALL_CEILING, solid: true,
    nav: { F: MALL.F, levels: MALL.floors, get links() { return linksOf(mallPlan().highs, MALL.F); } },
  },
  resort: { bounds: around(RESORT.hw, RESORT.hh - 420), build: resort, hills: 0, scatter: [0, 'planter'], seed: 157, solid: true, nav: { F: RESORT.F, levels: RESORT.levels, get links() { return linksOf(stagePlan('resort').highs, RESORT.F); } } },
  dam: { bounds: around(DAM.hw, DAM.hh), build: dam, hills: 0, scatter: [0, 'crate'], seed: 163, solid: true, nav: { F: DAM.F, levels: DAM.levels, get links() { return linksOf(stagePlan('dam').highs, DAM.F); } } },
  sands: { bounds: around(3900, 3200), build: sands, hills: 0, scatter: [6, 'planter'], seed: 149, nav: true },
  maze: { bounds: around((MAZE.cols * MAZE.cell) / 2 - 65, (MAZE.rows * MAZE.cell) / 2 - 65), build: maze, hills: 0, scatter: [0, 'planter'], seed: 151, nav: true },
};
export const ARENA_IDS = Object.keys(ARENAS);

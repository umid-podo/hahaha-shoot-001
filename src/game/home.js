import { goods } from './cityblocks.js';

/**
 * 우리 집: 상자 세 개를 어긋나게 쌓은 거대한 3층 모던 하우스(구역 두 칸).
 * 1층 거실·주방·영화관·차고, 2층 침실 넷과 오락실, 3층 하늘 라운지와 옥상 정원, 마당의 인피니티 풀·헬리콥터 착륙장·농구장.
 */
const PI = Math.PI, WHITE = { color: '#F5F5F2' }, BLACK = '#22252B', WOOD = { paint: 'planks', tint: '#B98556' }, FLOOR = { paint: 'planks', tint: '#D8BC94' }, STONE = { paint: 'marble', tint: '#E9E7E2' };
const F1 = 420, F2 = 820, F3 = 1190;

export function buildHome(p, l) {
  const x = l.x - 300, y = l.y - 200, glass = { glass: true }, d = { detail: true };
  const at = (u, v) => [x + u, y + v];
  const box = (u0, v0, u1, v1, b, t, look) => p.box(x + (u0 + u1) / 2, y + (v0 + v1) / 2, u1 - u0, v1 - v0, b, t, look);
  const prop = (kind, u, v, z, turn = 0, o = d, body = null) => p.prop(kind, x + u, y + v, z, turn, o, body);
  const seat = (u, v, z, turn, label = '앉기', r = 110) => p.spot('seat', x + u, y + v, z, label, { r, turn });
  const floor = (u0, v0, u1, v1, z, look) => p.boxes.push({ x: x + (u0 + u1) / 2, y: y + (v0 + v1) / 2, w: u1 - u0, h: v1 - v0, base: 0, top: z, floor: true, ...look });
  const lamp = (u, v, z) => { p.boxes.push({ x: x + u, y: y + v, w: 120, h: 12, base: z - 8, top: z - 2, color: '#FFF3DC', glow: '#FFD89A', detail: true }); };
  p.boxes.push({ x: l.x, y: l.y, w: l.w - 40, h: l.h - 40, base: 0, top: 2, floor: true, paint: 'grass' });

  // ── 1층: x -2000~1200, y -1000~400 ──
  floor(-1150, -1000, 1200, 400, 4, FLOOR); floor(-2000, -1000, -1150, 400, 4, { color: '#8E9298', rough: 0.35 });
  p.walls(x - 400, y - 300, 3200, 1400, 0, F1, WHITE, { doors: [{ side: 's', at: -1180, width: 640, tall: 320 }, { side: 's', at: -250, width: 280, tall: 300 }, { side: 's', at: 900, width: 560, tall: 320 }, { side: 'e', at: 420, width: 420, tall: 320 }], glass: ['s', 'e'] });
  // 남쪽은 바닥부터 천장까지 유리: 앞에 검은 창틀을 덧댄다
  for (const u of [-1100, -780, -440, -120, 210, 800, 1180]) box(u - 7, 408, u + 7, 424, 0, F1, { color: BLACK, solid: false });
  // 차고와 집 사이 벽(가운데에 문)
  box(-1150, -1000, -1134, -120, 0, F1, WHITE); box(-1150, 80, -1134, 400, 0, F1, WHITE); box(-1150, -120, -1134, 80, 270, F1, WHITE);
  // 차고: 진열된 차 두 대와 공구 벽
  p.parked.push({ kind: 'sport', color: '#F2B81E', x: x - 1790, y: y - 560, turn: PI / 2 }, { kind: 'suv', color: '#22252B', x: x - 1360, y: y - 560, turn: PI / 2 });
  prop('bookcase', -1575, -960, 0, PI / 2, { detail: true, seed: 8 }, [330, 60, 214]); for (const u of [-1790, -1360]) lamp(u, -400, F1 - 30);
  // 현관 홀: 샹들리에·그랜드 피아노·수족관 벽
  prop('chandelier', -650, 80, F1 - 34, 0, d); prop('piano', -920, 220, 0, 0, d, [180, 150, 100]); prop('plant', -520, 330, 0, 0, { detail: true, big: true }, [70, 70, 140]); prop('plant', -790, 340, 0, 0, d, [50, 50, 120]);
  prop('aquarium', -330, 60, 0, 0, { detail: true, long: 420 }, [90, 420, 220]);
  // 떠 있는 나무 계단(북쪽 벽)
  p.stairs(x - 650, y - 890, 800, 190, 0, F1, 'x', 1, { ...WOOD, rail: '#C9CED6' });
  // 주방: 벽 붙박이와 대리석 아일랜드
  prop('fridge', -90, -950, 0, PI / 2, d, [80, 110, 210]); prop('oven', 40, -950, 0, PI / 2, d, [80, 130, 170]); prop('stove', 175, -950, 0, PI / 2, d, [80, 120, 110]); prop('sink', 325, -950, 0, PI / 2, d, [80, 150, 110]);
  box(-60, -720, 360, -620, 0, 96, { color: '#2A2D33' }); box(-80, -738, 380, -602, 96, 106, { ...STONE }); for (const u of [0, 100, 200, 300]) { prop('stool', u, -560, 0, 0, d); seat(u, -560, 0, -PI / 2, '앉기', 80); }
  for (const [k, u] of [['water', -30], ['bread', 60], ['apple', 150], ['juice', 240], ['cake', 330]]) goods(p, k, x + u, y - 670, 108);
  goods(p, 'milk', x - 90, y - 900, 90); for (const u of [40, 150, 260]) prop('pendant', u, -670, F1 - 30, 0, d);
  // 식탁(여덟 자리)
  for (const v of [-300, -80]) { prop('table', 150, v, 0, 0, { detail: true, big: true }, [150, 220, 74]); for (const s of [-1, 1]) for (const o of [-55, 55]) { prop('chair', 150 + s * 120, v + o, 0, s > 0 ? PI : 0, { detail: true, color: '#3A3E46' }); seat(150 + s * 120, v + o, 0, s > 0 ? PI : 0, '앉기', 80); } }
  goods(p, 'pizza', x + 150, y - 300, 78); goods(p, 'sushi', x + 150, y - 80, 78); prop('chandelier', 150, -190, F1 - 34, 0, d);
  // 거실: 큰 화면, 넓은 소파, 벽난로
  prop('rug', 830, 30, 4, 0, d); box(1120, -160, 1150, 240, 0, 330, { color: '#3A332E' }); prop('tv', 1105, 40, 90, PI, { detail: true, big: true, home: true }); p.tv = { x: x + 1105, y: y + 40, z: 90 }; p.solid(x + 1090, y + 40, 60, 280, 0, 80);
  prop('sofa', 640, 40, 0, 0, { detail: true, color: '#8A8F98', wide: 380 }, [100, 380, 50]); seat(640, 40, 0, 0, '소파에 앉기', 170); prop('sofa', 830, -230, 0, PI / 2, { detail: true, color: '#8A8F98', wide: 240 }, [100, 240, 50]); seat(830, -230, 0, PI / 2, '소파에 앉기', 120);
  prop('table', 850, 40, 0, 0, { detail: true, low: true }, [90, 150, 40]); p.spot('tv', x + 1000, y + 40, 0, 'TV 켜고 끄기', { r: 150 }); prop('lampstand', 640, 320, 0, 0, d);
  // 영화관 방(북동쪽): 어두운 벽과 큰 막, 두 줄 의자
  box(500, -1000, 514, -640, 0, F1, { color: '#2A2230' }); box(500, -480, 514, -400, 0, F1, { color: '#2A2230' }); box(500, -640, 514, -480, 270, F1, { color: '#2A2230' }); box(500, -414, 1200, -400, 0, F1, { color: '#2A2230' });
  floor(514, -990, 1190, -414, 5, { color: '#4A2A36' }); prop('screen', 1170, -700, 230, PI, d); prop('fireplace', 830, -382, 0, PI / 2, d, [260, 50, 200]);
  for (const u of [700, 850]) for (const v of [-860, -700, -540]) { prop('chair', u, v, 0, 0, { detail: true, big: true, color: '#8E2A3A' }); seat(u, v, 0, 0, '영화 보기', 80); }
  p.sign(x + 494, y - 560, 330, 200, 60, PI, { text: '홈 시네마', back: '#2A2230' });
  for (const [u, v] of [[-900, -300], [-600, -400], [600, -250], [950, 250], [350, 200]]) lamp(u, v, F1 - 30);

  // ── 2층: 검은 틀의 상자가 동쪽으로 떠 있다. x -1300~1600, y -1000~250 ──
  p.slab(x - 2000, y - 1000, x + 1600, y + 400, F1, FLOOR, [[x - 1050, y - 985, x - 246, y - 795]]);
  p.boxes.push({ x: x - 200, y: y + 407, w: 3620, h: 14, base: F1 - 42, top: F1 + 6, color: BLACK }, { x: x + 1607, y: y - 300, w: 14, h: 1420, base: F1 - 42, top: F1 + 6, color: BLACK });
  for (const v of [-930, 330]) box(1510, v - 25, 1560, v + 25, 0, F1 - 30, { color: BLACK });
  p.walls(x + 150, y - 375, 2900, 1250, F1, F2, { ...WOOD }, { doors: [{ side: 's', at: -1100, width: 260, tall: 270 }, { side: 's', at: -400, width: 260, tall: 270 }, { side: 's', at: 300, width: 260, tall: 270 }, { side: 's', at: 1050, width: 320, tall: 270 }, { side: 'w', at: 300, width: 300, tall: 270 }], glass: ['s', 'e'] });
  for (let i = 0; i < 16; i++) p.boxes.push({ x: x - 1318, y: y - 960 + i * 34, w: 14, h: 12, base: F1, top: F2, color: '#7A4E2C' }); // 나무 살
  box(-1050, -790, -246, -782, F1, F1 + 90, glass); box(-1058, -985, -1050, -790, F1, F1 + 90, glass);
  // 방 사이 벽과 복도 벽(방마다 문이 뚫려 있다)
  for (const u of [-600, 100, 800]) box(u - 7, -520, u + 7, 240, F1, F2 - 30, WHITE);
  for (const [a, b] of [[-1290, -1060], [-840, -360], [-140, 340], [560, 1060], [1280, 1590]]) box(a, -527, b, -513, F1, F2 - 30, WHITE); for (const u of [-950, -250, 450, 1170]) box(u - 110, -527, u + 110, -513, F1 + 260, F2 - 30, WHITE);
  // 침실 넷
  for (const [i, u] of [-950, -250, 450, 1200].entries()) {
    const c = ['#C8453A', '#2F6FB4', '#E0B02E', '#3E8A5A'][i];
    prop('bed', u + (i === 3 ? 120 : -120), -390, F1, PI / 2, { detail: true, color: c }, [230, 130, 50]); p.spot('bed', x + u + (i === 3 ? 120 : -120), y - 390, F1, '침대에서 자기(아침까지)', { r: 160, turn: PI / 2 });
    prop('lampstand', u + (i === 3 ? 230 : -230), -470, F1, 0, d); prop('rug', u, 0, F1 + 2, 0, d); prop('desk', u + 230, -60, F1, PI, { detail: true, office: true }, [66, 100, 74]); prop('plant', u + (i === 3 ? 300 : 260), 180, F1, 0, d, [50, 50, 120]); lamp(u, -150, F2 - 30);
    p.boxes.push({ x: x + u + (i === 3 ? 120 : -120), y: y - 511, w: 170, h: 4, base: F1 + 170, top: F1 + 270, color: c, detail: true });
  }
  prop('bathtub', 960, 60, F1, 0, d, [100, 200, 60]); seat(960, 60, F1, 0, '목욕하기', 110); prop('mirror', 830, -250, F1, 0, d, [20, 100, 190]);
  // 오락실(복도 동쪽)과 서재
  for (const [i, u] of [1050, 1150, 1250, 1350].entries()) prop('arcade', u, -930, F1, PI / 2, { detail: true, seed: i + 2 }, [80, 90, 180]); prop('billiard', 1240, -690, F1, 0, d, [260, 150, 84]);
  prop('bookcase', -1180, -960, F1, PI / 2, { detail: true, seed: 3 }, [240, 60, 214]);
  // 2층 바깥: 남쪽 발코니와 서쪽 테라스(자쿠지)
  for (const [a, b] of [[-1990, 1590]]) box(a, 390, b, 398, F1, F1 + 90, glass); box(-1998, -990, -1990, 398, F1, F1 + 90, glass); box(-1990, -998, -1310, -990, F1, F1 + 90, glass); box(1590, 250, 1598, 398, F1, F1 + 90, glass);
  floor(-1990, -990, -1310, 390, F1 + 3, { paint: 'planks', tint: '#C99A66' }); prop('jacuzzi', -1680, -650, F1, 0, {}, [300, 300, 60]); seat(-1680, -650, F1 + 30, 0, '자쿠지에 들어가기', 190); for (const v of [-150, 60]) { prop('sunbed', -1780, v, F1, 0, {}, [150, 66, 40]); seat(-1780, v, F1, 0, '눕기'); } prop('parasol', -1560, 0, F1, 0, {}); prop('planterbox', -1660, 330, F1, 0, { long: 520 }, [520, 80, 78]);
  // 2층에서 3층으로
  p.stairs(x + 400, y - 890, 800, 190, F1, F2, 'x', 1, { ...WOOD, rail: '#C9CED6' });

  // ── 3층: 하늘 라운지와 옥상 정원 ──
  p.slab(x - 1320, y - 1020, x + 1620, y + 270, F2, STONE, [[x, y - 985, x + 804, y - 795]]);
  p.boxes.push({ x: x + 150, y: y + 277, w: 2960, h: 14, base: F2 - 42, top: F2 + 6, color: BLACK }, { x: x + 1627, y: y - 375, w: 14, h: 1300, base: F2 - 42, top: F2 + 6, color: BLACK });
  box(0, -790, 804, -782, F2, F2 + 90, glass); box(-8, -985, 0, -790, F2, F2 + 90, glass);
  for (const [a, b, c, e] of [[-1310, 252, 1610, 260], [-1312, -1010, -1304, 260], [1602, -1010, 1610, 260], [-1310, -1012, -320, -1004], [1120, -1012, 1610, -1004]]) box(a, b, c, e, F2, F2 + 90, glass);
  p.walls(x + 400, y - 550, 1400, 900, F2, F3, WHITE, { doors: [{ side: 's', at: 0, width: 600, tall: 290 }, { side: 'w', at: 200, width: 300, tall: 290 }], glass: ['s', 'e', 'w'] });
  p.slab(x - 400, y - 1100, x + 1220, y + 20, F3 + 30, { color: '#F5F5F2' }); p.boxes.push({ x: x + 410, y: y + 24, w: 1640, h: 10, base: F3 - 6, top: F3 + 36, color: BLACK });
  for (let i = 0; i < 8; i++) p.boxes.push({ x: x - 170 + (i % 4) * 380, y: y - 850 + Math.floor(i / 4) * 330, w: 330, h: 270, base: F3 + 40, top: F3 + 48, color: '#1E3A66', rough: 0.15 }); // 태양광 판
  prop('counter', 900, -900, F2, PI / 2, { detail: true, wide: 340 }, [340, 80, 108]); for (const [i, k] of ['cola', 'juice', 'bubbletea'].entries()) goods(p, k, x + 800 + i * 100, y - 900, F2 + 112); for (const u of [800, 900, 1000]) prop('stool', u, -800, F2, 0, d);
  prop('treadmill', -180, -900, F2, PI / 2, d, [70, 170, 40]); prop('weights', -180, -560, F2, 0, d, [150, 180, 60]); prop('mirror', -290, -760, F2, 0, d); prop('sofa', 600, -330, F2, PI / 2, { detail: true, color: '#C9A878', wide: 320 }, [100, 320, 50]); seat(600, -330, F2, PI / 2, '야경 보기', 130); for (const u of [-50, 500, 950]) lamp(u, -500, F3 - 4);
  floor(-1290, -1000, -330, 240, F2 + 3, { paint: 'grass' }); prop('firepit', -820, -300, F2, 0, {}, [130, 130, 50]); for (const [a, b, t] of [[-1020, -300, 0], [-620, -300, PI], [-820, -500, PI / 2]]) { prop('sofa', a, b, F2, t, { color: '#E8E4DA', wide: 240 }, [90, 240, 50]); seat(a, b, F2, t, '불 쬐기', 130); }
  for (const [u, v] of [[-1180, -880], [-480, -880], [-1180, 140], [-480, 140]]) prop('flora', u, v, F2, 0, { species: 'cherry', k: 0.62 }, [30, 30, 160]); prop('telescope', 1380, 100, F2, PI / 3, {}, [60, 60, 130]); prop('parasol', 1360, -500, F2, 0, {}); prop('table', 1360, -500, F2, 0, {}, [110, 110, 74]); for (const v of [-610, -390]) { prop('chair', 1360, v, F2, v < -500 ? PI / 2 : -PI / 2, { color: '#F4F4F0' }); seat(1360, v, F2, v < -500 ? PI / 2 : -PI / 2); }

  // ── 마당 ──
  // 넘치는 듯한 긴 수영장과 물이 떨어지는 벽
  const px = x + 2420, py = y - 150;
  p.boxes.push({ x: px, y: py, w: 1500, h: 1760, base: 0, top: 6, floor: true, paint: 'paving', tint: '#EDE8DE' }, { x: px + 60, y: py, w: 1000, h: 1480, base: 6, top: 9, floor: true, color: '#35BBD2', rough: 0.06 });
  p.pool = { x: px + 60, y: py, w: 1000, h: 1480 };
  p.box(px + 60, py - 800, 1060, 60, 0, 330, { paint: 'stone', tint: '#8E8A82' }); p.boxes.push({ x: px + 60, y: py - 766, w: 700, h: 6, base: 8, top: 322, color: '#BFEAF4', rough: 0.05, glow: '#1E5A6A' });
  for (const v of [-420, -140, 140, 420]) { p.prop('sunbed', px - 590, py + v, 0, 0, {}, [170, 70, 40]); p.spot('seat', px - 590, py + v, 0, '눕기', { r: 110, turn: 0 }); if (Math.abs(v) < 200) p.prop('parasol', px - 600, py + v + 130, 0, 0); }
  p.prop('divingboard', px + 60, py + 790, 0, -PI / 2, {}); p.prop('poolbar', px + 420, py + 1080, 0, 0, {}, [300, 300, 110]);
  for (const [i, k] of ['juice', 'icecream', 'water'].entries()) goods(p, k, px + 420 - 140 + i * 40, py + 1080 + 120 - i * 20, 110);
  // 헬리콥터 착륙장
  p.boxes.push({ x: x - 2420, y: y - 620, w: 760, h: 760, base: 0, top: 6, floor: true, round: true, color: '#3A3E46' }, { x: x - 2420, y: y - 620, w: 660, h: 660, base: 0, top: 7, floor: true, round: true, color: '#F2C23A' }, { x: x - 2420, y: y - 620, w: 620, h: 620, base: 0, top: 8, floor: true, round: true, color: '#4A4F58' });
  p.prop('helicopter', x - 2420, y - 620, 8, 0.5, { color: '#1F3A5C' }, [420, 200, 230]);
  // 농구장
  p.boxes.push({ x: x - 2420, y: y + 540, w: 820, h: 1080, base: 0, top: 5, floor: true, color: '#B5563A' }, { x: x - 2420, y: y + 540, w: 240, h: 260, base: 0, top: 6, floor: true, round: true, color: '#2F5C8C' }); for (const e of [-1, 1]) p.prop('hoop', x - 2420, y + 540 + e * 500, 0, -e * PI / 2, {}, [40, 40, 300]);
  goods(p, 'ball', x - 2420, y + 540, 8);
  // 진입로·산책로·조각·정원
  floor(-1900, 400, -1260, 1440, 4, { paint: 'paving' }); floor(-760, 400, -540, 1440, 4, { paint: 'paving', tint: '#EDE8DE' }); floor(-540, 420, 1640, 760, 4, { paint: 'planks', tint: '#C99A66' });
  p.carHome = { x: x - 1580, y: y + 900, turn: PI / 2 };
  for (const u of [-200, 260]) { prop('sofa', u, 590, 0, u < 0 ? 0 : PI, { color: '#E8E4DA', wide: 260 }, [90, 260, 50]); seat(u, 590, 0, u < 0 ? 0 : PI, '앉기', 130); } prop('firepit', 30, 590, 0, 0, {}, [130, 130, 50]);
  prop('grill', 720, 640, 0, -PI / 2, {}, [80, 160, 110]); goods(p, 'burger', x + 640, y + 640, 112); goods(p, 'hotdog', x + 800, y + 640, 112); prop('table', 1080, 600, 0, 0, {}, [110, 110, 74]); prop('parasol', 1080, 600, 0, 0, {}); for (const s of [-1, 1]) { prop('chair', 1080 + s * 110, 600, 0, s > 0 ? PI : 0, { color: '#F4F4F0' }); seat(1080 + s * 110, 600, 0, s > 0 ? PI : 0); }
  prop('fountain', 420, 1090, 0, 0, { big: true }, [420, 420, 70]); prop('ringstatue', -980, 1010, 0, 0, {}, [120, 120, 260]);
  for (const [u, v] of [[-180, 1250], [980, 1220], [1500, 1000], [-1120, 1300], [1750, 1300], [-2850, -100], [2950, 1250], [-2000, 1300]]) p.trees.push({ x: x + u, y: y + v, k: 1.15 });
  for (const u of [-1200, -420, 900, 1400]) prop('planterbox', u, 480, 0, 0, { long: u === -420 ? 180 : 420 }, null);
  for (const [u, v] of [[-1960, 480], [-1220, 760], [-500, 900], [1560, 820]]) p.prop('lampstand', x + u, y + v, 0, 0);
  p.sign(x - 440, y + 418, 352, 240, 60, PI / 2, { text: '우리 집', back: BLACK, glow: true });
  p.landmarks.home = { x: x - 650, y: y + 1000, name: '우리 집' };
  // 하얀 낮은 담과 생울타리(차와 사람이 드나드는 곳은 열려 있다)
  const [L, T, R, B] = [l.x - l.w / 2 + 40, l.y - l.h / 2 + 40, l.x + l.w / 2 - 40, l.y + l.h / 2 - 40];
  const fence = (a, b, c, e) => { p.box((a + c) / 2, (b + e) / 2, Math.max(16, c - a), Math.max(16, e - b), 0, 70, { color: '#F1F0EC' }); p.box((a + c) / 2, (b + e) / 2, Math.max(40, c - a), Math.max(40, e - b), 70, 150, { paint: 'hedge' }); };
  fence(L, T, R, T); fence(L, T, L, B); fence(R, T, R, B); fence(L, B, x - 1960, B); fence(x - 1200, B, x - 800, B); fence(x - 500, B, R, B);
}

/**
 * 새 맵 두 곳의 설계도: 수영장이 있는 대형 고급 리조트와 거대한 댐. 가운데 (x, y)의 시작 자리(±800 × ±500)는 비운다.
 * 두 팀이 남북에서 시작하므로 모든 구조물을 남북으로 똑같이 놓는다.
 */
export const RESORT = { hw: 4300, hh: 3400, F: 400, levels: 3 };
export const DAM = { hw: 4000, hh: 3300, F: 650, levels: 3, wall: 3400, crest: 1300 };
const PI = Math.PI, WHITE = '#F4F1EA', SAND = '#E9DCC2';

/** 리조트: 남북으로 마주 보는 3층 호텔과 옥상 수영장, 그 사이의 커다란 석호 수영장·워터 슬라이드·카바나·수영장 바 */
export function buildResort(p, x, y) {
  const { F } = RESORT, stone = { color: SAND, rough: 0.7 }, tile = { paint: 'marble', tint: '#EFE4D2', rail: '#D9B36A' }, glass = { glass: true };
  const water = (cx, cy, w, h, tint = '#35BBD2', round = false, z = 0) => { // 물가의 하얀 돌 테두리와 물
    p.boxes.push({ x: cx, y: cy, w: w + 90, h: h + 90, base: z, top: z + 5, floor: true, round, paint: 'paving', tint: '#FBF5E9' }, { x: cx, y: cy, w, h, base: z, top: z + 9, floor: true, round, color: tint, rough: 0.06 });
  };
  p.boxes.push({ x, y, w: 8600, h: 6800, base: 0, top: 2, floor: true, paint: 'paving', tint: '#F0E3CB' });
  for (const s of [-1, 1]) p.boxes.push({ x: x + s * 3850, y, w: 900, h: 6700, base: 2, top: 3, floor: true, paint: 'grass', tint: '#BFD99A' });
  // 석호 수영장 두 곳과 가운데를 감싸는 긴 물길
  for (const s of [-1, 1]) {
    water(x + s * 2150, y, 1500, 2700); water(x + s * 2150, y - s * 900, 1900, 1500, '#35BBD2', true); water(x + s * 2150, y + s * 900, 1900, 1500, '#35BBD2', true);
    water(x, y + s * 1180, 3000, 330);
    // 물길 위의 둥근 다리(오르막 둘과 평평한 가운데)
    const by = y + s * 1180;
    p.stairs(x, by - 335, 260, 250, 0, 120, 'y', 1, { paint: 'planks', tint: '#D8A873', rail: '#F4F1EA' }); p.floorPiece(x - 130, by - 211, x + 130, by + 211, 120, { paint: 'planks', tint: '#D8A873', rail: '#F4F1EA' }); p.stairs(x, by + 335, 260, 250, 0, 120, 'y', -1, { paint: 'planks', tint: '#D8A873', rail: '#F4F1EA' });
    for (const e of [-1, 1]) p.box(x + e * 124, by, 10, 420, 120, 190, { color: WHITE });
    // 수영장 가운데의 섬 바(짚 지붕)
    p.box(x + s * 2150, y, 460, 460, 0, 40, { ...stone }); p.prop('poolbar', x + s * 2150, y, 40, 0, {}, [300, 300, 110]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, bx = x + s * 2150 + Math.cos(a) * 200, bb = y + Math.sin(a) * 200; p.prop('stool', bx, bb, 40, 0); p.spot('seat', bx, bb, 40, '앉기', { r: 90, turn: a + PI }); }
    // 워터 슬라이드 탑
    for (const e of [-1, 1]) {
      const tx = x + s * 3500, ty = y + e * 720;
      p.box(tx, ty, 300, 300, 500, 520, { paint: 'planks', tint: '#D8A873', rail: '#F4F1EA' }); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(tx + a * 135, ty + b * 135, 26, 26, 0, 500, { color: WHITE });
      p.stairs(tx, ty + e * 520, 200, 742, 0, 520, 'y', -e, { paint: 'planks', tint: '#D8A873', rail: '#F4F1EA' });
      p.stairs(tx - s * 550, ty, 802, 170, 0, 520, 'x', s, { color: e > 0 ? '#F2A03A' : '#3AA6E8', slide: true });
      p.prop('slideroof', tx, ty, 520, 0, { color: e > 0 ? '#E8503A' : '#F2C23A' });
      p.box(tx + s * 146, ty, 10, 300, 520, 610, glass);
    }
    // 카바나 여섯 채: 하얀 기둥과 천 지붕, 안에 긴 의자
    for (let i = 0; i < 6; i++) {
      const cx = x - 1250 + i * 500, cy = y + s * 1640;
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(cx + a * 140, cy + b * 110, 14, 14, 0, 262, { color: '#FFFFFF' });
      p.floorPiece(cx - 160, cy - 130, cx + 160, cy + 130, 285, { color: i % 2 ? '#F6F1E4' : '#8FD0D8' }); p.prop('drape', cx, cy, 0, 0, { color: i % 2 ? '#F6F1E4' : '#8FD0D8' });
      for (const a of [-1, 1]) { p.prop('sunbed', cx + a * 65, cy, 0, s > 0 ? -PI / 2 : PI / 2, {}, [150, 66, 40]); }
      p.spot('seat', cx, cy, 0, '눕기', { r: 120, turn: s > 0 ? -PI / 2 : PI / 2 });
    }
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const cx = x + e * 1230, cy = y + s * (330 + i * 220); p.prop('sunbed', cx, cy, 0, e > 0 ? 0 : PI, {}, [170, 70, 40]); if (i === 1) p.prop('parasol', cx - e * 90, cy + 90, 0, 0); }
    // ── 호텔 ──
    const near = y + s * 2080, far = y + s * 3000, mid = (near + far) / 2, W = 5400, wall = { color: WHITE };
    p.boxes.push({ x, y: mid, w: W, h: 920, base: 2, top: 5, floor: true, ...tile });
    p.box(x, far, W, 26, 0, F * 2, wall);
    for (const e of [-1, 1]) p.box(x + e * W / 2, mid + s * 130, 26, 660, 0, F * 2, wall);
    // 1층: 기둥 회랑, 안내대, 피아노 라운지, 큰 샹들리에
    for (let i = 0; i <= 8; i++) if (i !== 4) p.prop('column', x - 2560 + i * 640, near + s * 40, 0, 0, { tall: F - 30 }, [100, 100, F - 30]);
    p.prop('counter', x, far - s * 130, 0, -s * PI / 2 + PI / 2, { wide: 700 }, [700, 80, 108]); p.sign(x, far - s * 20, 270, 900, 150, -s * PI / 2, { text: '푸른 석호 리조트', back: '#1F6F7A', glow: true });
    for (const e of [-1, 1]) {
      p.prop('chandelier', x + e * 900, mid, F - 40, 0); p.prop('piano', x + e * 1500, mid + s * 200, 0, 0, {}, [180, 150, 100]);
      for (const q of [0, 1]) { const sx = x + e * (820 + q * 260), sy = mid + s * 160; p.prop('sofa', sx, sy, 0, q === (e > 0 ? 1 : 0) ? PI : 0, { color: '#2F8F96', wide: 240 }, [90, 240, 50]); }
      p.prop('plant', x + e * 2300, mid + s * 340, 0, 0, { big: true }, [70, 70, 140]); p.prop('planterbox', x + e * 2150, near + s * 200, 0, 0, { long: 420 }, [420, 110, 78]);
      for (const q of [-1, 1]) p.pools.push({ x: x + e * 900 + q * 500, y: mid, z: 8, r: 420 });
      // 바깥 계단: 1층에서 2층 회랑으로
      p.stairs(x + e * (W / 2 + 130), y + s * 1870, 240, 700, 0, F, 'y', s, tile);
      // 안쪽 계단: 2층에서 옥상으로
      p.stairs(x + e * 1650, near + s * 130, 700, 200, F, F * 2, 'x', e, tile);
    }
    const [ya, yb] = [Math.min(near - s * 30, far), Math.max(near - s * 30, far)], hole = (e) => [x + e * 1650 - 350, near + s * 130 - 110, x + e * 1650 + 350, near + s * 130 + 110];
    p.slab(x - W / 2, ya, x + W / 2, yb, F, tile);
    for (const e of [-1, 1]) { const a = x + e * W / 2, b = x + e * (W / 2 + 260), q = [y + s * 2220, far].sort((m, n) => m - n); p.floorPiece(Math.min(a, b), q[0], Math.max(a, b), q[1], F, tile); p.box(x + e * (W / 2 + 254), (q[0] + q[1]) / 2, 10, q[1] - q[0], F, F + 90, glass); }
    p.slab(x - W / 2, ya, x + W / 2, yb, F * 2, { color: '#E8DFCE' }, [hole(-1), hole(1)]);
    // 2층: 객실 여덟 칸(유리문은 열려 있다)
    for (let i = 0; i < 8; i++) {
      const rx = x - W / 2 + (i + 0.5) * (W / 8), ry = near + s * 620;
      if (i) p.box(rx - W / 16, near + s * 610, 16, 600, F, F * 2 - 30, wall);
      for (const e of [-1, 1]) p.box(rx + e * 230, near + s * 320, W / 8 - 460, 10, F, F * 2 - 30, glass);
      p.prop('bed', rx - 60, far - s * 150, F, s > 0 ? -PI / 2 : PI / 2, { detail: true, color: '#8FD0D8' }, [230, 130, 50]); p.spot('bed', rx - 60, far - s * 150, F, '눕기', { r: 100, turn: 0 });
      p.prop('lampstand', rx + 60, far - s * 60, F, 0, { detail: true }); p.prop('sofa', rx + 210, ry + s * 60, F, PI, { detail: true, color: '#C9A878', wide: 180 }, [90, 180, 50]);
      p.boxes.push({ x: rx, y: far - s * 16, w: 200, h: 4, base: F + 170, top: F + 280, color: ['#3A8FA8', '#E8A05A', '#6A9A5A'][i % 3], detail: true });
    }
    const guard = (cx, w, z) => p.box(cx, near - s * 24, w, 10, z, z + 92, glass);
    guard(x, W, F); for (const e of [-1, 1]) guard(x + e * (W / 4 + 140), W / 2 - 280, F * 2);
    // 옥상: 물이 넘치는 수영장과 파라솔(가운데 앞은 뛰어내릴 수 있게 비운다)
    p.box(x, mid + s * 190, 2500, 420, F * 2, F * 2 + 26, { color: '#FBF5E9' }); p.boxes.push({ x, y: mid + s * 190, w: 2380, h: 320, base: F * 2 + 26, top: F * 2 + 29, floor: true, color: '#35BBD2', rough: 0.06 });
    for (const e of [-1, 1]) for (const q of [0, 1]) { p.prop('sunbed', x + e * (1500 + q * 420), mid + s * 230, F * 2, s > 0 ? -PI / 2 : PI / 2, {}, [150, 66, 40]); p.prop('parasol', x + e * (1610 + q * 420), mid + s * 260, F * 2, 0); }
    // 뒤편의 높은 객실 탑 셋
    for (const [u, h, w] of [[-1750, 1900, 1300], [0, 2700, 1600], [1750, 1900, 1300]]) { p.box(x + u, far + s * 200, w, 340, 0, h, { paint: 'hotel', tint: '#F6EAD8', roof: true }); p.box(x + u, far + s * 200, w + 60, 380, h, h + 40, { color: '#C9A46A', far: true, solid: false }); }
    p.sign(x, far + s * 26, 2350, 1300, 260, -s * PI / 2, { text: 'BLUE LAGOON', back: '#1F6F7A', glow: true });
    // 바닷가 식당(옥상에 올라갈 수 있다)
    for (const e of [-1, 1]) {
      const bx = x + e * 3700, byy = y + s * 1950;
      p.walls(bx, byy, 800, 560, 0, 300, { paint: 'planks', tint: '#E8C89A' }, { doors: [{ side: s > 0 ? 'n' : 's', at: 0, width: 360, tall: 240 }], glass: [e > 0 ? 'w' : 'e'] }); p.slab(bx - 440, byy - 320, bx + 440, byy + 320, 330, { paint: 'planks', tint: '#C99A66' });
      p.stairs(bx, byy + s * 640, 220, 640, 0, 330, 'y', -s, { paint: 'planks', tint: '#D8A873', rail: '#F4F1EA' });
      p.sign(bx, byy - s * 330, 270, 520, 90, -s * PI / 2, { text: ['파도 식당', '노을 바', '모래 카페', '야자 그릴'][(s > 0 ? 2 : 0) + (e > 0 ? 1 : 0)], back: '#2F8F96', glow: true });
      for (const q of [-1, 1]) p.prop('table', bx + q * 220, byy, 0, 0, { detail: true }, [110, 110, 74]);
    }
    for (const [u, v] of [[950, 1500], [-950, 1500], [1500, 1900], [-1500, 1900], [3150, 1500], [-3150, 1500], [1330, 640], [-1330, 640], [3950, 300], [-3950, 300], [3950, 1350], [-3950, 1350], [3250, 2600], [-3250, 2600]]) p.prop('flora', x + u, y + s * v, 0, 0, { species: 'palm', k: 1.15 }, [44, 44, 330]);
    for (const u of [-700, 700]) { p.prop('planterbox', x + u, y + s * 1960, 0, 0, { long: 520 }, [520, 110, 78]); p.prop('lampstand', x + u, y + s * 850, 0, 0); }
  }
  // 가운데 광장의 물결무늬 바닥
  for (const [r, c] of [[1500, '#D9C39A'], [1420, '#F6EEDD'], [900, '#5FC4CE'], [840, '#F6EEDD'], [420, '#D9C39A'], [380, '#2F8F96']]) p.boxes.push({ x, y, w: r, h: r * 0.62, base: 2, top: 2.4 + (1500 - r) * 0.001, floor: true, round: true, paint: 'paving', tint: c });
}

/** 댐: 서쪽을 가로막은 높이 1300의 콘크리트 벽과 물이 쏟아지는 수문, 그 아래 발전소와 변압기 마당 */
export function buildDam(p, x, y) {
  const { F, wall, crest } = DAM, con = { paint: 'concrete', tint: '#D3D2CB' }, dark = { paint: 'concrete', tint: '#9A9C9A' }, steel = { color: '#5E6A74', rail: '#F2BE1E' }, yellow = '#F2BE1E';
  p.boxes.push({ x: x + 200, y, w: 7800, h: 6600, base: 0, top: 2, floor: true, paint: 'concrete', tint: '#B9B8AF' });
  // 벽: 가운데가 물 쪽으로 휘어 있다. 아래로 갈수록 두껍다
  for (let j = -4; j <= 4; j++) {
    const bx = x - wall + 15 * j * j, by = y + j * 740;
    p.box(bx, by, 520, 742, 0, crest, { ...con, far: true }); p.boxes.push({ x: bx - 252, y: by, w: 24, h: 742, base: crest, top: crest + 80, ...con, far: true }); p.solid(bx - 252, by, 24, 742, crest, crest + 80);
    if (Math.abs(j) > 1) for (const [w, t] of [[90, 900], [190, 420]]) p.boxes.push({ x: bx + 260 + w / 2 - 6, y: by, w, h: 120, base: 0, top: t, ...con }); // 받침 벽
    p.boxes.push({ x: bx, y: by, w: 300, h: 742, base: crest, top: crest + 1.6, floor: true, paint: 'asphalt' });
    p.prop('blacklamp', bx - 210, by, crest, PI / 2, {}, [24, 24, 480]);
  }
  // 수문 셋과 문루, 물이 떨어지는 웅덩이와 강
  for (const j of [-1, 0, 1]) {
    const bx = x - wall + 15 * j * j, by = y + j * 740;
    for (const e of [-1, 1]) p.box(bx + 300, by + e * 300, 150, 90, 0, crest + 60, { ...dark });
    p.box(bx + 290, by, 60, 510, crest - 190, crest - 40, { color: '#C8453A' });
    p.box(bx - 60, by, 260, 260, crest, crest + 270, { color: '#E8E4DA' }); p.boxes.push({ x: bx - 60, y: by, w: 300, h: 300, base: crest + 270, top: crest + 296, color: '#B5402E' }, { x: bx + 72, y: by, w: 4, h: 180, base: crest + 120, top: crest + 210, color: '#BFE6F6', glow: '#4A7A8C' });
    (p.falls ??= []).push({ x: bx + 330, y: by, w: 500, top: crest - 190 });
  }
  p.boxes.push({ x: x - 2350, y, w: 1500, h: 2200, base: 2, top: 6, floor: true, paint: 'water', tint: '#A9DDEA' }, { x: x + 1200, y, w: 5700, h: 420, base: 2, top: 5, floor: true, paint: 'water', tint: '#8FCBDC' });
  for (const s of [-1, 1]) {
    p.boxes.push({ x: x - 2350, y: y + s * 1130, w: 1560, h: 60, base: 0, top: 14, ...dark }); for (const [a, b] of [[-1600, -900], [900, 4000]]) p.boxes.push({ x: x + (a + b) / 2, y: y + s * 230, w: b - a, h: 40, base: 0, top: 12, ...dark });
    // 강을 건너는 철제 다리
    const bx = x + 1600;
    p.stairs(bx, y + s * 480, 240, 420, 0, 200, 'y', -s, steel);
    // 점검 통로(중간 높이)와 오르내리는 긴 계단
    const [a, b] = [y + s * 900, y + s * 2500].sort((m, n) => m - n);
    p.floorPiece(x - wall + 200, a, x - wall + 620, b, F, steel); const face = x - wall + 620;
    p.floorPiece(face - 2, Math.min(y + s * 2050, y + s * 2400), face + 240, Math.max(y + s * 2050, y + s * 2400), F, steel);
    p.stairs(face + 120, y + s * 1500, 220, 1102, 0, F, 'y', s, { ...steel });
    p.stairs(face - 110, y + s * 1700, 200, 1102, F, crest, 'y', -s, { ...steel }); // 통로 위에서 꼭대기로
    { const q = [y + s * 820, y + s * 1150].sort((m, n) => m - n); p.floorPiece(x - wall + 240, q[0], face - 8, q[1], crest, steel); p.box(face - 12, (q[0] + q[1]) / 2, 10, q[1] - q[0], crest, crest + 90, { color: yellow }); }
    p.box(face + 236, y + s * 2225, 10, 350, F, F + 90, { color: yellow }); p.box(face - 4, y + s * 1560, 8, 980, F, F + 90, { color: yellow });
    // 꼭대기의 아래쪽 난간(계단이 닿는 곳은 비운다)
    for (let j = 2; j <= 4; j++) p.box(x - wall + 15 * j * j + 252, y + s * (j * 740 + (j === 2 ? 60 : 0)), 16, j === 2 ? 620 : 742, crest, crest + 86, { color: '#C9CED2' });
    p.prop('gantry', x - wall + 60, y + s * 2300, crest, 0, {});
    // ── 발전소 ──
    const px = x + 1500, py = y + s * 2050, pw = 2600, ph = 1100;
    p.walls(px, py, pw, ph, 0, F - 30, { paint: 'siding', tint: '#D9DEE0' }, { thick: 30, doors: [{ side: s > 0 ? 'n' : 's', at: -800, width: 460, tall: 330 }, { side: s > 0 ? 'n' : 's', at: 800, width: 460, tall: 330 }, { side: 'w', at: s * 200, width: 420, tall: 330 }, { side: 'e', at: 0, width: 420, tall: 330 }] });
    p.boxes.push({ x: px, y: py, w: pw - 20, h: ph - 20, base: 2, top: 5, floor: true, color: '#7F9A92', rough: 0.35 });
    p.slab(px - pw / 2 - 40, py - ph / 2 - 40, px + pw / 2 + 40, py + ph / 2 + 40, F, { paint: 'concrete', tint: '#A9ADB0' });
    for (const u of [-760, 0, 760]) { p.prop('turbine', px + u, py + s * 120, 0, 0, {}, [360, 360, 230]); p.pools.push({ x: px + u, y: py, z: 8, r: 460 }); p.boxes.push({ x: px + u, y: py - s * 260, w: 260, h: 30, base: F - 60, top: F - 50, color: '#FFF3D8', glow: '#E8C890' }); }
    for (let i = 0; i < 6; i++) p.prop('panelboard', px - 1000 + i * 400, py + s * (ph / 2 - 50), 0, s > 0 ? -PI / 2 : PI / 2, { detail: true }, [50, 180, 200]);
    p.sign(px, py - s * (ph / 2 + 22), 480, 1200, 150, -s * PI / 2, { text: s > 0 ? '제1 발전소' : '제2 발전소', back: '#1F4E7A', glow: true });
    p.stairs(px + pw / 2 + 170, py + s * 60, 240, 1000, 0, F, 'y', s, steel); { const q = [py + s * 540, py + s * 590].sort((m, n) => m - n); p.floorPiece(px + pw / 2 + 30, q[0] - (s < 0 ? 180 : 0), px + pw / 2 + 290, q[1] + (s > 0 ? 180 : 0), F, steel); }
    for (const [u, v, w, h, t] of [[-700, 100, 420, 300, 200], [500, 200, 300, 420, 150], [900, -250, 200, 200, 260]]) p.box(px + u, py + s * v, w, h, F, F + t, { color: '#B9C0C4' });
    // 물을 끌어오는 큰 관
    p.prop('penstock', x - 1130, py + s * 100, 0, 0, { long: 2660 }, [2660, 250, 270]); p.prop('penstock', x - 1130, py + s * 480, 0, 0, { long: 2660 }, [2660, 250, 270]);
    // 변압기 마당과 송전탑
    for (let i = 0; i < 4; i++) p.prop('transformer', x + 2350 + (i % 2) * 520, y + s * (760 + Math.floor(i / 2) * 420), 0, 0, {}, [230, 170, 240]);
    for (const u of [2080, 3200]) p.prop('chainfence', x + u, y + s * 960, 0, 0, { long: 800 }, [12, 800, 210]);
    p.prop('pylon', x + 3650, y + s * 1000, 0, 0, {}, [180, 180, 900]);
    // 낮은 담과 콘크리트 토막, 공사 상자
    for (const [u, v, w, h, t] of [[-1250, 760, 420, 90, 190], [1100, 900, 90, 420, 230], [-500, 1150, 520, 90, 170], [350, 1250, 320, 220, 260], [-1500, 1450, 260, 260, 330], [3350, 2650, 700, 500, 300]]) p.box(x + u, y + s * v, w, h, 0, t, con);
    for (const [u, v, c, k] of [[3500, 1650, '#C8453A', 1], [3500, 1900, '#2F6FB4', 2], [-300, 2950, '#E0A02E', 1], [-1000, 2950, '#3E8A5A', 2]]) for (let i = 0; i < k; i++) p.box(x + u, y + s * v, 600, 244, i * 252, i * 252 + 250, { color: c });
    // 골짜기 바위
    for (const [u, w, t] of [[-1900, 700, 420], [2500, 0, 0], [200, 520, 300]]) if (w) p.box(x + u, y + s * 3080, w, 440, 0, t, { paint: 'stone', tint: '#B5AD9C' });
  }
  p.floorPiece(x + 1480, y - 272, x + 1720, y + 272, 200, steel); for (const e of [-1, 1]) p.box(x + 1600 + e * 116, y, 8, 540, 200, 280, { color: yellow });
}

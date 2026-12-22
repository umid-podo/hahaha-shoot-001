import * as THREE from '../vendor/three.module.min.js';

/**
 * 코드로 그리는 벽·바닥 무늬(그림 파일 없음). surfaces.js의 surface()·tiledBox()·tiledFloor()에서 구운 무늬와 똑같이 이름으로 쓴다.
 * size: 무늬 한 장이 덮는 크기(게임 단위), cells: 그 안에서 되풀이되는 칸 수, px: 그림 크기, glow: 스스로 빛나는 세기(draw가 빛 그림 e에도 그린다)
 */
const rndOf = (seed) => { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; };
const hsl = (h, s, l) => `hsl(${h},${s}%,${Math.max(0, Math.min(100, l))}%)`;
/** 얼룩: 색을 조금씩 바꾼 점을 잔뜩 뿌린다. 가장자리에서 이어지게 반대쪽에도 찍는다 */
function speckle(g, W, H, rnd, n, r0, r1, color) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * W, y = rnd() * H, r = r0 + rnd() * (r1 - r0);
    const tone = color(rnd), soft = r1 >= 14; // 큰 얼룩은 가장자리가 부드럽게 번진다
    g.fillStyle = tone;
    for (const dx of [0, x < r ? W : x > W - r ? -W : 0]) for (const dy of [0, y < r ? H : y > H - r ? -H : 0]) {
      if (soft) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, tone.replace(/[\d.]+\)$/, (a) => `${Math.min(1, parseFloat(a) * 2)})`)); q.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; }
      g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill();
    }
  }
}
const fill = (g, W, H, color) => { g.fillStyle = color; g.fillRect(0, 0, W, H); };
const SHOPS = [['CAFE', '#7B4B2A', '#FFD9A0'], ['BOOKS', '#23465C', '#CDE8FF'], ['TOYS', '#C9356B', '#FFE1F0'], ['SHOES', '#2C2C34', '#F3F3F3'], ['BAKERY', '#B5762A', '#FFF0CF'], ['MUSIC', '#3E2A6B', '#DCCBFF'], ['SPORTS', '#1F6B45', '#D8FFE8'], ['FASHION', '#111318', '#FFD34D']];

export const PAINTS = {
  // 성벽: 크기가 조금씩 다른 돌 벽돌
  stone: { size: [360, 360], cells: [2, 2], px: 512, rough: 0.95, draw(g, W, H, rnd) {
    fill(g, W, H, '#5D564B');
    for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) {
      const w = W / 4, h = H / 8, x = c * w - (r % 2 ? w / 2 : 0);
      g.fillStyle = hsl(36 + ((r * 5 + (c % 4) * 11) % 12), 14, 50 + ((r * 37 + (c % 4) * 53) % 15));
      g.beginPath(); g.roundRect(x + 2.5, r * h + 2.5, w - 5, h - 5, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 6, r * h + 4, w - 12, 3);
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 6, r * h + h - 8, w - 12, 4);
    }
    speckle(g, W, H, rnd, 700, 0.5, 2, (r) => `rgba(${r() < 0.5 ? '30,26,20' : '230,222,200'},.16)`);
  } },
  ice: { size: [420, 420], cells: [1, 1], px: 512, rough: 0.22, metal: 0.05, draw(g, W, H, rnd) {
    fill(g, W, H, '#A9CFE8');
    speckle(g, W, H, rnd, 60, 30, 90, (r) => `rgba(${r() < 0.5 ? '235,248,255' : '110,165,205'},.14)`);
    for (let i = 0; i < 34; i++) {
      let x = rnd() * W, y = rnd() * H, a = rnd() * 7;
      g.strokeStyle = `rgba(245,252,255,${0.25 + rnd() * 0.45})`; g.lineWidth = 0.6 + rnd() * 1.8; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); }
      g.stroke();
    }
  } },
  snow: { size: [900, 900], cells: [1, 1], px: 512, rough: 0.95, draw(g, W, H, rnd) {
    fill(g, W, H, '#E6EEF6');
    speckle(g, W, H, rnd, 90, 20, 70, (r) => `rgba(${r() < 0.5 ? '255,255,255' : '186,206,226'},.16)`);
    speckle(g, W, H, rnd, 900, 0.5, 1.6, () => 'rgba(160,184,210,.3)');
  } },
  seaice: { size: [2400, 2400], cells: [1, 1], px: 1024, rough: 0.5, draw(g, W, H, rnd) {
    fill(g, W, H, '#DCE9F3');
    speckle(g, W, H, rnd, 120, 30, 120, (r) => `rgba(${r() < 0.6 ? '255,255,255' : '150,190,215'},.18)`);
    for (let i = 0; i < 16; i++) {
      let x = rnd() * W, y = rnd() * H, a = rnd() * 7;
      g.strokeStyle = 'rgba(60,120,150,.55)'; g.lineWidth = 2 + rnd() * 4; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 9; k++) { a += (rnd() - 0.5) * 1.3; x += Math.cos(a) * 48; y += Math.sin(a) * 48; g.lineTo(x, y); }
      g.stroke(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.stroke();
    }
  } },
  mud: { size: [800, 800], cells: [1, 1], px: 512, rough: 0.98, draw(g, W, H, rnd) {
    fill(g, W, H, '#5B4A37');
    speckle(g, W, H, rnd, 160, 14, 60, (r) => `rgba(${['38,29,20', '120,98,70', '80,72,44'][Math.floor(r() * 3)]},.1)`);
    speckle(g, W, H, rnd, 900, 0.6, 2.4, (r) => `rgba(${r() < 0.5 ? '40,32,24' : '140,120,92'},.3)`);
  } },
  grass: { size: [900, 900], cells: [1, 1], px: 512, rough: 0.98, draw(g, W, H, rnd) {
    fill(g, W, H, '#5C7A3C');
    speckle(g, W, H, rnd, 120, 20, 70, (r) => `rgba(${r() < 0.5 ? '110,140,66' : '52,76,34'},.18)`);
    for (let i = 0; i < 3800; i++) { g.strokeStyle = hsl(80 + rnd() * 26, 34, 24 + rnd() * 26); g.lineWidth = 1; const x = rnd() * W, y = rnd() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 5, y - 3 - rnd() * 6); g.stroke(); }
  } },
  hedge: { size: [300, 300], cells: [1, 1], px: 512, rough: 0.95, draw(g, W, H, rnd) {
    fill(g, W, H, '#1F3A1C');
    for (let i = 0; i < 5200; i++) { g.fillStyle = hsl(95 + rnd() * 34, 38, 14 + rnd() * 24); const x = rnd() * W, y = rnd() * H; g.save(); g.translate(x, y); g.rotate(rnd() * 7); g.beginPath(); g.ellipse(0, 0, 6 + rnd() * 5, 3 + rnd() * 2, 0, 0, 7); g.fill(); g.restore(); }
  } },
  wood: { size: [300, 300], cells: [1, 2], px: 512, rough: 0.85, draw(g, W, H, rnd) {
    for (let i = 0; i < 8; i++) {
      const h = H / 8; g.fillStyle = hsl(28 + ((i * 7) % 8), 34, 30 + ((i * 29) % 12)); g.fillRect(0, i * h, W, h);
      for (let k = 0; k < 12; k++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,22,8' : '200,160,110'},.22)`; const y = i * h + rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + (rnd() - 0.5) * 8, W * 0.7, y + (rnd() - 0.5) * 8, W, y); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, i * h, W, 2.5);
    }
  } },
  ruin: { size: [360, 360], cells: [1, 1], px: 512, rough: 0.96, draw(g, W, H, rnd) {
    fill(g, W, H, '#8B8071');
    // 떨어져 나간 회벽 사이로 벽돌
    for (let k = 0; k < 7; k++) {
      const cx = rnd() * W, cy = rnd() * H, R = 40 + rnd() * 70; g.save(); g.beginPath();
      for (let a = 0; a < 7; a += 0.5) g.lineTo(cx + Math.cos(a) * R * (0.7 + rnd() * 0.5), cy + Math.sin(a) * R * (0.6 + rnd() * 0.4));
      g.clip(); for (let r = 0; r < 32; r++) for (let c = 0; c < 17; c++) { g.fillStyle = hsl(12, 38, 30 + ((r * 7 + c * 13) % 12)); g.fillRect(c * 32 - (r % 2) * 16, r * 16, 30, 14); } g.restore();
    }
    speckle(g, W, H, rnd, 50, 10, 46, () => 'rgba(25,20,16,.13)'); speckle(g, W, H, rnd, 700, 0.5, 2.4, () => 'rgba(40,34,28,.35)');
  } },
  // 호텔 외벽: 층마다 발코니와 불 켜진 창
  hotel: { size: [520, 520], cells: [2, 2], px: 512, rough: 0.35, metal: 0.4, glow: 1.1, draw(g, W, H, rnd, e) {
    fill(g, W, H, '#56626F'); if (e) fill(e, W, H, '#000');
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const w = W / 8, h = H / 8, on = rnd() < 0.55, warm = `hsl(${36 + rnd() * 12},80%,${56 + rnd() * 18}%)`;
      g.fillStyle = on ? warm : '#1E2A38'; g.fillRect(c * w + 4, r * h + 10, w - 8, h - 18);
      if (on && e) { e.fillStyle = warm; e.globalAlpha = 0.75; e.fillRect(c * w + 4, r * h + 10, w - 8, h - 18); e.globalAlpha = 1; }
      g.fillStyle = '#D9DEE4'; g.fillRect(c * w, r * h + h - 9, w, 6); g.fillStyle = 'rgba(200,225,245,.4)'; g.fillRect(c * w, r * h + h - 24, w, 15);
    }
  } },
  // 쇼핑몰 상점 앞: 유리 진열창과 간판(층마다 한 줄)
  shop: { size: [2560, 420], cells: [8, 1], px: [4096, 672], rough: 0.4, glow: 0.9, draw(g, W, H, rnd, e) {
    fill(g, W, H, '#E9E2D6'); if (e) fill(e, W, H, '#000');
    SHOPS.forEach(([name, dark, light], i) => {
      const w = W / 8, x = i * w;
      for (const [q, k] of [[g, 1], [e, 0.8]]) {
        if (!q) continue;
        q.globalAlpha = k; q.fillStyle = light; q.fillRect(x + 26, H * 0.34, w - 52, H * 0.6); q.globalAlpha = 1;
        q.fillStyle = dark; q.fillRect(x + 14, H * 0.12, w - 28, H * 0.17);
        q.fillStyle = light; q.font = `bold ${H * 0.115}px sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(name, x + w / 2, H * 0.21);
      }
      // 진열대와 물건, 문틀
      for (let k = 0; k < 12; k++) { g.fillStyle = hsl((i * 47 + k * 31) % 360, 52, 46); const h = H * (0.08 + rnd() * 0.12); g.fillRect(x + 40 + (k % 6) * ((w - 80) / 6), H * (k < 6 ? 0.62 : 0.9) - h, (w - 80) / 6 - 12, h); }
      g.fillStyle = '#7A6A58'; g.fillRect(x + 32, H * 0.62, w - 64, 8); g.fillRect(x + 32, H * 0.9, w - 64, 8);
      g.fillStyle = '#3A3A40'; for (const fx of [0.05, 0.34, 0.66, 0.95]) g.fillRect(x + w * fx - 4, H * 0.32, 8, H * 0.64);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(x + w * 0.1, H * 0.94); g.lineTo(x + w * 0.3, H * 0.34); g.lineTo(x + w * 0.4, H * 0.34); g.lineTo(x + w * 0.2, H * 0.94); g.fill();
    });
    g.fillStyle = '#CFC6B6'; g.fillRect(0, 0, W, 20); g.fillStyle = '#B9AE9B'; g.fillRect(0, H - 18, W, 18);
  } },
  marble: { size: [640, 640], cells: [4, 4], px: 512, rough: 0.18, metal: 0.05, draw(g, W, H, rnd) {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = (r + c) % 2 ? '#E8E1D5' : '#D9CFBF'; g.fillRect(c * W / 4, r * H / 4, W / 4, H / 4); }
    for (let i = 0; i < 40; i++) { let x = rnd() * W, y = rnd() * H, a = rnd() * 7; g.strokeStyle = `rgba(140,122,98,${0.1 + rnd() * 0.2})`; g.lineWidth = 0.6 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { a += (rnd() - 0.5) * 1.6; x += Math.cos(a) * 22; y += Math.sin(a) * 22; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(120,108,90,.6)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.strokeRect(i * W / 4, -5, 0.1, H + 10); g.strokeRect(-5, i * H / 4, W + 10, 0.1); }
  } },
  asphalt: { size: [700, 700], cells: [1, 1], px: 512, rough: 0.92, draw(g, W, H, rnd) {
    fill(g, W, H, '#3A3C41');
    speckle(g, W, H, rnd, 3800, 0.5, 1.7, (r) => { const v = 40 + r() * 70; return `rgba(${v},${v},${v + 4},.55)`; });
    speckle(g, W, H, rnd, 24, 20, 70, () => 'rgba(20,20,24,.1)');
  } },
  paving: { size: [400, 400], cells: [2, 2], px: 512, rough: 0.9, draw(g, W, H, rnd) {
    fill(g, W, H, '#6E6A66');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = hsl(32, 6, 58 + ((r * 5 + c * 7) % 9)); g.fillRect(c * W / 4 + 2, r * H / 4 + 2, W / 4 - 4, H / 4 - 4); }
    speckle(g, W, H, rnd, 1000, 0.5, 1.6, () => 'rgba(60,56,52,.3)');
  } },
  brick: { size: [300, 300], cells: [2, 2], px: 512, rough: 0.92, draw(g, W, H, rnd) {
    fill(g, W, H, '#B8AEA2');
    for (let r = 0; r < 16; r++) for (let c = 0; c < 9; c++) { g.fillStyle = hsl(12 + ((r * 3 + (c % 8) * 5) % 8), 42, 34 + ((r * 17 + (c % 8) * 29) % 13)); g.fillRect(c * W / 8 - (r % 2) * W / 16 + 2, r * H / 16 + 2, W / 8 - 4, H / 16 - 4); }
    speckle(g, W, H, rnd, 600, 0.5, 1.6, () => 'rgba(40,20,16,.25)');
  } },
  siding: { size: [260, 260], cells: [1, 4], px: 256, rough: 0.8, draw(g, W, H) {
    fill(g, W, H, '#F1EEE6'); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, i * H / 8, W, 2); g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(0, i * H / 8 + 2, W, 6); }
  } },
  planks: { size: [360, 360], cells: [1, 1], px: 512, rough: 0.45, draw(g, W, H, rnd) {
    for (let i = 0; i < 6; i++) { const x = i * W / 6; for (let k = 0; k < 2; k++) { g.fillStyle = hsl(27 + ((i * 5 + k * 3) % 7), 40, 40 + ((i * 23 + k * 31) % 11)); g.fillRect(x, k * H / 2 + (i % 2) * H / 4 - H / 4, W / 6, H / 2); if (k) g.fillRect(x, H * 0.75 + (i % 2) * H / 4, W / 6, H / 2); }
      for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(70,38,14,.16)'; const q = x + rnd() * W / 6; g.beginPath(); g.moveTo(q, 0); g.lineTo(q, H); g.stroke(); } g.fillStyle = 'rgba(30,14,4,.55)'; g.fillRect(x, 0, 2, H); }
  } },
  shingle: { size: [320, 320], cells: [2, 2], px: 512, rough: 0.9, draw(g, W, H) {
    fill(g, W, H, '#FFFFFF');
    for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) { g.fillStyle = hsl(0, 0, 72 + ((r * 13 + (c % 8) * 23) % 20)); g.fillRect(c * W / 8 - (r % 2) * W / 16 + 1, r * H / 8, W / 8 - 2, H / 8 - 3); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(c * W / 8 - (r % 2) * W / 16, r * H / 8 + H / 8 - 4, W / 8, 4); }
  } },
  water: { size: [900, 900], cells: [1, 1], px: 512, rough: 0.12, metal: 0.25, draw(g, W, H, rnd) {
    fill(g, W, H, '#1E5C7C');
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? '150,215,235' : '10,50,80'},${0.08 + rnd() * 0.2})`; g.lineWidth = 1 + rnd() * 2.4; const x = rnd() * W, y = rnd() * H, w = 14 + rnd() * 44; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 7, x + w, y); g.stroke(); }
  } },
  // 낮에도 어울리는 사무실 건물 벽(밤에는 창에 불)
  office: { size: [600, 720], cells: [4, 4], px: [512, 614], rough: 0.35, metal: 0.25, glow: 1, draw(g, W, H, rnd, e) {
    fill(g, W, H, '#FFFFFF'); if (e) fill(e, W, H, '#000');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const w = W / 4, h = H / 4, x = c * w + 14, y = r * h + 22;
      const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#7FA6C4'); q.addColorStop(1, '#2E4B66'); g.fillStyle = q; g.fillRect(x, y, w - 28, h - 46);
      g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(x + (w - 28) / 2 - 2, y, 4, h - 46); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - 6, y + h - 46, w - 16, 7);
      if (e && rnd() < 0.62) { e.fillStyle = `hsl(${38 + rnd() * 14},75%,${50 + rnd() * 18}%)`; e.fillRect(x, y, w - 28, h - 46); }
    }
  } },
  wallpaper: { size: [240, 240], cells: [2, 1], px: 256, rough: 0.9, draw(g, W, H) { fill(g, W, H, '#FFFFFF'); g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 8; i++) if (i % 2) g.fillRect(i * W / 8, 0, W / 8, H); } },
  tarmac: { size: [900, 900], cells: [1, 1], px: 256, rough: 0.9, draw(g, W, H, rnd) { fill(g, W, H, '#6B6E73'); speckle(g, W, H, rnd, 900, 0.5, 1.8, () => 'rgba(50,52,58,.35)'); g.strokeStyle = 'rgba(40,42,48,.6)'; g.strokeRect(0, 0, W, H); } },
};

/** 무늬 하나를 그려 { c: 색 그림, e: 빛 그림 }으로 돌려준다 */
export function paintTile(name) {
  const p = PAINTS[name], [W, H] = [p.px].flat().length === 2 ? p.px : [p.px, p.px];
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const color = make(), light = p.glow ? make() : null;
  p.draw(color.getContext('2d'), W, H, rndOf(name.length * 7919 + name.charCodeAt(0) * 31), light?.getContext('2d'));
  const texture = (canvas) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { c: texture(color), e: light ? texture(light) : null };
}

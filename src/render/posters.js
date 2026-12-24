import * as THREE from '../vendor/three.module.min.js';

/** 로비와 도시의 간판: 모드를 알리는 그림 포스터와 글자 간판. 그림은 모두 캔버스로 직접 그린다 */
const FONT = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const grad = (g, h, stops) => { const q = g.createLinearGradient(0, 0, 0, h); stops.forEach(([k, c]) => q.addColorStop(k, c)); return q; };
const rnd = (n) => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
function fit(g, text, w, size, weight = 900) { do { g.font = `${weight} ${size}px ${FONT}`; size -= 3; } while (g.measureText(text).width > w && size > 12); }
/** 머리가 큰 사람 실루엣(발밑이 x, y). gun이면 총을 겨눈다 */
function guy(g, x, y, s, color, { gun = 0, arms = false, eyes = null } = {}) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = color;
  g.beginPath(); g.arc(0, -78, 24, 0, 7); g.fill(); g.beginPath(); g.roundRect(-16, -58, 32, 36, 10); g.fill(); g.beginPath(); g.roundRect(-14, -28, 11, 28, 4); g.roundRect(3, -28, 11, 28, 4); g.fill();
  if (gun) { g.fillRect(gun > 0 ? 6 : -58, -50, 52, 8); g.fillStyle = '#15171C'; g.fillRect(gun > 0 ? 24 : -78, -57, 54, 9); g.fillRect(gun > 0 ? 34 : -44, -50, 7, 13); }
  if (arms) { g.fillRect(6, -54, 42, 8); g.fillRect(2, -44, 40, 8); }
  if (eyes) { g.fillStyle = eyes; g.beginPath(); g.arc(7, -80, 4.6, 0, 7); g.arc(17, -80, 4, 0, 7); g.fill(); }
  g.restore();
}
const ART = {
  versus(g, w, h) { g.fillStyle = '#2F6FE0'; g.fillRect(0, 0, w, h); g.fillStyle = '#D9302E'; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w * 0.38, h); g.fill(); g.strokeStyle = '#FFF'; g.lineWidth = 9; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.38, h); g.stroke(); guy(g, w * 0.25, h * 0.68, h / 230, '#0E1C44', { gun: 1 }); guy(g, w * 0.76, h * 0.68, h / 230, '#3E0A0C', { gun: -1 }); g.fillStyle = '#FFE24A'; fit(g, 'VS', w * 0.3, h * 0.2); g.textAlign = 'center'; g.fillText('VS', w / 2, h * 0.42); },
  story(g, w, h) { g.fillStyle = grad(g, h, [[0, '#050818'], [0.7, '#2A1F5C'], [1, '#C8553A']]); g.fillRect(0, 0, w, h); g.fillStyle = '#FFF'; for (let i = 0; i < 60; i++) g.fillRect(rnd(i) * w, rnd(i + 70) * h * 0.6, 2, 2); g.fillStyle = '#8A93A8'; g.beginPath(); g.arc(w * 0.62, h * 0.3, h * 0.17, 0, 7); g.fill(); g.fillStyle = '#5A6278'; g.beginPath(); g.arc(w * 0.57, h * 0.25, h * 0.045, 0, 7); g.fill(); g.fillRect(w * 0.62 - h * 0.17, h * 0.3, h * 0.34, 5); g.strokeStyle = '#7CFF6A'; g.lineWidth = 6; g.beginPath(); g.moveTo(w * 0.57, h * 0.25); g.lineTo(w * 0.1, h * 0.62); g.stroke(); guy(g, w * 0.34, h * 0.7, h / 230, '#0A0C18', { gun: 1 }); },
  zombie(g, w, h) { g.fillStyle = grad(g, h, [[0, '#0A1024'], [0.6, '#1E3A2E'], [1, '#0A120E']]); g.fillRect(0, 0, w, h); g.fillStyle = '#F4F0C8'; g.beginPath(); g.arc(w * 0.74, h * 0.2, h * 0.1, 0, 7); g.fill(); g.fillStyle = '#23262C'; g.beginPath(); g.moveTo(w * 0.44, h * 0.42); g.lineTo(w * 0.56, h * 0.42); g.lineTo(w * 1.1, h); g.lineTo(-w * 0.1, h); g.fill(); g.strokeStyle = '#E8B23A'; g.lineWidth = 6; g.setLineDash([24, 20]); g.beginPath(); g.moveTo(w / 2, h * 0.43); g.lineTo(w / 2, h); g.stroke(); g.setLineDash([]); [[0.24, 0.6, 1], [0.5, 0.66, 1.25], [0.78, 0.62, 1.05], [0.38, 0.52, 0.65], [0.64, 0.52, 0.6]].forEach(([x, y, k]) => guy(g, w * x, h * y, (k * h) / 300, k > 0.9 ? '#4E7A46' : '#3A5A3A', { arms: true, eyes: '#FFE24A' })); },
  ranked(g, w, h) { g.fillStyle = grad(g, h, [[0, '#3A2A08'], [1, '#8A5A10']]); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,220,120,.16)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(w / 2, h * 0.36); g.arc(w / 2, h * 0.36, h, i * 0.52, i * 0.52 + 0.24); g.fill(); } g.fillStyle = '#F2C23A'; g.beginPath(); g.moveTo(w * 0.34, h * 0.16); g.lineTo(w * 0.66, h * 0.16); g.quadraticCurveTo(w * 0.64, h * 0.42, w / 2, h * 0.44); g.quadraticCurveTo(w * 0.36, h * 0.42, w * 0.34, h * 0.16); g.fill(); g.fillRect(w * 0.47, h * 0.43, w * 0.06, h * 0.1); g.fillRect(w * 0.38, h * 0.53, w * 0.24, h * 0.05); g.fillStyle = '#8A5A10'; g.textAlign = 'center'; fit(g, '1', w, h * 0.17); g.fillText('1', w / 2, h * 0.35); g.strokeStyle = '#F2C23A'; g.lineWidth = 12; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * w * 0.18, h * 0.24, h * 0.055, 0, 7); g.stroke(); } },
  endless(g, w, h) { g.fillStyle = grad(g, h, [[0, '#1A0A2E'], [1, '#C83A5A']]); g.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) guy(g, w * (0.08 + (i % 6) * 0.17), h * (0.36 + Math.floor(i / 6) * 0.15), (h / 420) * (0.8 + Math.floor(i / 6) * 0.3), ['#5A2A6A', '#3A1A4A', '#1A0A24'][Math.floor(i / 6)], { gun: i % 2 ? 1 : -1 }); g.fillStyle = '#FFE24A'; g.textAlign = 'center'; fit(g, '∞', w, h * 0.3); g.fillText('∞', w / 2, h * 0.26); },
  training(g, w, h) { g.fillStyle = grad(g, h, [[0, '#F2B84A'], [1, '#C8553A']]); g.fillRect(0, 0, w, h); guy(g, w * 0.32, h * 0.62, h / 260, '#2A1210', { gun: 1 }); guy(g, w * 0.7, h * 0.6, h / 260, '#5A1E16', { arms: false, gun: -1 }); ['1', '2', '3', '4'].forEach((t, i) => { g.fillStyle = i === 2 ? '#FFF6B0' : '#2A1210'; g.beginPath(); g.arc(w * (0.2 + i * 0.2), h * 0.16, w * 0.075, 0, 7); g.fill(); g.fillStyle = i === 2 ? '#2A1210' : '#FFF'; g.textAlign = 'center'; fit(g, t, 80, w * 0.09); g.fillText(t, w * (0.2 + i * 0.2), h * 0.16 + w * 0.03); }); },
  free(g, w, h) { g.fillStyle = grad(g, h, [[0, '#5AA2F0'], [0.7, '#DCEEFF'], [1, '#8FBF6A']]); g.fillRect(0, 0, w, h); g.fillStyle = '#C9A06A'; g.fillRect(w * 0.08, h * 0.44, w * 0.3, h * 0.3); for (let i = 0; i < 4; i++) g.fillRect(w * (0.08 + i * 0.085), h * 0.39, w * 0.045, h * 0.06); g.fillStyle = '#E8E2D8'; for (const x of [0.52, 0.67, 0.82]) g.fillRect(w * x, h * 0.2, w * 0.08, h * 0.5); g.fillRect(w * 0.49, h * 0.16, w * 0.45, h * 0.05); guy(g, w * 0.46, h * 0.74, h / 260, '#1B2A44', { gun: 1 }); },
  city(g, w, h) { g.fillStyle = grad(g, h, [[0, '#2A2F6A'], [0.6, '#F28C5A'], [1, '#3A3E4A']]); g.fillRect(0, 0, w, h); for (let i = 0; i < 11; i++) { const bh = h * (0.2 + rnd(i) * 0.34), x = (i / 11) * w; g.fillStyle = i % 2 ? '#1A1E3A' : '#252A50'; g.fillRect(x, h * 0.72 - bh, w / 11 + 2, bh); g.fillStyle = '#FFE27A'; for (let k = 0; k < 9; k++) if (rnd(i * 9 + k) > 0.45) g.fillRect(x + 6 + (k % 2) * (w / 24), h * 0.72 - bh + 12 + Math.floor(k / 2) * 24, 9, 12); } g.fillStyle = '#E8302A'; g.beginPath(); g.roundRect(w * 0.26, h * 0.64, w * 0.48, h * 0.075, 12); g.fill(); g.fillStyle = '#16181E'; for (const x of [0.36, 0.64]) { g.beginPath(); g.arc(w * x, h * 0.72, w * 0.045, 0, 7); g.fill(); } guy(g, w * 0.46, h * 0.67, h / 520, '#F2C23A'); },
  frost(g, w, h) { g.fillStyle = grad(g, h, [[0, '#0A2A4A'], [1, '#7FD0F0']]); g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 7; for (let i = 0; i < 6; i++) { g.save(); g.translate(w / 2, h * 0.34); g.rotate((i * Math.PI) / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h * 0.24); g.moveTo(0, -h * 0.14); g.lineTo(h * 0.05, -h * 0.19); g.moveTo(0, -h * 0.14); g.lineTo(-h * 0.05, -h * 0.19); g.stroke(); g.restore(); } g.fillStyle = '#F4FBFF'; g.fillRect(w * 0.2, h * 0.5, w * 0.5, h * 0.06); g.fillRect(w * 0.7, h * 0.515, w * 0.16, h * 0.022); g.fillRect(w * 0.36, h * 0.55, w * 0.05, h * 0.12); g.fillRect(w * 0.14, h * 0.51, w * 0.08, h * 0.1); g.fillStyle = '#2FA6E0'; g.fillRect(w * 0.3, h * 0.52, w * 0.3, h * 0.014); },
};

const textures = new Map();
function texture(key, w, h, draw) {
  if (!textures.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; textures.set(key, t);
  }
  return textures.get(key);
}
const materials = new Map();
function lit(key, map, glow) {
  if (!materials.has(key)) { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, emissive: '#FFFFFF', emissiveMap: map, emissiveIntensity: glow }); m.userData.shared = true; m.userData.surface = key; materials.set(key, m); }
  return materials.get(key);
}
/** 간판의 밝기를 한꺼번에 바꾼다(밤에 켜진다) */
export function glowSigns(k) { for (const [key, m] of materials) if (key.startsWith('g:')) m.emissiveIntensity = k; }

export function makePoster(s) {
  const tall = s.h >= s.w, W = tall ? 512 : 768, H = Math.round((W * s.h) / s.w), key = `p:${s.poster}:${W}x${H}:${s.title}`;
  const map = texture(key, W, H, (g) => {
    if (tall) (ART[s.poster] ?? ART.free)(g, W, H); else { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.translate(0, -H * 0.18); (ART[s.poster] ?? ART.free)(g, W, H * 1.36); g.restore(); }
    const band = H * (tall ? 0.24 : 0.32);
    g.fillStyle = 'rgba(8,10,18,.86)'; g.fillRect(0, H - band, W, band); g.fillStyle = '#F2C23A'; g.fillRect(0, H - band, W, 6);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#FFF'; fit(g, s.title, W * 0.9, band * 0.48); g.fillText(s.title, W / 2, H - band * 0.46); g.fillStyle = '#FFE27A'; fit(g, s.sub, W * 0.9, band * 0.25, 700); g.fillText(s.sub, W / 2, H - band * 0.14);
    g.strokeStyle = '#F6F2E6'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
  });
  return plate(s, lit(`${s.glow ? 'g' : 'l'}:${key}`, map, s.glow ? 0.35 : 0.45));
}
export function makeSign(s) {
  const H = 128, W = Math.min(1536, Math.max(128, Math.round((H * s.w) / s.h))), key = `t:${s.text}:${s.back}:${s.ink ?? ''}${s.flat ? 'f' : ''}:${W}`;
  const map = texture(key, W, H, (g) => {
    g.fillStyle = s.back; g.fillRect(0, 0, W, H);
    if (!s.flat) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, W, H * 0.42); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 5; g.strokeRect(6, 6, W - 12, H - 12); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, s.text, W * 0.9, s.flat ? 104 : 84);
    if (s.edge) { g.fillStyle = s.edge; for (let i = 7; i > 0; i--) g.fillText(s.text, W / 2 + i, H / 2 + 4 + i); } // 벽에서 도드라진 글자
    g.fillStyle = s.ink ?? '#FFF'; g.fillText(s.text, W / 2, H / 2 + 4);
  });
  return plate(s, lit(`${s.glow ? 'g' : 'l'}:${key}`, map, s.glow ? 0.35 : 0.3));
}
/** 앞이 turn 쪽인 판 */
function plate(s, material) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), material); m.position.set(s.x, s.z, s.y); m.rotation.y = Math.PI / 2 - s.turn; return m; }

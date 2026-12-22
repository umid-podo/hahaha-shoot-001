import * as THREE from '../vendor/three.module.min.js';

/**
 * 무대마다 하늘을 한 장(360도 파노라마)으로 그려 배경과 주변 환경 빛(금속에 비치는 풍경)에 함께 쓴다.
 * 그림 파일 없이 캔버스에 색 띠·별·달(해)·구름·지평선 도시 불빛을 그린다.
 */
const W = 2048, H = 1024;
const random = (seed) => { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };

/**
 * stops: 머리 위(0)에서 지평선(1)까지의 색. ground: 지평선 아래 색.
 * light: { yaw, pitch, color, size } 해·달, stars: 별 개수, clouds: { color, shade, count, low, high, size, opacity }, city: 지평선 불빛 색
 */
export function paintSky({ stops, ground, light, stars = 0, clouds = null, city = null, seed = 3 }) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), rnd = random(seed);
  const horizon = H * 0.505;
  const grad = g.createLinearGradient(0, 0, 0, horizon);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad; g.fillRect(0, 0, W, horizon);
  const low = g.createLinearGradient(0, horizon, 0, H);
  low.addColorStop(0, stops.at(-1)[1]); low.addColorStop(0.12, ground); low.addColorStop(1, ground);
  g.fillStyle = low; g.fillRect(0, horizon, W, H - horizon);
  for (let i = 0; i < stars; i++) {
    const y = horizon * (1 - Math.sqrt(rnd())) * 0.95, r = rnd() < 0.06 ? 1.5 : 0.7;
    g.fillStyle = `rgba(${rnd() < 0.3 ? '190,210,255' : '255,250,235'},${0.25 + rnd() * 0.7})`;
    g.beginPath(); g.ellipse(rnd() * W, y, r / Math.max(0.25, Math.sin((y / H) * Math.PI)), r, 0, 0, 7); g.fill();
  }
  if (light) {
    const x = ((light.yaw / (Math.PI * 2) + 0.5) % 1) * W, y = H * (0.5 - light.pitch / Math.PI), R = light.size;
    for (const [k, a] of [[14, 0.28], [5, 0.35], [1.8, 0.55]]) {
      for (const dx of [-W, 0, W]) {
        const h = g.createRadialGradient(x + dx, y, 0, x + dx, y, R * k);
        h.addColorStop(0, `${light.color}${Math.round(a * 255).toString(16).padStart(2, '0')}`); h.addColorStop(1, `${light.color}00`);
        g.fillStyle = h; g.fillRect(x + dx - R * k, y - R * k, R * k * 2, R * k * 2);
      }
    }
    g.fillStyle = light.disc ?? '#FFFFFF';
    g.beginPath(); g.ellipse(x, y, R / Math.max(0.3, Math.cos(light.pitch)), R, 0, 0, 7); g.fill();
  }
  if (clouds) {
    const { color, shade, count, from = 0.3, to = 0.47, size = 60, opacity = 0.5 } = clouds;
    for (let i = 0; i < count; i++) {
      const cx = rnd() * W, k = rnd(), cy = H * (from + (to - from) * k), s = size * (1.3 - k * 0.8) * (0.5 + rnd());
      for (let j = 0; j < 16; j++) {
        const x = cx + (rnd() - 0.5) * s * 6, y = cy - rnd() * s * 0.5 * (1 - Math.abs(x - cx) / (s * 3.4)), r = s * (0.35 + rnd() * 0.55);
        for (const dx of x < r * 2 ? [0, W] : x > W - r * 2 ? [0, -W] : [0]) {
          for (const [col, oy, a] of [[shade, r * 0.22, 0.5], [color, 0, 1]]) {
            const h = g.createRadialGradient(x + dx, (y + oy) * 1, 0, x + dx, y + oy, r);
            h.addColorStop(0, `${col}${Math.round(opacity * a * 90).toString(16).padStart(2, '0')}`); h.addColorStop(1, `${col}00`);
            g.fillStyle = h;
            g.save(); g.translate(0, (y + oy) * 0.45); g.scale(1, 0.55); g.fillRect(x + dx - r, y + oy - r, r * 2, r * 2); g.restore();
          }
        }
      }
    }
  }
  if (city) {
    const h = g.createLinearGradient(0, horizon - H * 0.09, 0, horizon + 4);
    h.addColorStop(0, `${city}00`); h.addColorStop(1, `${city}70`);
    g.fillStyle = h; g.fillRect(0, horizon - H * 0.09, W, H * 0.09 + 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.anisotropy = 4;
  return t;
}

/** 하늘 그림으로 환경 맵을 만든다(화면 나누기용 가위 자르기 설정은 되돌린다) */
export function skyEnvironment(renderer, sky) {
  const vp = renderer.getViewport(new THREE.Vector4()), sc = renderer.getScissor(new THREE.Vector4()), on = renderer.getScissorTest();
  renderer.setScissorTest(false);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(sky);
  pmrem.dispose();
  renderer.setScissorTest(on); renderer.setViewport(vp); renderer.setScissor(sc);
  return target;
}

/** 무대별 하늘과 조명. sun.dir: 빛이 오는 쪽(x, 높이, z), hemi: 하늘·땅에서 오는 부드러운 빛, env: 환경 빛 세기, fog: [색, 시작, 끝] */
const dusk = { yaw: -2.2, pitch: 0.1, color: '#FFB27A', disc: '#FFE3C2', size: 34 };
const moon = { yaw: 0.9, pitch: 0.62, color: '#BFD2FF', disc: '#F4F7FF', size: 15 };
export const SKIES = {
  rooftop: {
    sky: { stops: [[0, '#0A1238'], [0.45, '#2B2560'], [0.72, '#7A3F74'], [0.88, '#D9705C'], [1, '#FFB07A']], ground: '#2A2438', light: dusk, stars: 500, clouds: { color: '#FFB79A', shade: '#6A3A6A', count: 34, from: 0.34, to: 0.475, size: 46, opacity: 0.55 }, city: '#FFB070' },
    sun: { color: '#FFC79A', intensity: 2.6, dir: [-0.62, 0.62, -0.55] }, hemi: ['#BDC4F4', '#7A6066', 1.5], env: 0.6, fog: '#4A3560',
  },
  cloud: {
    sky: { stops: [[0, '#1F5FD0'], [0.5, '#5AA2F0'], [0.85, '#B4DBFA'], [1, '#EAF5FF']], ground: '#C9DDF2', light: { yaw: 0.7, pitch: 0.85, color: '#FFFFFF', size: 26 }, clouds: { color: '#FFFFFF', shade: '#A9C2E2', count: 46, from: 0.3, to: 0.49, size: 62, opacity: 0.9 } },
    sun: { color: '#FFF3DC', intensity: 3.2, dir: [0.5, 0.8, 0.42] }, hemi: ['#D6E8FF', '#B9C6DA', 0.8], env: 0.55, fog: '#D3E5F7',
  },
  corridor: {
    sky: { stops: [[0, '#A8B0BC'], [0.6, '#5E6672'], [1, '#3A404A']], ground: '#2A2E36', light: { yaw: 0, pitch: 1.4, color: '#FFF4DC', size: 90 } },
    sun: { color: '#FFF1D8', intensity: 2.6, dir: [0.25, 1, 0.2] }, hemi: ['#F2F5FB', '#7A808C', 2.3], env: 1.1, fog: '#2A313D', flat: '#1A1E26',
  },
  sky: {
    sky: { stops: [[0, '#040818'], [0.5, '#0E1A3C'], [1, '#2C3E70']], ground: '#0A1022', light: moon, stars: 700, clouds: { color: '#6C7FB4', shade: '#1A2448', count: 44, from: 0.36, to: 0.52, size: 70, opacity: 0.7 } },
    sun: { color: '#C4D6FF', intensity: 2.3, dir: [0.5, 0.62, 0.55] }, hemi: ['#A2B7EE', '#3A466C', 1.5], env: 1.1, fog: '#131D3E',
  },
  road: {
    sky: { stops: [[0, '#050916'], [0.6, '#141C36'], [0.9, '#33304E'], [1, '#5A4258']], ground: '#14161F', light: { ...moon, pitch: 0.5 }, stars: 160, clouds: { color: '#5A6488', shade: '#141A30', count: 54, from: 0.2, to: 0.48, size: 74, opacity: 0.6 }, city: '#FF9A5A' },
    sun: { color: '#BFD0FF', intensity: 2.6, dir: [-0.4, 0.72, 0.5] }, hemi: ['#A5B4E4', '#4A4858', 1.7], env: 1.1, fog: '#1A2036',
  },
  bridge: {
    sky: { stops: [[0, '#0A1226'], [0.55, '#22304E'], [0.9, '#53678C'], [1, '#7D8FAE']], ground: '#1A2438', light: { ...moon, yaw: 1.4 }, stars: 120, clouds: { color: '#8FA0C2', shade: '#2A3856', count: 54, from: 0.2, to: 0.49, size: 74, opacity: 0.6 } },
    sun: { color: '#D3E0FF', intensity: 2.1, dir: [0.55, 0.66, 0.4] }, hemi: ['#C0D0F2', '#66728C', 1.3], env: 0.65, fog: '#62738F',
  },
};
SKIES.drive = { ...SKIES.bridge, fog: '#6C7D9A' };

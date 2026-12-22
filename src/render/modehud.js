import { zombiesLeft } from '../game/zombie.js';
import { HUB, NEEDS, clockText, isNight } from '../game/hub.js';
import { COLS, ROWS, ROAD, PITCH } from '../game/city.js';
import { ITEMS } from '../game/plan.js';

/** 좀비 모드와 로비·도시에서만 쓰는 화면 표시. 좌표는 HUD(1600×1000) 기준 */
const FONT = 'system-ui, sans-serif';
export function panel(ctx, x, y, w, h, fill = 'rgba(12,16,24,0.72)', r = 12) { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
export function write(ctx, text, x, y, size, color = '#FFFFFF', align = 'center') {
  ctx.font = `bold ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(text, x, y);
}

/** 웨이브·남은 좀비·쓰러뜨린 수, 웨이브 사이에는 다음 웨이브까지 남은 시간 */
export function drawZombieHud(ctx, match, p, rect) {
  const z = match.zombie, cx = rect.x + rect.w / 2, top = rect.y + 18, left = zombiesLeft(match), small = rect.h < 700;
  ctx.save();
  panel(ctx, cx - 170, top, 340, 62, 'rgba(14,20,14,0.78)');
  write(ctx, z.wave ? `웨이브 ${z.wave}` : '좀비 모드', cx, top + 20, 22, '#A6F07C');
  write(ctx, z.phase === 'fight' ? `남은 좀비 ${left}/${z.total}마리 · 처치 ${z.kills}` : `다음 웨이브까지 ${Math.ceil(z.timer)}초`, cx, top + 46, 16);
  if (z.phase === 'fight') { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(cx - 150, top + 58, 300, 4); ctx.fillStyle = '#7ED957'; ctx.fillRect(cx - 150, top + 58, (300 * left) / Math.max(1, z.total), 4); }
  if (z.phase === 'rest' && z.cleared) {
    write(ctx, `${z.cleared}웨이브 막아 냈다!`, cx, rect.y + rect.h * 0.3, small ? 38 : 54, '#FFE27A');
    write(ctx, '총알과 체력이 모두 다시 찼습니다', cx, rect.y + rect.h * 0.3 + 44, small ? 18 : 22);
  }
  // 동료 체력
  match.players.filter((q) => !q.zombie && q !== p).forEach((q, i) => {
    const x = rect.x + rect.w - 200, y = rect.y + 20 + i * 38;
    panel(ctx, x, y, 180, 32);
    write(ctx, `${q.id} ${q.name}`.slice(0, 16), x + 10, y + 11, 13, q.alive ? '#FFFFFF' : '#FF8A80', 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 10, y + 21, 160, 6);
    ctx.fillStyle = '#6FD08C'; ctx.fillRect(x + 10, y + 21, (160 * q.hp) / q.maxHp, 6);
  });
  if (!p.alive) write(ctx, '이번 웨이브를 막아 내면 다시 일어납니다', cx, rect.y + rect.h * 0.55, small ? 20 : 26);
  ctx.restore();
}

/** 물건을 나타내는 그림 글자 */
const ICON = {
  burger: '🍔', pizza: '🍕', hotdog: '🌭', sandwich: '🥪', ramen: '🍜', sushi: '🍣', apple: '🍎', banana: '🍌', bread: '🍞', donut: '🍩', cake: '🍰', icecream: '🍦',
  water: '💧', cola: '🥤', juice: '🧃', milk: '🥛', coffee: '☕', bubbletea: '🧋', teddy: '🧸', ball: '⚽', flowers: '💐', book: '📕', balloon: '🎈', guitar: '🎸', gift: '🎁', umbrella: '☂️', robot: '🤖', hat: '👒',
};
const LANDMARK = { airport: '✈️', police: '🚓', fire: '🚒', park: '🌳', mall: '🛍️', hotel: '🏨', home: '🏠', hospital: '🏥', lobby: '🔫' };
const MAP_W = 260, MAP_K = MAP_W / (COLS * PITCH + ROAD), MAP_H = Math.round((ROWS * PITCH + ROAD) * MAP_K);

/** 도시 약도: 구역·건물 이름표·내 차·나 */
function drawCityMap(ctx, hub, p, x, y) {
  panel(ctx, x - 8, y - 8, MAP_W + 16, MAP_H + 16, 'rgba(12,16,24,0.78)');
  ctx.fillStyle = '#4A4F58'; ctx.fillRect(x, y, MAP_W, MAP_H);
  for (const l of hub.plan.lots) {
    ctx.fillStyle = Math.abs(l.x - hub.plan.landmarks.park.x) < 100 && Math.abs(l.y - hub.plan.landmarks.park.y) < 100 ? '#6FA85A' : '#C9C4B6';
    ctx.fillRect(x + (l.x - l.w / 2) * MAP_K, y + (l.y - l.h / 2) * MAP_K, l.w * MAP_K, l.h * MAP_K);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `17px ${FONT}`;
  for (const [id, m] of Object.entries(hub.plan.landmarks)) ctx.fillText(LANDMARK[id] ?? '•', x + m.x * MAP_K, y + m.y * MAP_K);
  const dot = (q, color, r) => { ctx.fillStyle = color; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + q.x * MAP_K, y + q.y * MAP_K, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  dot(hub.car, '#E8302A', 4);
  for (const q of hub.people) if (q !== p) dot(q, '#4FB3FF', 4);
  ctx.save(); ctx.translate(x + p.x * MAP_K, y + p.y * MAP_K); ctx.rotate(p.aim);
  ctx.fillStyle = '#FFE24A'; ctx.strokeStyle = '#1B2230'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, 7); ctx.lineTo(-3, 0); ctx.lineTo(-7, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** 로비·도시의 표시: 할 수 있는 일, 안내, 시계, 배고픔·목마름, 가방, 약도. k는 작은 화면에서 글자를 키우는 배율 */
export function drawHubHud(ctx, match, p, rect, k = 1) {
  const hub = match.hub, city = hub.kind === 'city', spot = hub.near[p.id], note = hub.note[p.id];
  k = Math.min(k, rect.w / 900, rect.h / 520);
  const W = rect.w / k, H = rect.h / k, cx = W / 2;
  ctx.save(); ctx.translate(rect.x, rect.y); ctx.scale(k, k);
  if (city && !p.ride) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, H / 2, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // 지금 할 수 있는 일
  if (spot) {
    ctx.font = `bold 22px ${FONT}`;
    const w = ctx.measureText(spot.label).width + 74, y = H * (p.ride ? 0.86 : 0.62);
    panel(ctx, cx - w / 2, y - 22, w, 44, 'rgba(12,16,24,0.8)', 22);
    ctx.fillStyle = '#FFE24A'; ctx.beginPath(); ctx.roundRect(cx - w / 2 + 8, y - 15, 34, 30, 8); ctx.fill();
    write(ctx, 'Q', cx - w / 2 + 25, y + 1, 20, '#1B2230');
    write(ctx, spot.label, cx + 18, y + 1, 22);
  }
  if (note?.t > 0) {
    ctx.globalAlpha = Math.min(1, note.t * 2.5); ctx.font = `bold 24px ${FONT}`;
    const w = ctx.measureText(note.text).width + 44;
    panel(ctx, cx - w / 2, H * 0.24, w, 46, 'rgba(20,60,44,0.88)', 23); write(ctx, note.text, cx, H * 0.24 + 24, 24);
    ctx.globalAlpha = 1;
  }
  if (city) {
    drawCityMap(ctx, hub, p, W - MAP_W - 24, 24);
    // 시계와 배고픔·목마름
    const y = H - 150, night = isNight(hub.clock);
    panel(ctx, 20, y, 300, 130);
    write(ctx, `${night ? '🌙' : '☀️'} ${clockText(hub.clock)}`, 34, y + 24, 24, '#FFFFFF', 'left');
    write(ctx, night ? '밤' : '낮', 304, y + 24, 18, '#C9D4E8', 'right');
    [['🍔 배고픔', p.needs.hunger, '#F2A23A'], ['💧 목마름', p.needs.thirst, '#4FB3FF']].forEach(([label, v, color], i) => {
      const yy = y + 60 + i * 38, low = v <= NEEDS.low;
      write(ctx, label, 34, yy, 17, low ? '#FF8A80' : '#FFFFFF', 'left');
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.roundRect(132, yy - 9, 172, 18, 9); ctx.fill();
      if (v > 0) { ctx.fillStyle = low ? '#FF4A3A' : color; ctx.beginPath(); ctx.roundRect(132, yy - 9, Math.max(14, 1.72 * v), 18, 9); ctx.fill(); }
    });
    // 가방
    const n = HUB.bagSize, s = 62, x0 = Math.max(336, cx - (n * (s + 6)) / 2), by = H - s - 22;
    for (let i = 0; i < n; i++) {
      const id = p.bag[i], on = i === p.pick && id;
      panel(ctx, x0 + i * (s + 6), by, s, s, on ? 'rgba(255,226,74,0.92)' : 'rgba(12,16,24,0.6)', 10);
      if (id) { ctx.font = `34px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(ICON[id] ?? '📦', x0 + i * (s + 6) + s / 2, by + s / 2 + 2); }
    }
    const it = ITEMS[p.bag[p.pick]];
    if (it) write(ctx, it.food || it.drink ? `${it.name} · 발사 키로 ${(it.food ?? 0) >= (it.drink ?? 0) ? '먹기' : '마시기'}` : it.name, x0 + (n * (s + 6)) / 2, by - 18, 18);
    if (p.ride) {
      const v = Math.round(Math.abs(p.ride.v) * 0.045);
      panel(ctx, W - 210, H - 96, 190, 76); write(ctx, `${v}`, W - 118, H - 58, 44, '#FFFFFF', 'right'); write(ctx, 'km/h', W - 108, H - 50, 18, '#C9D4E8', 'left');
      write(ctx, `탄 사람 ${p.ride.riders.length}/${HUB.car.seats}`, W - 115, H - 112, 16);
    }
  } else {
    const names = ['Q 상호작용', '샌드백을 쏘면 피해와 DPS가 보여요'];
    panel(ctx, W - 330, H - 74, 310, 54, 'rgba(12,16,24,0.6)'); names.forEach((t, i) => write(ctx, t, W - 175, H - 58 + i * 22, 15, i ? '#C9D4E8' : '#FFE24A'));
  }
  ctx.restore();
}

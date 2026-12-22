import { zombiesLeft } from '../game/zombie.js';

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

export function drawHubHud() {}

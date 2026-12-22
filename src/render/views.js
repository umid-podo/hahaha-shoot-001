/** 화면 나누기: 사람 수만큼 HUD 좌표(1600×1000)의 칸. 2명은 좌우 반씩, 3~4명은 2×2 */
export function viewRects(n) {
  if (n <= 1) return [{ x: 0, y: 0, w: 1600, h: 1000 }];
  if (n === 2) return [0, 800].map((x) => ({ x, y: 0, w: 800, h: 1000 }));
  return Array.from({ length: n }, (_, i) => ({ x: (i % 2) * 800, y: i < 2 ? 0 : 500, w: 800, h: 500 }));
}

import { isSlope } from './terrain.js';

/**
 * 높은 벽을 돌아가는 길 찾기(미로·성벽·고속도로·도시의 AI와 좀비). 맵을 CELL 간격 칸으로 나누어, 뛰어넘을 수 없는 벽이 있는 칸은 막고
 * 목표 칸에서부터 거리를 퍼뜨린 뒤 가장 가까워지는 이웃 칸으로 간다. 같은 목표로 가는 여럿이 거리표 하나를 함께 쓴다.
 */
const CELL = 110;
/** 이보다 높은 벽은 뛰어넘지 못하는 것으로 본다 */
const TALL = 380;
const KEEP = 12; // 기억해 두는 거리표 수
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function gridOf(match) {
  if (match.nav.blocked) return match.nav;
  const B = match.bounds, margin = 34;
  const cols = Math.ceil((B.maxX - B.minX) / CELL) + 1, rows = Math.ceil((B.maxY - B.minY) / CELL) + 1;
  const blocked = new Uint8Array(cols * rows), low = match.nav.low ?? TALL;
  for (const g of match.highs ?? []) {
    if (g.bridge || isSlope(g) || g.height < low) continue;
    const c0 = Math.max(0, Math.ceil((g.x - g.w / 2 - margin - B.minX) / CELL)), c1 = Math.min(cols - 1, Math.floor((g.x + g.w / 2 + margin - B.minX) / CELL));
    const r0 = Math.max(0, Math.ceil((g.y - g.h / 2 - margin - B.minY) / CELL)), r1 = Math.min(rows - 1, Math.floor((g.y + g.h / 2 + margin - B.minY) / CELL));
    for (let r = r0; r <= r1; r++) blocked.fill(1, r * cols + c0, r * cols + c1 + 1);
  }
  return Object.assign(match.nav, { blocked, cols, rows, fields: new Map() });
}

const cellOf = (nav, B, x, y) => [
  Math.max(0, Math.min(nav.cols - 1, Math.round((x - B.minX) / CELL))), Math.max(0, Math.min(nav.rows - 1, Math.round((y - B.minY) / CELL))),
];

function fieldTo(nav, start) {
  const known = nav.fields.get(start);
  if (known) return known;
  const { cols, rows, blocked } = nav;
  const dist = new Int32Array(cols * rows).fill(-1), queue = new Int32Array(cols * rows);
  let head = 0, tail = 0;
  dist[start] = 0; queue[tail++] = start;
  while (head < tail) {
    const at = queue[head++], c = at % cols, r = (at - c) / cols;
    for (let k = 0; k < 4; k++) {
      const nc = c + STEPS[k][0], nr = r + STEPS[k][1];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const n = nr * cols + nc;
      if (blocked[n] || dist[n] >= 0) continue;
      dist[n] = dist[at] + 1;
      queue[tail++] = n;
    }
  }
  nav.fields.set(start, dist);
  if (nav.fields.size > KEEP) nav.fields.delete(nav.fields.keys().next().value);
  return dist;
}

/** (x, y)에서 goal까지 벽을 돌아가는 방향 [dx, dy](길이 1). 길을 모르면(벽 위에 있거나 막힘) null */
export function navDir(match, x, y, goal) {
  if (!match.nav) return null;
  const nav = gridOf(match), B = match.bounds;
  const [gc, gr] = cellOf(nav, B, goal.x, goal.y), [c, r] = cellOf(nav, B, x, y);
  const dist = fieldTo(nav, gr * nav.cols + gc);
  const open = (nc, nr) => nc >= 0 && nr >= 0 && nc < nav.cols && nr < nav.rows && dist[nr * nav.cols + nc] >= 0;
  let best = open(c, r) ? dist[r * nav.cols + c] : Infinity, to = null;
  for (const [dc, dr] of STEPS) {
    if (!open(c + dc, r + dr)) continue;
    if (dc && dr && !(open(c + dc, r) && open(c, r + dr))) continue; // 벽 모서리를 가로지르지 않는다
    const d = dist[(r + dr) * nav.cols + c + dc] + (dc && dr ? 0 : 0.5);
    if (d < best) { best = d; to = [c + dc, r + dr]; }
  }
  if (!to) return null;
  const dx = B.minX + to[0] * CELL - x, dy = B.minY + to[1] * CELL - y, len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

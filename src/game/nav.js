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
    if (g.bridge || isSlope(g) || g.height < low || (g.base ?? 0) > 200) continue;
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

/** 여러 층 건물(쇼핑몰): 층마다 칸 지도를 하나씩 만든다. 바닥이 없는 곳(홀)과 에스컬레이터 옆은 막힌 칸이다 */
function floorsOf(match) {
  const nav = match.nav, B = match.bounds;
  if (nav.floors) return nav.floors;
  const cols = Math.ceil((B.maxX - B.minX) / CELL) + 1, rows = Math.ceil((B.maxY - B.minY) / CELL) + 1, margin = 34;
  nav.floors = Array.from({ length: nav.levels }, (_, n) => {
    const z = n * nav.F, blocked = new Uint8Array(cols * rows).fill(n ? 1 : 0);
    const paint = (g, m, v) => {
      const c0 = Math.max(0, Math.ceil((g.x - g.w / 2 - m - B.minX) / CELL)), c1 = Math.min(cols - 1, Math.floor((g.x + g.w / 2 + m - B.minX) / CELL));
      const r0 = Math.max(0, Math.ceil((g.y - g.h / 2 - m - B.minY) / CELL)), r1 = Math.min(rows - 1, Math.floor((g.y + g.h / 2 + m - B.minY) / CELL));
      if (c1 >= c0) for (let r = r0; r <= r1; r++) blocked.fill(v, r * cols + c0, r * cols + c1 + 1);
    };
    if (n) for (const g of match.highs) if (!g.ramp && !g.hill && Math.abs(g.height - z) < 20) paint(g, 0, 0); // 딛고 설 바닥
    for (const g of match.highs) {
      if (g.bridge || g.hill) continue;
      if (g.ramp ? Math.abs((g.base ?? 0) - z) < 20 : (g.base ?? 0) < z + 180 && g.height > z + 50) paint(g, g.ramp ? 0 : margin, 1);
    }
    return { blocked, cols, rows, fields: new Map() };
  });
  return nav.floors;
}
/** 다른 층으로 가는 길: 가장 가까운 에스컬레이터의 발치까지 걸어가 그대로 오르내린다 */
function viaStairs(match, x, y, z, goal) {
  const { F, links } = match.nav, B = match.bounds, floors = floorsOf(match);
  const from = Math.max(0, Math.min(floors.length - 1, Math.round(z / F))), to = Math.max(0, Math.min(floors.length - 1, Math.round((goal.z ?? 0) / F)));
  const toward = (p) => { const dx = p[0] - x, dy = p[1] - y, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  const on = links.find((l) => Math.abs(x - l.x) < l.w / 2 && Math.abs(y - l.y) < l.h / 2 && z > l.level * F - 5 && z < (l.level + 1) * F + 5);
  if (on) return toward(to > on.level ? on.high : on.low);
  if (from === to) return fieldDir(floors[from], B, x, y, goal);
  const up = to > from, nav = floors[from];
  let best = Infinity, pick = null;
  const [mc, mr] = cellOf(nav, B, x, y);
  for (const l of links) {
    if (l.level !== (up ? from : from - 1)) continue;
    const start = up ? l.low : l.high, end = up ? l.high : l.low, [c, r] = cellOf(nav, B, ...start), steps = fieldTo(nav, r * nav.cols + c)[mr * nav.cols + mc];
    const d = (steps < 0 ? 1e5 : steps * CELL) + Math.hypot(end[0] - goal.x, end[1] - goal.y);
    if (d < best) { best = d; pick = { start, end }; }
  }
  if (!pick) return null;
  if (Math.hypot(pick.start[0] - x, pick.start[1] - y) < 80) return toward(pick.end);
  return fieldDir(nav, B, x, y, { x: pick.start[0], y: pick.start[1] }) ?? toward(pick.start);
}

/** (x, y)에서 goal까지 벽을 돌아가는 방향 [dx, dy](길이 1). 길을 모르면(벽 위에 있거나 막힘) null */
export function navDir(match, x, y, goal, z = 0) {
  if (!match.nav) return null;
  return match.nav.levels ? viaStairs(match, x, y, z ?? 0, goal) : fieldDir(gridOf(match), match.bounds, x, y, goal);
}
/** (x, y)의 바닥에서 goal까지 걸어갈 수 있는지(좀비가 들어올 자리를 고를 때) */
export function canWalk(match, x, y, goal) {
  if (!match.nav) return true;
  const nav = match.nav.levels ? floorsOf(match)[0] : gridOf(match), B = match.bounds, [c, r] = cellOf(nav, B, x, y), [gc, gr] = cellOf(nav, B, goal.x, goal.y);
  return fieldTo(nav, gr * nav.cols + gc)[r * nav.cols + c] >= 0;
}
function fieldDir(nav, B, x, y, goal) {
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

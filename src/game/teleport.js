import { cityPlan, ISLE } from './city.js';
import { RIDES, KART_GATE, DOCK } from './island.js';
import { SHOPS } from './cityblocks.js';

/**
 * 도시의 순간이동: 갈 수 있는 모든 장소. 하나뿐이거나 몇 안 되는 곳은 저마다, 여러 군데 있는 가게와 집은 이름마다 하나로 묶어
 * 고른 때에 가장 가까운 곳으로 간다(이미 그 앞이면 다음으로 가까운 곳).
 */
const PI = Math.PI;
/** 명소를 보여 주는 차례(그림 글자는 화면 쪽의 LANDMARK) */
const ORDER = ['home', 'lobby', 'mall', 'harbor', 'grandcafe', 'arboretum', 'skytower', 'hotel', 'airport', 'school', 'hospital', 'police', 'fire', 'park'];

/** 사람이 설 수 있게 벽·나무·가로등에서 떨어진 가장 가까운 자리 */
function clear(plan, x, y) {
  const near = plan.highs.filter((g) => Math.abs(g.x - x) < g.w / 2 + 700 && Math.abs(g.y - y) < g.h / 2 + 700 && (g.base ?? 0) < 160);
  const free = (a, b) => !near.some((g) => Math.abs(a - g.x) < g.w / 2 + 42 && Math.abs(b - g.y) < g.h / 2 + 42);
  for (let r = 0; r <= 600; r += 30) for (let i = 0; i < (r ? 12 : 1); i++) { const a = x + Math.cos((i * PI) / 6) * r, b = y + Math.sin((i * PI) / 6) * r; if (free(a, b)) return [a, b]; }
  return [x, y];
}

let cached = null;
/** [{ title, list: [{ id, name, emoji 또는 zone, at: [{ x, y, aim }] }] }] */
export function destinations() {
  if (cached) return cached;
  const plan = cityPlan(), put = (x, y, aim) => { const [a, b] = clear(plan, x, y); return { x: a, y: b, aim }; };
  // 명소: 같은 곳이 여럿이면 번호를 붙인다
  const marks = Object.entries(plan.landmarks).filter(([, m]) => ORDER.includes(m.zone)).sort(([, a], [, b]) => ORDER.indexOf(a.zone) - ORDER.indexOf(b.zone)), seen = {};
  const main = marks.map(([id, m]) => {
    const n = (seen[m.zone] = (seen[m.zone] ?? 0) + 1), many = marks.filter(([, q]) => q.zone === m.zone).length > 1;
    const lot = plan.lots.filter((l) => l.zone === m.zone).reduce((a, l) => (Math.hypot(l.x - m.x, l.y - m.y) < Math.hypot(a.x - m.x, a.y - m.y) ? l : a));
    return { id, name: many ? `${m.name} ${n}` : m.name, zone: m.zone, at: [put(m.x, m.y, m.zone === 'harbor' ? PI / 2 : Math.atan2(lot.y - m.y, lot.x - m.x || 0.01))] };
  });
  // 엘리베이터로 오르는 옥상 전망대
  const roof = plan.spots.filter((s) => s.kind === 'lift' && s.to.z > 1000).sort((a, b) => b.to.z - a.to.z)[0];
  if (roof) main.splice(main.findIndex((d) => d.id === 'skytower') + 1, 0, { id: 'rooftop', name: '하늘 빌딩 옥상', emoji: '🔭', at: [{ x: roof.to.x, y: roof.to.y, z: roof.to.z, aim: PI / 2 }] });
  const isle = [{ id: 'island', name: '섬 부두와 정문', emoji: '🌋', at: [put(ISLE.x, ISLE.y + DOCK.from + 150, PI / 2)] },
    ...RIDES.map((r) => { const s = plan.spots.find((q) => q.kind === 'ride' && q.ride === r.id); return { id: r.id, name: r.name, emoji: r.emoji, at: [put(s.x, s.y, Math.atan2(ISLE.y + r.y - s.y, ISLE.x + r.x - s.x))] }; }),
    { id: 'kart', name: '미니카트 경주장', emoji: '🏎️', at: [put(ISLE.x + KART_GATE.x, ISLE.y + KART_GATE.y - 60, PI / 2)] }];
  // 가게·아파트·집: 문 위 간판 앞에 선다
  const doors = new Map();
  for (const q of plan.places) if (['shops', 'apartments', 'houses'].includes(q.tpl.zone)) for (const s of q.tpl.signs) if (s.text) { const k = s.text.replace(/ 10\d동$/, ''); if (!doors.has(k)) doors.set(k, []); doors.get(k).push({ x: q.x + s.x + Math.cos(s.turn) * 80, y: q.y + s.y + Math.sin(s.turn) * 80, aim: s.turn + PI, raw: true }); }
  const group = (names, emoji) => names.filter((n) => doors.has(n)).map((n) => ({ id: n, name: n, emoji, at: doors.get(n) }));
  const flats = [...doors.keys()].filter((n) => n.endsWith('아파트')), homes = [...doors.keys()].filter((n) => n.endsWith('님네 집'));
  cached = [{ title: '주요 장소', list: main }, { title: '화산 섬 놀이공원', list: isle }, { title: '가게(가장 가까운 곳으로)', list: group(SHOPS.map((s) => s[0]), '🏪') }, { title: '아파트와 이웃집(가장 가까운 곳으로)', list: [...group(flats, '🏢'), ...group(homes, '🏡')] }];
  return cached;
}
/** 고른 장소에서 갈 자리 하나: 지금 서 있는 곳을 빼고 가장 가까운 곳 */
export function arrival(dest, p) {
  const far = (a) => Math.hypot(a.x - p.x, a.y - p.y), list = dest.at.length > 1 ? dest.at.filter((a) => far(a) > 500) : dest.at;
  const a = list.reduce((b, q) => (far(q) < far(b) ? q : b));
  if (!a.raw) return a;
  const [x, y] = clear(cityPlan(), a.x, a.y);
  return { x, y, aim: a.aim };
}

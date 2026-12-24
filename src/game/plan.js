import { VEHICLES } from './vehicles.js';

/**
 * 로비와 도시의 설계도. 벽·바닥·가구를 한 번만 적으면 부딪히는 벽(highs)과 3D 모습(boxes·props)이 함께 나온다.
 * 좌표는 경기장과 같고(x, y가 바닥, 높이는 base~top), boxes의 paint는 무늬 이름(render/paint.js), color는 단색이다.
 * detail이면 가까이 갔을 때만 그린다(건물 안의 가구).
 */
export class Plan {
  constructor() { this.boxes = []; this.highs = []; this.props = []; this.spots = []; this.signs = []; this.pools = []; this.homes = []; this.n = 0; }

  /** 막는 벽 하나(모습 없음) */
  solid(x, y, w, h, base, top, extra = {}) {
    this.highs.push({ id: `c${this.n++}`, x, y, w, h, height: top, ...(base > 0 ? { base } : {}), hidden: true, ...extra });
  }

  /** 상자 하나: look은 { paint, color, tint, glow, glass, solid(기본 true), detail, wall } */
  box(x, y, w, h, base, top, look = {}) {
    this.boxes.push({ x, y, w, h, base, top, ...look });
    if (look.solid !== false) this.solid(x, y, w, h, base, top, look.wall ? { wall: true } : {});
  }

  /** 소품: kind는 render/props.js의 이름. body [가로, 세로, 높이]를 주면 부딪힌다 */
  prop(kind, x, y, z = 0, turn = 0, opts = {}, body = null) {
    this.props.push({ kind, x, y, z, turn, ...opts });
    if (!body) return;
    const side = Math.abs(Math.sin(turn)) > 0.7;
    this.solid(x, y, side ? body[1] : body[0], side ? body[0] : body[1], z, z + body[2]);
  }

  /** 다가가서 상호작용 키를 누르는 자리 */
  spot(kind, x, y, z, label, extra = {}) { this.spots.push({ id: `${kind}${this.spots.length}`, kind, x, y, z, r: 150, label, ...extra }); }

  /** 간판: 글자 판(text, sub)이나 포스터(poster). turn은 보이는 쪽(+X가 0) */
  sign(x, y, z, w, h, turn, opts) { this.signs.push({ x, y, z, w, h, turn, ...opts }); }

  /** 위층 바닥(아래로 지나가고 머리가 부딪힌다). holes: 계단 구멍 [x0, y0, x1, y1] */
  slab(x0, y0, x1, y1, top, look, holes = []) {
    const xs = [...new Set([x0, x1, ...holes.flatMap((q) => [q[0], q[2]])])].sort((a, b) => a - b), ys = [...new Set([y0, y1, ...holes.flatMap((q) => [q[1], q[3]])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      let from = null;
      const flush = (to) => { if (from === null) return; this.floorPiece(xs[i], from, xs[i + 1], to, top, look); from = null; };
      for (let j = 0; j + 1 < ys.length; j++) {
        const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2, open = holes.some((q) => cx > q[0] && cx < q[2] && cy > q[1] && cy < q[3]);
        if (open) flush(ys[j]); else from ??= ys[j];
      }
      flush(y1);
    }
  }

  floorPiece(x0, y0, x1, y1, top, look) {
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
    this.boxes.push({ x, y, w, h, base: top - 30, top, slab: true, ...look });
    this.highs.push({ id: `c${this.n++}`, x, y, w, h, height: top, bridge: true, solid: true, hidden: true });
  }

  /** 계단(비탈): axis를 따라 dir 쪽으로 base에서 top까지 */
  stairs(x, y, w, h, base, top, axis, dir, look = {}) {
    this.boxes.push({ x, y, w, h, base, top, ramp: { axis, dir }, ...look });
    this.highs.push({ id: `c${this.n++}`, x, y, w, h, height: top, ...(base > 0 ? { base } : {}), ramp: { axis, dir }, hidden: true });
  }

  /**
   * 네 벽. doors: { side: 'n'|'s'|'e'|'w', at(벽 가운데에서 떨어진 거리), width, tall }, glass: 유리벽인 쪽 목록.
   * 북(n)은 y가 작은 쪽이다.
   */
  walls(x, y, w, h, base, top, look, { doors = [], glass = [], thick = 22, inner = null } = {}) {
    const sides = { n: [x, y - h / 2, w, 0], s: [x, y + h / 2, w, 0], w: [x - w / 2, y, h, 1], e: [x + w / 2, y, h, 1] };
    for (const [side, [cx, cy, len, vertical]] of Object.entries(sides)) {
      const style = glass.includes(side) ? { glass: true, wall: true } : { ...look, wall: true };
      const put = (from, to, b, t, s = style) => {
        if (to - from < 2 || t - b < 2) return;
        const mid = (from + to) / 2, size = to - from;
        if (vertical) this.box(cx, cy + mid, thick, size, b, t, s); else this.box(cx + mid, cy, size, thick, b, t, s);
      };
      let from = -len / 2;
      for (const d of doors.filter((q) => q.side === side).sort((a, b) => a.at - b.at)) {
        const a = d.at - d.width / 2, b = d.at + d.width / 2, tall = d.tall ?? 250;
        put(from, a, base, top);
        put(a, b, base + tall, top, { ...look, wall: true });
        from = b;
      }
      put(from, len / 2, base, top);
    }
    void inner;
  }
}

/** 세워 둔 차는 부딪히는 벽이다 */
export function parkedWalls(p) {
  for (const c of p.parked) { const v = VEHICLES[c.kind], side = Math.abs(Math.sin(c.turn)) > 0.7; p.solid(c.x, c.y, side ? v.h : v.w, side ? v.w : v.h, 0, v.height); }
}

/** 집거나 먹고 마실 수 있는 물건. food: 배고픔, drink: 목마름이 차는 만큼 */
export const ITEMS = {
  burger: { name: '햄버거', food: 45 }, pizza: { name: '피자', food: 40 }, hotdog: { name: '핫도그', food: 32 }, sandwich: { name: '샌드위치', food: 34 }, ramen: { name: '라면', food: 42, drink: 8 },
  sushi: { name: '초밥', food: 30 }, fish: { name: '생선구이', food: 38 }, apple: { name: '사과', food: 16, drink: 8 }, banana: { name: '바나나', food: 18 }, bread: { name: '빵', food: 24 }, donut: { name: '도넛', food: 20 }, cake: { name: '케이크', food: 28 }, icecream: { name: '아이스크림', food: 14, drink: 8 },
  water: { name: '물', drink: 50 }, cola: { name: '콜라', drink: 34 }, juice: { name: '주스', drink: 40 }, milk: { name: '우유', drink: 36, food: 6 }, coffee: { name: '커피', drink: 26 }, bubbletea: { name: '버블티', drink: 34, food: 8 },
  teddy: { name: '곰 인형' }, ball: { name: '축구공' }, flowers: { name: '꽃다발' }, book: { name: '책' }, balloon: { name: '풍선' }, guitar: { name: '기타' }, gift: { name: '선물 상자' }, umbrella: { name: '우산' }, robot: { name: '장난감 로봇' }, hat: { name: '밀짚모자' },
};
export const FOODS = Object.keys(ITEMS).filter((id) => ITEMS[id].food >= 14);
export const DRINKS = Object.keys(ITEMS).filter((id) => ITEMS[id].drink > 20);
export const GOODS = Object.keys(ITEMS).filter((id) => !ITEMS[id].food && !ITEMS[id].drink);

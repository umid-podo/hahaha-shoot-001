import { moveFromDrag, lookFromDrag } from './pointer.js';

/**
 * 조작키를 숨긴 화면에서 손가락으로 하는 조작. 게임 화면의 왼쪽 절반을 밀면 이동, 오른쪽 절반을 밀면 고개 돌리기와 발사.
 * 손을 댄 자리가 스틱의 가운데가 된다. 두 사람이 하면 화면을 반으로 나눠 각자 자기 쪽 절반을 같은 방법으로 쓴다.
 */
const RADIUS = 60;        // 스틱을 끝까지 민 것으로 보는 거리(px)
const TAP_MS = 250;       // 이보다 짧게, TAP_PX보다 적게 움직이면 톡 누른 것
const TAP_PX = 10;

/** 화면 가로 위치(0~1)가 몇 번째 사람의 어느 스틱인지 */
export function touchZone(x, people) {
  const n = Math.max(1, people);
  const at = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
  return { person: at, stick: x * n - at < 0.5 ? 'move' : 'aim' };
}

/** getFrames(): 조작키를 숨긴 채 경기 중이면 사람마다의 입력 칸 목록, 아니면 null. onTap(frame)은 오른쪽 절반을 톡 눌렀을 때 */
export function attachScreenTouch(element, getFrames, onTap) {
  const held = new Map(); // pointerId → { frame, stick, x, y, t, moved }
  const release = ({ frame, stick }) => {
    if (stick === 'move') { frame.touchFwd = 0; frame.touchSide = 0; }
    else { frame.touchTurn = 0; frame.touchLook = 0; frame.aiming = false; }
  };
  element.addEventListener('pointerdown', (e) => {
    const frames = e.pointerType !== 'mouse' && getFrames();
    if (!frames?.length) return;
    const box = element.getBoundingClientRect();
    const { person, stick } = touchZone((e.clientX - box.left) / box.width, frames.length);
    const frame = frames[person];
    if ([...held.values()].some((h) => h.frame === frame && h.stick === stick)) return;
    held.set(e.pointerId, { frame, stick, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 });
    element.setPointerCapture(e.pointerId);
  });
  element.addEventListener('pointermove', (e) => {
    const h = held.get(e.pointerId);
    if (!h) return;
    const dx = e.clientX - h.x, dy = e.clientY - h.y;
    h.moved = Math.max(h.moved, Math.hypot(dx, dy));
    if (h.stick === 'move') {
      const m = moveFromDrag(dx, dy, RADIUS);
      h.frame.touchFwd = m.fwd; h.frame.touchSide = m.side;
      return;
    }
    const r = lookFromDrag(dx, dy, RADIUS);
    h.frame.touchTurn = r.turn; h.frame.touchLook = r.look;
    if (r.armed && !h.frame.aiming) h.frame.firePress = true;
    h.frame.aiming = r.armed;
  });
  const end = (e) => {
    const h = held.get(e.pointerId);
    if (!h) return;
    held.delete(e.pointerId);
    release(h);
    if (e.type === 'pointerup' && h.stick === 'aim' && h.moved < TAP_PX && e.timeStamp - h.t < TAP_MS && getFrames()) onTap(h.frame);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, end);
  return { cancelAll() { for (const h of held.values()) release(h); held.clear(); } };
}

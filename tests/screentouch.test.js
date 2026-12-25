import test from 'node:test';
import assert from 'node:assert/strict';
import { attachScreenTouch, touchZone } from '../src/input/screentouch.js';

/** 가로 800 화면인 척하는 요소 */
function pad(frames) {
  const on = {};
  const taps = [];
  const el = { addEventListener: (type, f) => { (on[type] ??= []).push(f); }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, width: 800 }) };
  const touch = attachScreenTouch(el, () => frames, (f) => taps.push(f));
  return { touch, taps, fire: (type, x, y, t = 0, pointerId = 1, pointerType = 'touch') => { for (const f of on[type]) f({ type, pointerId, pointerType, clientX: x, clientY: y, timeStamp: t }); } };
}

test('화면 터치: 한 사람이면 왼쪽 이동·오른쪽 시선, 두 사람이면 자기 쪽 절반을 나눠 쓴다', () => {
  assert.deepEqual([0.1, 0.9].map((x) => touchZone(x, 1)), [{ person: 0, stick: 'move' }, { person: 0, stick: 'aim' }]);
  assert.deepEqual([0.1, 0.4, 0.6, 1].map((x) => touchZone(x, 2)), [{ person: 0, stick: 'move' }, { person: 0, stick: 'aim' }, { person: 1, stick: 'move' }, { person: 1, stick: 'aim' }]);
});

test('화면 터치: 밀면 움직이고 쏘며, 떼거나 멈추면 그만둔다', () => {
  const f = {}, p = pad([f]);
  p.fire('pointerdown', 100, 300, 0, 1); p.fire('pointermove', 100, 240, 20, 1);
  assert.ok(f.touchFwd > 0.9 && Math.abs(f.touchSide) < 0.01);
  p.fire('pointerdown', 600, 300, 0, 2); p.fire('pointermove', 660, 300, 20, 2);
  assert.ok(f.touchTurn > 0.9 && f.aiming && f.firePress);
  p.fire('pointerup', 660, 300, 400, 2);
  assert.ok(!f.aiming && f.touchTurn === 0 && f.touchFwd > 0.9, '다른 손가락은 그대로');
  p.touch.cancelAll();
  assert.equal(f.touchFwd, 0);
  assert.equal(p.taps.length, 0);
  p.fire('pointerdown', 600, 300, 1000, 3); p.fire('pointerup', 602, 300, 1100, 3);
  assert.deepEqual(p.taps, [f], '오른쪽을 톡 누르기');
});

test('화면 터치: 마우스와 조작키가 보일 때는 아무 일도 하지 않는다', () => {
  const f = {}, p = pad([f]), off = pad(null);
  p.fire('pointerdown', 100, 300, 0, 1, 'mouse'); p.fire('pointermove', 100, 200, 0, 1, 'mouse');
  off.fire('pointerdown', 100, 300); off.fire('pointermove', 100, 200);
  assert.deepEqual(f, {});
});

// 1인칭 3D 키보드 조작. forward/back은 앞뒤, left/right는 옆걸음, turnLeft/turnRight는 고개 돌리기(마우스로도 돌린다),
// lookUp/lookDown은 위·아래 보기, reload는 수동 장전, jump는 점프(꾹 누를수록 높이), fire는 발사(누르고 있으면 연사), swap은 주무기 ↔ 보조무기 전환, item은 수류탄 던지기, evade는 슬라이딩(땅에서만), ads는 조준(줌인·카타나 반사·총검 돌진·얼음광선).
export const KEYMAP = {
  P1: {
    forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', turnLeft: 'KeyZ', turnRight: 'KeyC',
    fire: 'KeyF', swap: 'KeyE', item: 'KeyQ', jump: 'Space', evade: 'ShiftLeft', ads: 'KeyX', reload: 'KeyR', lookUp: 'KeyG', lookDown: 'KeyV',
    slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4',
  },
  P2: {
    forward: 'ArrowUp', back: 'ArrowDown', left: 'Comma', right: 'Period', turnLeft: 'ArrowLeft', turnRight: 'ArrowRight',
    fire: 'Enter', swap: 'ShiftRight', item: 'Slash', jump: 'ControlRight', evade: 'KeyM', ads: 'KeyN', reload: 'KeyB', lookUp: 'PageUp', lookDown: 'PageDown',
    slot1: 'Numpad1', slot2: 'Numpad2', slot3: 'Numpad3', slot4: 'Numpad4',
  },
};
const FIRE_HINT = '누르고 있으면 연사(권총·리볼버·저격총·RPG·점사소총은 쏠 때마다 다시 누르기)';
const AIM_HINT = '조준(줌인 · 카타나는 총알 반사 · 총검은 돌진 · 창은 던질 자세 · 산탄총은 탄이 가로로 모임 · 만년서리는 얼음광선 · 리볼버는 줌인 중 연사)';
export const KEY_LABELS = {
  P1: `W/S 앞뒤 · A/D 옆걸음 · 마우스(화면을 눌러 잠금) 또는 Z/C 고개 돌리기 · 마우스 위아래 또는 G/V 위·아래 보기 · F·왼쪽 클릭 ${FIRE_HINT} · E·휠 무기 전환(주무기→보조무기 1·2·3) · 1~4 무기 칸 바로 고르기 · 오른쪽 클릭·X ${AIM_HINT} · R 장전(벽에 박힌 창 뽑기도) · Q 수류탄 · Space 점프(꾹 누를수록 높이·멀리) · 왼쪽 Shift·휠 클릭 슬라이딩(땅에서만, 쿨타임 1초)`,
  P2: `↑/↓ 앞뒤 · ←/→ 고개 돌리기 · ,/. 옆걸음 · PageUp/PageDown 위·아래 보기 · Enter ${FIRE_HINT} · 오른쪽 Shift 무기 전환 · 숫자패드 1~4 무기 칸 · N ${AIM_HINT} · B 장전(벽에 박힌 창 뽑기도) · / 수류탄 · 오른쪽 Ctrl 점프(꾹 누를수록 높이·멀리) · M 슬라이딩(땅에서만, 쿨타임 1초)`,
};
/** 혼자 하면(사람 플레이어 1명) P1은 P2 키(방향키 등)로도 조작한다. */
export const SOLO_LABEL = '혼자 할 때는 방향키·Enter 등 P2 키로도 조작할 수 있습니다.';

const held = new Set();
const gameCodes = new Set(Object.values(KEYMAP).flatMap((map) => Object.values(map)));
/** 이 키를 누른 사람: 그 키의 자리(P1·P2)가 경기에 없으면(혼자 하면) 사람 플레이어 하나에게 */
function ownerOf(code, inputs, action) {
  const id = Object.keys(KEYMAP).find((pid) => KEYMAP[pid][action] === code);
  if (!id) return null;
  if (inputs[id]) return inputs[id];
  const ids = Object.keys(inputs);
  return ids.length === 1 ? inputs[ids[0]] : null;
}

export function clearKeys() { held.clear(); }

/** getInputs()는 경기 입력을 받는 동안에만 사람 플레이어의 입력 프레임을, 그 외에는 null을 돌려준다. */
export function attachKeyboard(getInputs, onEscape) {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { onEscape(); return; }
    const inputs = getInputs();
    if (!inputs || !gameCodes.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    const swapper = ownerOf(e.code, inputs, 'swap');
    if (swapper) swapper.swap = true;
    const jumper = ownerOf(e.code, inputs, 'jump');
    if (jumper) jumper.jump = true;
    const evader = ownerOf(e.code, inputs, 'evade');
    if (evader) evader.evade = true;
    const thrower = ownerOf(e.code, inputs, 'item');
    if (thrower) thrower.item = true;
    const loader = ownerOf(e.code, inputs, 'reload');
    if (loader) loader.reload = true;
    const shooter = ownerOf(e.code, inputs, 'fire');
    if (shooter) { shooter.aiming = true; shooter.firePress = true; }
    // 1~4: 주무기·보조무기 1~3 칸을 바로 고른다
    ['primary', 'secondary', 'secondary2', 'secondary3'].forEach((slot, i) => {
      const picker = ownerOf(e.code, inputs, `slot${i + 1}`);
      if (picker) picker.select = slot;
    });
  });
  window.addEventListener('keyup', (e) => {
    const inputs = getInputs();
    if (!inputs || !held.delete(e.code)) return;
    const shooter = ownerOf(e.code, inputs, 'fire');
    if (shooter) shooter.aiming = false;
  });
}

const axis = (plus, minus) => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0);

/**
 * 매 틱 호출. 키로 누른 앞뒤·옆걸음·고개 돌리기를 입력 프레임(fwd·side·turn)에 넣는다(터치 스틱 몫은 input/view.js에서 더한다).
 * 혼자 하면 P1은 P2 키로도 움직인다.
 */
export function applyKeyboard(inputs, players) {
  const solo = players.length === 1;
  for (const p of players) {
    const frame = inputs[p.id];
    const maps = solo ? [KEYMAP.P1, KEYMAP.P2] : [KEYMAP[p.id]].filter(Boolean);
    frame.fwd = 0; frame.side = 0; frame.turn = 0; frame.look = 0; frame.jumpHeld = false; frame.descendHeld = false; frame.itemHeld = false; frame.keyAds = false;
    for (const map of maps) {
      frame.fwd += axis(map.forward, map.back);
      frame.side += axis(map.right, map.left);
      frame.turn += axis(map.turnRight, map.turnLeft);
      frame.look += axis(map.lookUp, map.lookDown);
      if (held.has(map.jump)) frame.jumpHeld = true;
      if (held.has(map.evade)) frame.descendHeld = true; // 강습 건쉽: 회피키로 고도 내리기
      if (held.has(map.ads)) frame.keyAds = true;
      if (held.has(map.item)) frame.itemHeld = true; // 강습 건쉽 게틀링: 아이템키를 누르고 있는 동안 연사
    }
  }
}

/** 여러 화면에서 쓰는 작은 DOM 조각 */
import { modStore, legendFor, needsUnlock } from '../game/mods.js';
import { UNLOCK_PRICE } from '../game/config.js';

/** 초 표시: 소수 둘째 자리까지(0.333… → 0.33) */
const sec = (v) => +Number(v).toFixed(2);

export function weaponInfo(w) {
  const text = weaponText(w);
  if (w.battery || w.instakill || w.heal) return text;
  // 총알 수: 다 쓰면 그 판에는 못 쓴다
  return w.mag > 0 && w.total > 0 ? `${text} · 총알 ${w.mag === w.total ? `한 판에 ${w.total}개` : `${w.mag}발(한 판 ${w.total}발)`}` : text;
}

function weaponText(w) {
  const every = `${sec(w.interval)}초마다`;
  if (w.battery) return `${every} ${w.burst}점사 레이저 탄 · 한 발 ${w.damage} · 배터리 ${w.battery.shots}발, 쉬면 ${w.battery.recharge}초 뒤 완충`;
  if (w.heat) return `${every} ${w.damage} · ${w.heat.max}초 연사하면 과열 ${w.heat.cooldown}초`;
  if (w.heal) return `전설 · 경기마다 ${w.uses}번 · 팔에 붕대를 감아(${w.heal.time}초) 체력 ${w.heal.amount} 회복`;
  if (w.warp) return '전설 · 누른 뒤 떼면 포물선으로 던져 떨어진 자리로 순간이동';
  if (w.field) return `누른 뒤 떼면 전기충격기를 포물선으로 발사 · 떨어진 곳에 반경 ${w.field.radius} 전기가 퍼짐 · 닿으면 ${w.field.freeze}초 못 움직임`;
  if (w.scoped && w.burst > 1) return `누른 뒤 떼면 유탄 ${w.burst}발 · 한 발 ${w.damage}(주변 폭발 ${w.splash.damage}) · 쿨타임 ${sec(w.interval)}초`;
  if (w.fire) return `누른 뒤 떼면 포물선으로 던짐 · 터지면 바닥에 반경 ${w.fire.radius} 불길이 ${w.fire.life}초 남아 초당 ${w.fire.dps} 피해`;
  if (w.flash) return `누른 뒤 떼면 섬광탄이 곡선으로 날아가 터짐 · 반경 ${w.flash.radius} 안에서 보면 최대 ${w.flash.blind}초 눈이 멂`;
  if (w.smoke) return `누른 뒤 떼면 던짐 · 떨어진 자리에 반경 ${w.smoke.radius} 연기가 ${w.smoke.life}초 · 연기 너머는 보이지 않고 AI도 겨누지 못함`;
  if (w.turret) return `누르면 바로 앞에 자동 포탑을 세움 · 체력 ${w.turret.hp} · 다가온 적을 알아서 쏨`;
  if (w.thrust) return `빠르게 ${w.burst}번 찌르기 · 한 번 ${w.damage}, 사거리가 긺 · 조준키를 누른 채 발사하면 던져서 벽·바닥에 박힘 · 바닥의 창은 다가가면, 벽의 창은 장전키로 주움 · 벽에 박힌 창 위에는 우리 편만 올라섬`;
  if (w.thrown) return `아이템 버튼으로 던짐 · 반경 ${w.splash.radius} 폭발 ${w.splash.damage} · 쿨타임 ${sec(w.interval)}초`;
  if (w.instakill) {
    const aim = w.homing >= 180 ? '반드시 맞아' : `최대 ${w.homing}도 휘어 맞으면`;
    const hurt = w.damage >= 9999 ? '즉사' : `${w.damage} 피해`;
    return `전투 시작 ${w.readyAfter}초 뒤부터 · 쏘면 거대한 레이저가 ${aim} ${hurt} · 쿨타임 ${sec(w.interval)}초`;
  }
  if (w.grapple) return `줄 달린 갈고리를 쏘아 맞은 자리로 빠르게 날아감 · 쿨타임 ${sec(w.interval)}초`;
  if (w.bayonet) return `총 모드는 흔들림 없는 한 발 ${w.damage}, 맞히면 칼 모드(베기 ${w.damage}), 칼이 맞으면 다시 총 모드 · 조준키로 돌진(공중에서도, 쿨타임 ${w.lunge.cooldown}초)`;
  if (w.beam) return `전설 · 빠른 ${w.burst}점사 한 발 ${w.damage} · 맞으면 ${w.slow.time}초 동안 이동 속도 ${Math.round((1 - w.slow.factor) * 100)}% 감소 · 조준키로 얼음광선(${w.beam.freeze}초 못 움직임, 쿨타임 ${w.beam.cooldown}초)`;
  if (w.lightStrike) {
    const base = w.burst > 1 ? `${every} ${w.burst}점사` : every;
    return `빛의 무기 · ${base} 한 발 ${w.damage} · 닿은 자리에 노란 마법진 → ${w.lightStrike.delay}초 뒤 하늘에서 레이저 ${w.lightStrike.damage}`;
  }
  if (w.charge) return `꾹 누르면 총열을 돌려 충전, 떼면 모은 만큼(최대 ${w.charge.rounds}발) 쏟아냄 · 한 발 ${w.damage}`;
  if (w.headshotKill) return `누를 때마다 한 발 ${w.damage} · 조준키로 ${w.zoom}배 스코프 · 헤드샷이면 즉사 · ${w.note}`;
  if (w.fan) return `누를 때마다 한 발 ${w.damage} · 조준한 채 누르고 있으면 남은 총알을 빠르게 연사 · 총알을 하나씩 장전`;
  if (w.falloff) return `누를 때마다 ${w.burst}점사 · 한 발 ${w.damage}${w.falloff.min === 1 ? '' : `, 가까우면 ${w.falloff.min}배`}, 멀면 ${w.falloff.max}배`;
  if (w.semi) return `누를 때마다 한 발 ${w.damage}${w.splash ? ` · 폭발 범위 ${w.splash.damage}` : ''}${w.interval >= 1 ? ` · 다음 발까지 ${sec(w.interval)}초` : ''}`;
  if (w.guardBreak) return `옆으로 눕혀 쏘는 ${w.burst}점사 · 한 발 ${w.damage} · 방패의 방어와 카타나의 반사를 무시`;
  if (w.recoil) return `누르고 있으면 계속 연사 · ${every} ${w.damage} · 탄퍼짐·반동이 심함`;
  if (w.id === 'uzi') return `누르고 있으면 연사 · ${every} ${w.damage} · 기관단총보다 느리지만 정확함`;
  if (w.shellReload) return `${w.pellets}발 산탄, 그중 ${w.exact}발은 늘 조준점에 · 한 발 ${w.damage} · 조준하면 가로 한 줄로 모임 · 장전 중에도 넣은 만큼 바로 쏠 수 있음`;
  if (w.rage) return `누르고 있으면 매우 빠르게 연사 · ${every} ${w.damage} · 장전은 느리지만 수동 장전하면 ${w.rage.time}초 동안 공격력 ${Math.round(w.rage.bonus * 100)}% 증가`;
  if (w.pellets && w.trigger !== 'release') return `누르고 있으면 ${every} 펌프질하며 ${w.pellets}발 산탄 · 한 발 ${w.damage}`;
  if (w.flame) return `불꽃을 넓게 뿜음(중간 사거리) · ${every} ${w.damage}`;
  if (w.wave) return `초승달 검기 ${w.burst}개를 번갈아 날림 · 한 발 ${w.damage} · 범위가 넓고 적을 꿰뚫음`;
  if (w.energy && w.alternate) return `푸른 에너지 볼트를 엄청난 연사로 · 한 발 ${w.damage} · 탄속 매우 빠름`;
  if (w.energy) return `푸른 에너지 볼트 · ${every} ${w.damage} · 탄속 매우 빠름 · 엄폐물·벽에 ${w.bounces}번 튕김`;
  if (w.slash) return `누른 뒤 떼면 앞을 가로로 크게 벰 · ${w.slash.arc}도 부채꼴, 거리 ${w.slash.range} 안의 적 모두 ${w.damage}`
    + (w.reflect ? ` · 조준키로 ${w.reflect.time}초 동안 총알 반사(쿨타임 ${w.reflect.cooldown}초)` : '');
  if (w.shield) return `누르면 앞에 방패를 세움 · ${w.shield.time}초 동안 앞에서 오는 공격 피해 ${w.shield.hp}까지 막음`;
  if (w.dash) return `누른 뒤 떼면 매우 빠르게 돌진 · 닿으면 ${w.damage}`;
  if (w.pellets) return `누른 뒤 떼면 부채꼴로 ${w.pellets}발 · 한 발 ${w.damage}`;
  const splash = w.splash ? ` · 폭발 범위 ${w.splash.damage}` : '', note = w.note ? ` · ${w.note}` : '';
  if (w.trigger === 'release') return `누른 뒤 떼면 발사 · 쿨타임 ${sec(w.interval)}초 · 한 발 ${w.damage}${splash}${note}`;
  const shots = w.burst > 1 ? `${w.burst}점사 ` : '';
  return `${every} ${shots}· 한 발 ${w.damage}${splash}`;
}

/** 그림이 있는 무기 */
const WEAPON_ICON = {
  crossbow: 'assets/weapons/crossbow.webp',
  bayonet: 'assets/weapons/bayonet.webp',
  // 전설 무기: 사용자가 준 디자인 그림
  energyrifle: 'assets/weapons/energy-rifle.jpg',
  energydual: 'assets/weapons/energy-dual.jpg',
  frostburst: 'assets/weapons/frostburst.webp',
  uzi: 'assets/weapons/uzi.webp',
  spray: 'assets/weapons/spray.webp',
  grappler: 'assets/weapons/grappler.webp',
  twinkatana: 'assets/weapons/twin-katana.svg',
  grenadelauncher: 'assets/weapons/grenade-launcher.svg',
  stunlauncher: 'assets/weapons/stun-launcher.svg',
};
export const weaponIcon = (id) => WEAPON_ICON[id] ?? null;

/** 무기 선택 버튼 안의 내용: [그림], 이름, 설명 */
export function weaponLabel(w) {
  const nodes = [];
  if (WEAPON_ICON[w.id]) {
    const img = document.createElement('img');
    img.className = 'weapon-icon';
    img.src = WEAPON_ICON[w.id];
    img.alt = '';
    nodes.push(img);
  }
  const name = document.createElement('span');
  name.textContent = w.legendary ? `★ ${w.name}` : w.name;
  const info = document.createElement('small');
  info.textContent = weaponInfo(w);
  nodes.push(name, info);
  return nodes;
}

// 숨겨진 캐릭터·무기를 부르는 연타: 앞 누름과 이 시간(ms) 안에 다시 누르면 '빠른 연타'로 센다
const FAST_TAP_MS = 400;

/**
 * 숨겨진 항목이 딸린 선택 버튼. 빠르게 unlockTaps번(기본 3번) 누르면 버튼이 그 숨겨진 항목으로 바뀌고,
 * 숨겨진 항목이 된 버튼을 (연타가 아니게) 한 번 누르면 원래 항목으로 돌아온다.
 * label(item)은 버튼 내용, onPick(item)은 누를 때마다 지금 보이는 항목으로 부른다.
 */
export function secretChoiceButton(base, secrets, currentId, label, onPick) {
  let shown = secrets.find((h) => h.id === currentId) ?? base;
  let count = 0, lastTap = -Infinity;
  const btn = choiceButton(label(shown), currentId === shown.id, () => {
    if (secrets.length) {
      const now = performance.now();
      count = now - lastTap < FAST_TAP_MS ? count + 1 : 1;
      lastTap = now;
      const unlocked = secrets.find((h) => (h.unlockTaps ?? 3) === count);
      if (unlocked) shown = unlocked;
      else if (count === 1 && shown !== base) shown = base;
      btn.replaceChildren(...label(shown));
      btn.classList.toggle('secret', shown !== base);
    }
    onPick(shown);
  });
  btn.classList.toggle('secret', shown !== base);
  return btn;
}

/**
 * ids의 무기마다 선택 버튼. 전설 무기(상점 구매·뽑기)는 얻은 뒤에만 고를 수 있고,
 * 아직 없으면 자물쇠 버튼(누를 수 없음, 상점 가격·뽑기 안내)으로 보인다.
 * 해금 무기(전설이 아닌 모든 주무기)는 처음엔 자물쇠 버튼이고, 누른 뒤 한 번 더 누르면 10코인을 내고 해금해 바로 고른다.
 */
export function weaponButtons(WEAPONS, ids, currentId, onPick) {
  const store = modStore();
  const make = (id) => {
    const w = WEAPONS[id];
    // 해금하면 그 자리를 고를 수 있는 버튼으로 바꿔 끼우고 바로 고른다
    if (needsUnlock(id) && !store.ownsWeapon(id)) return unlockButton(w, (old) => {
      const fresh = make(id);
      old.replaceWith(fresh);
      fresh.click();
    });
    if (w.legendary && !store.ownsWeapon(id)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice legendary locked';
      btn.disabled = true;
      const name = document.createElement('span');
      name.textContent = `🔒 ${w.name}`;
      const info = document.createElement('small');
      const g = legendFor(id);
      info.textContent = g?.kind === 'gacha' ? '전설 무기 · 총기 개조 → 랜덤 뽑기에서 0.3% 확률' : `전설 무기 · 총기 개조 → 상점에서 ${g?.price ?? 150}코인`;
      if (WEAPON_ICON[id]) {
        const img = document.createElement('img');
        img.className = 'weapon-icon';
        img.src = WEAPON_ICON[id];
        img.alt = '';
        btn.append(img);
      }
      btn.append(name, info);
      return btn;
    }
    const btn = choiceButton(weaponLabel(w), currentId === id, () => onPick(id));
    if (w.legendary) btn.classList.add('legendary');
    if (w.light) btn.classList.add('light');
    return btn;
  };
  return ids.map(make);
}

/**
 * 해금 버튼: 처음 누르면 '한 번 더 누르면 10코인으로 해금'으로 바뀌고, 다시 누르면 코인을 내고 onUnlocked()를 부른다.
 * 코인이 모자라면 안내만 한다.
 */
function unlockButton(w, onUnlocked) {
  const store = modStore();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'choice locked unlock';
  const name = document.createElement('span');
  name.textContent = `🔒 ${w.name}`;
  const info = document.createElement('small');
  const idle = () => { info.textContent = `🪙${UNLOCK_PRICE}코인으로 해금 · ${weaponInfo(w)}`; btn.classList.remove('confirm'); };
  idle();
  let armed = false;
  btn.addEventListener('click', () => {
    if (!store.canUnlock(w.id)) {
      info.textContent = `코인이 모자라요(${store.coins}/${UNLOCK_PRICE}) · 스토리 모드 스테이지를 깨면 코인을 받아요`;
      return;
    }
    if (!armed) {
      armed = true;
      btn.classList.add('confirm');
      info.textContent = `한 번 더 누르면 🪙${UNLOCK_PRICE}코인을 내고 해금(지금 ${store.coins}코인)`;
      setTimeout(() => { armed = false; if (btn.isConnected) idle(); }, 4000);
      return;
    }
    if (store.unlockWeapon(w.id)) onUnlocked(btn);
  });
  if (WEAPON_ICON[w.id]) {
    const img = document.createElement('img');
    img.className = 'weapon-icon';
    img.src = WEAPON_ICON[w.id];
    img.alt = '';
    btn.append(img);
  }
  btn.append(name, info);
  return btn;
}

export function choiceButton(label, pressed, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'choice';
  btn.setAttribute('aria-pressed', String(pressed));
  btn.addEventListener('click', () => {
    for (const b of btn.parentElement.children) b.setAttribute('aria-pressed', String(b === btn));
    onClick();
  });
  if (typeof label === 'string') btn.textContent = label; else btn.append(...label);
  return btn;
}

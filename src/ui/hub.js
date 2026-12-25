import { WEAPONS, MAPS, PRIMARY_IDS, SECONDARY_IDS, CHARACTERS } from '../game/config.js';
import { modStore, SLOT, GRADE, MOD_WEAPONS, canMount } from '../game/mods.js';
import { ARMORIES, ARMORY_SLOTS, ALL_WEAPONS, POSTERS, RANGE_GUNS } from '../game/lobby.js';
import { ENDLESS_MAPS } from '../game/story.js';
import { ZOMBIE_MAPS } from '../game/zombie.js';
import { destinations, arrival } from '../game/teleport.js';
import { LANDMARK } from '../render/modehud.js';
import { choiceButton, weaponIcon } from './widgets.js';

/**
 * 로비·도시에서 열리는 창: 석상(모드·맵), 무기고(장비와 보관함), 대화, 대결 신청, 잠시 멈춤.
 * 창이 열려 있는 동안 게임은 멈춘다. 무엇을 할지는 handlers가 정한다.
 */
const $ = (selector) => document.querySelector(selector);
function el(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(text, onClick, className = '') {
  const b = el('button', className, text);
  b.type = 'button'; b.addEventListener('click', onClick);
  return b;
}
const labelled = (name, info) => [el('span', '', name), ...(info ? [el('small', '', info)] : [])];
/** 고른 맵이 쓰이는 모드 */
const MAP_MODES = { versus: Object.values(MAPS), free: Object.values(MAPS), endless: ENDLESS_MAPS, zombie: ZOMBIE_MAPS };
const MODE_INFO = {
  versus: '화면을 나눠 두 사람이 맞붙어요', free: 'AI 한 명과 1:1', story: '옥상부터 대교까지 다섯 스테이지', endless: '맵을 골라 끝없이 버텨요', zombie: '1~4명, 맵을 골라 버텨요 · 웨이브마다 3마리씩 늘어나요',
  ranked: '탱크 쟁탈전·모함 점령전·단검 배틀', training: '1·2·3·4로 맞받아치기 연습', city: '집·쇼핑몰·자동차가 있는 도시로',
};
/** 길 안내로 고를 수 있는 명소 */
const GUIDES = { home: '우리 집', lobby: '로비', mall: '쇼핑몰', harbor: '항구', island: '화산 섬 놀이공원', arboretum: '수목원', grandcafe: '대형 카페', school: '학교', skytower: '대형 빌딩', airport: '공항', hotel: '호텔', police: '경찰서', fire: '소방서', hospital: '병원', park: '공원' };

export function createHubPanels({ show, slotItem, handlers }) {
  const title = $('#hub-title'), body = $('#hub-body'), row = $('#hub-row'), card = $('#screen-hub .card');
  let onClose = handlers.onResume;
  function open(name, nodes, buttons, { wide = false, close = handlers.onResume, closeText = '닫기' } = {}) {
    title.textContent = name; body.replaceChildren(...nodes); card.classList.toggle('wide', wide);
    const x = button(closeText, () => onClose()); x.dataset.padCancel = '';
    onClose = close; row.replaceChildren(...buttons, x);
    show('hub');
    $('#screen-hub').scrollTop = 0;
  }
  document.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !$('#screen-hub').hidden && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); onClose(); } }, { capture: true });

  /** 석상: 모드와 맵 */
  function statue(state) {
    const maps = el('div', 'choices maps hub-maps'), mapTitle = el('div', 'field-label', '맵');
    const sync = () => {
      const list = MAP_MODES[state.mode];
      maps.hidden = mapTitle.hidden = !list;
      if (list) { const now = { endless: 'endlessMap', zombie: 'zombieMap' }[state.mode] ?? 'map'; maps.replaceChildren(...list.map((m) => choiceButton(labelled(m.name, m.info), state[now] === m.id, () => { state[now] = m.id; }))); }
      start.textContent = state.mode === 'city' ? '도시로 나가기' : '바로 시작'; setup.hidden = ['city', 'training'].includes(state.mode);
    };
    const start = button('', () => handlers.onStart(state), 'primary'), setup = button('캐릭터·무기 고르고 시작', () => handlers.onSetup(state));
    const modes = el('div', 'choices hub-modes');
    modes.append(...POSTERS.map((q) => choiceButton(labelled(q.title, MODE_INFO[q.mode]), state.mode === q.mode, () => { state.mode = q.mode; sync(); if (!maps.hidden) mapTitle.scrollIntoView({ block: 'start' }); })));
    sync();
    open('모드와 맵 고르기', [el('div', 'field-label', '모드'), modes, mapTitle, maps], [start, setup], { wide: true });
  }

  /** 무기고: 왼쪽은 보관함(내가 산 무기·파츠 넣기), 아래는 이번에 들 장비 */
  function armory(index, loadout, stores, onPick) {
    const store = modStore(), shelf = stores[index], grid = el('div', 'armory-grid'), tray = el('div', 'armory-tray'), info = el('p', 'hint', '');
    const picked = el('div', 'armory-now');
    const nameOf = (it) => (it.weapon ? WEAPONS[it.weapon].name : it.part.name);
    const iconOf = (it) => { const src = it.weapon && weaponIcon(it.weapon); if (src) { const img = el('img'); img.src = src; img.alt = ''; return img; } return el('b', 'armory-icon', it.weapon ? '🔫' : SLOT[it.part.slot].icon); };
    const same = (a, b) => (a.weapon ? a.weapon === b.weapon : a.part?.id === b.part?.id);
    let tab = 'weapon';
    const say = (text) => { info.textContent = text; };
    /** 그 무기를 들 수 있는 칸: 해금한 주무기, 쓸 수 있는 보조무기(권총·리볼버는 둘 다 될 수 있다) */
    const roles = (id) => [...(store.ownsPrimary(id) ? ['weapon'] : []), ...(store.ownsSecondary(id) ? ['secondary'] : [])];
    function use(it, role) {
      if (it.weapon) {
        if (!roles(it.weapon).includes(role)) return;
        if (role === 'weapon') onPick('weapon', it.weapon);
        else { const list = [it.weapon, ...(loadout.P1.secondaries ?? [loadout.P1.secondary]).filter((id) => id !== it.weapon)].slice(0, 3); onPick('secondaries', list); onPick('secondary', list[0]); }
        say(`${nameOf(it)}을(를) ${role === 'weapon' ? '주무기' : '보조무기'}로 들었어요.`);
      } else {
        const list = Object.keys(MOD_WEAPONS).filter((w) => canMount(w, it.part.slot)), w = list.includes(loadout.P1.weapon) ? loadout.P1.weapon : null;
        if (w) { store.equip(w, it.part.id); say(`${WEAPONS[w].name}에 ${nameOf(it)}을(를) 달았어요.`); } else say(`지금 든 ${WEAPONS[loadout.P1.weapon].name}에는 달 수 없는 파츠예요.`);
      }
      render();
    }
    function render() {
      grid.replaceChildren(...Array.from({ length: ARMORY_SLOTS }, (_, i) => {
        const it = shelf[i], cell = el('div', `armory-cell${it ? ' full' : ''}`);
        if (!it) { cell.append(el('small', '', '빈 칸')); return cell; }
        const can = it.weapon ? roles(it.weapon) : [];
        cell.classList.toggle('locked', !!it.weapon && !can.length);
        if (it.part) cell.style.setProperty('--grade', GRADE[it.part.grade].color);
        cell.append(iconOf(it), el('span', '', nameOf(it)), ...(it.part ? [button('달기', () => use(it), 'small')] : can.length ? can.map((r) => button(r === 'weapon' ? '주무기로 들기' : '보조무기로 들기', () => use(it, r), 'small')) : [el('small', '', '🔒 전시용 · 해금하면 쓸 수 있어요')]), button('빼기', () => { shelf.splice(i, 1); handlers.onStores(stores); render(); }, 'small'));
        return cell;
      }));
      const all = tab === 'weapon' ? ALL_WEAPONS.map((weapon) => ({ weapon })) : store.items.map((part) => ({ part }));
      const free = all.filter((it) => !stores.some((s) => s.some((o) => same(o, it))));
      tray.replaceChildren(...(free.length ? free.slice(0, 80).map((it) => {
        const b = button('', () => { if (shelf.length >= ARMORY_SLOTS) { say('이 무기고는 가득 찼어요. 다른 무기고를 쓰거나 하나를 빼세요.'); return; } shelf.push(it); handlers.onStores(stores); say(`${nameOf(it)}을(를) 넣었어요.`); render(); }, 'choice');
        b.append(iconOf(it), el('span', '', nameOf(it)), el('small', '', it.part ? `${SLOT[it.part.slot].name} · ${GRADE[it.part.grade].name}` : `${PRIMARY_IDS.includes(it.weapon) ? '주무기' : '보조무기'}${roles(it.weapon).length ? '' : ' · 🔒 전시용'}`));
        return b;
      }) : [el('p', 'hint', tab === 'weapon' ? '모든 무기를 무기고에 전시했어요!' : '아직 파츠가 없어요. 총기 개조 작업실에서 뽑을 수 있어요.')]));
      const p = loadout.P1;
      picked.textContent = `지금 든 장비: ${WEAPONS[p.weapon].name} · ${(p.secondaries ?? [p.secondary]).map((id) => WEAPONS[id].name).join(' · ')}`;
    }
    // 한 번에 전시: 아직 어디에도 없는 무기를 이 무기고부터 빈 칸에 차례로 넣는다
    const showAll = button('모든 무기 한 번에 전시하기', () => {
      const order = [shelf, ...stores.filter((s) => s !== shelf)], before = stores.flat().length;
      for (const weapon of ALL_WEAPONS) { if (stores.some((s) => s.some((o) => o.weapon === weapon))) continue; const room = order.find((s) => s.length < ARMORY_SLOTS); if (room) room.push({ weapon }); }
      handlers.onStores(stores); say(`${stores.flat().length - before}가지를 네 무기고에 나눠 전시했어요.`); render();
    });
    const tabs = el('div', 'choices armory-tabs');
    tabs.append(...[['weapon', '무기'], ['part', '파츠']].map(([id, n]) => choiceButton(n, tab === id, () => { tab = id; render(); })));
    render();
    const gear = el('details', 'hub-gear'), ul = el('ul', 'slot-list'); gear.append(el('summary', '', '캐릭터·주무기·보조무기 모두 보기(주무기 사기)'), ul);
    ul.append(slotItem({ id: 'P1', team: 'earth' }, loadout, (id, key, value) => { onPick(key, value); render(); }, '내 장비'));
    open(ARMORIES[index].name, [picked, el('div', 'field-label', `보관함 (${ARMORY_SLOTS}칸)`), grid, info, el('div', 'field-label', '넣을 물건(해금하지 않은 무기는 전시만 할 수 있어요)'), showAll, tabs, tray, gear], [], { wide: true });
  }

  /** 사격장: 게임의 모든 총을 빌려 쏴 본다(나가면 돌려준다) */
  function range(current, onTry) {
    const store = modStore(), grid = el('div', 'armory-tray range-tray');
    for (const id of RANGE_GUNS) {
      const b = button('', () => { onTry(id); handlers.onResume(); }, 'choice'), src = weaponIcon(id), own = store.ownsPrimary(id) || store.ownsSecondary(id);
      if (src) { const img = el('img'); img.src = src; img.alt = ''; b.append(img); } else b.append(el('b', 'armory-icon', '🔫'));
      b.append(el('span', '', WEAPONS[id].name), el('small', '', id === current ? '지금 든 총' : own ? '내 총' : '빌려 쓰기')); b.setAttribute('aria-pressed', String(id === current)); grid.append(b);
    }
    open('사격장 총 고르기', [el('p', 'hint', '아직 사지 않은 총도 사격장 안에서는 쏴 볼 수 있어요. 나가면 원래 총으로 돌아가요.'), grid], [], { wide: true });
  }

  /** AI 플레이어와 대화 */
  function talk(npc, weapon) {
    open(npc.name, [el('p', 'hub-say', `“${['무슨 일이야?', '오, 반가워!', '한판 할래?'][npc.design % 3]}”`), el('p', 'hint', `들고 다니는 총: ${WEAPONS[weapon].name}`)],
      [button('대결 신청하기', () => handlers.onDuel(npc), 'primary'), button('인사하기', () => handlers.onGreet(npc))]);
  }
  /** 대결 신청이 왔을 때 창으로 크게 보기(컨트롤러용) */
  function ask(q) { open('대결 신청', [el('p', 'hub-say', `${q.name}: “나랑 한판 붙자!”`), el('p', 'hint', `상대 무기: ${WEAPONS[q.weapon].name}`)], [button('수락', () => handlers.onAnswer(true), 'primary'), button('거절', () => handlers.onAnswer(false))]); }

  /** 도시의 순간이동: 갈 수 있는 모든 장소. 누르면 바로 간다 */
  function travel(me, back = handlers.onResume) {
    const nodes = destinations().flatMap(({ title, list }) => {
      const grid = el('div', 'choices travel-list');
      grid.append(...list.map((d) => {
        const a = arrival(d, me), b = button('', () => handlers.onTeleport(d), 'choice travel-spot');
        b.append(el('b', '', d.emoji ?? LANDMARK[d.zone]), el('span', '', d.name), el('small', '', `${Math.round(Math.hypot(a.x - me.x, a.y - me.y) / 100)}m`));
        return b;
      }));
      return [el('div', 'field-label', title), grid];
    });
    open('순간이동', nodes, [], { wide: true, close: back });
  }

  /** 로비·도시에서 잠시 멈춤 */
  function pause({ kind, duels, party }) {
    const toggle = button('', () => { duels = handlers.onDuels(); sync(); });
    const sync = () => { toggle.textContent = `AI 플레이어 대결 신청: ${duels ? '켜짐' : '꺼짐'}`; toggle.setAttribute('aria-pressed', String(duels)); };
    sync();
    const people = el('div', 'choices hub-party');
    people.append(...[1, 2, 3, 4].map((n) => choiceButton(`${n}명`, party === n, () => handlers.onParty(n))));
    const list = el('div', 'column');
    list.append(toggle);
    const guide = el('div', 'choices hub-guide');
    if (kind === 'city') {
      const goal = handlers.guide();
      guide.append(choiceButton('안내 끄기', !goal, () => handlers.onGuide(null)), ...Object.entries(GUIDES).map(([id, name]) => choiceButton(`${LANDMARK[id]} ${name}`, goal === id, () => handlers.onGuide(id))));
    }
    if (kind === 'city') list.append(button('📍 순간이동', handlers.onTravelList, 'primary'));
    if (kind === 'city') list.append(button('로비로 돌아가기', () => handlers.onTravel('lobby')), button('집으로 가기', () => handlers.onTravel('home')));
    list.append(button('총기 개조 작업실', handlers.onWorkshop), button('전체 메뉴·설정', handlers.onFullMenu));
    const mute = button($('.mute-toggle').getAttribute('aria-pressed') === 'true' ? '소리 켜기' : '음소거', () => { handlers.onMute(); mute.textContent = $('.mute-toggle').getAttribute('aria-pressed') === 'true' ? '소리 켜기' : '음소거'; });
    list.append(mute);
    const keys = el('p', 'hint', kind === 'city'
      ? 'Q(LB) 상호작용 · F·클릭(RT) 한 번 누르면 물건 들기, 한 번 더 누르면 먹기, 운전 중에는 경적 · E·1~4(RB) 가방 고르기 · 도로에서 X·오른쪽 클릭(LT) 내 차 부르기 · Q 차에서 내리기'
      : 'Q(LB) 상호작용 · Y 대결 수락 · U 대결 거절 · T 대결 신청 켜기/끄기');
    open(kind === 'city' ? '도시' : '로비', [list, ...(kind === 'city' ? [el('div', 'field-label', '길 안내(고르면 약도 아래 화살표가 알려 줘요)'), guide] : []), el('div', 'field-label', '함께 돌아다닐 사람(화면을 나눠요. 세 번째부터는 컨트롤러)'), people, keys], [], { closeText: '계속' });
  }
  return { statue, armory, range, travel, talk, ask, pause };
}

/** 화면 위에 뜨는 대결 신청 카드와 대결 신청 켜기/끄기 버튼 */
export function createDuelCard({ onAnswer, onToggle, onTravel }) {
  const card = $('#duel-card'), who = $('#duel-who'), bar = $('#duel-time'), toggle = $('#duel-toggle'), travel = $('#travel-btn');
  travel.addEventListener('click', onTravel);
  $('#duel-yes').addEventListener('click', () => onAnswer(true)); $('#duel-no').addEventListener('click', () => onAnswer(false)); toggle.addEventListener('click', onToggle);
  let shown = null, on = null;
  return {
    sync(hub, live, total) {
      const ask = live ? hub?.ask : null;
      toggle.hidden = !live || !hub; travel.hidden = !live || hub?.kind !== 'city';
      if (hub && hub.duels !== on) { on = hub.duels; toggle.textContent = `대결 신청 ${on ? '켜짐' : '꺼짐'} (T)`; toggle.setAttribute('aria-pressed', String(on)); }
      if (ask !== shown) { shown = ask; card.hidden = !ask; if (ask) who.textContent = `${ask.name}의 대결 신청! (${WEAPONS[ask.weapon].name})`; }
      if (ask) bar.style.width = `${Math.max(0, (ask.t / total) * 100)}%`;
    },
  };
}

/** 좀비 모드 준비: 인원 1~4명, 자리마다 사람 또는 AI 동료 */
export function createZombieSetup({ show, slotItem, onStart }) {
  const party = $('#zombie-party'), maps = $('#zombie-maps'), list = $('#zombie-slots'), level = $('#zombie-level');
  $('#zombie-start-btn').addEventListener('click', onStart);
  return function openZombie(setup, loadout, onPick, onChange) {
    const render = () => {
      party.replaceChildren(...[1, 2, 3, 4].map((n) => choiceButton(labelled(n === 1 ? '혼자' : `${n}인`, `1웨이브 좀비 ${3 * n}마리`), setup.people === n, () => { setup.people = n; onChange(setup); render(); })));
      maps.replaceChildren(...ZOMBIE_MAPS.map((m) => choiceButton(labelled(m.name, m.info), setup.map === m.id, () => { setup.map = m.id; onChange(setup); render(); })));
      level.replaceChildren(...[['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']].map(([id, n]) => choiceButton(n, setup.level === id, () => { setup.level = id; onChange(setup); })));
      const bots = setup.ai.slice(0, setup.people - 1).some(Boolean);
      level.hidden = $('#zombie-level-title').hidden = !bots;
      list.replaceChildren(...Array.from({ length: setup.people }, (_, i) => {
        const id = `P${i + 1}`, ai = i > 0 && setup.ai[i - 1], li = slotItem({ id, team: 'earth' }, loadout, onPick, i === 0 ? '나 (P1)' : ai ? `${id} · AI 동료` : `${id} · 사람`);
        if (i > 0) { const who = el('div', 'choices zombie-who'); who.append(choiceButton('사람', !ai, () => { setup.ai[i - 1] = false; onChange(setup); render(); }), choiceButton('AI 동료', ai, () => { setup.ai[i - 1] = true; onChange(setup); render(); })); li.firstChild.after(who); if (ai) for (const s of li.querySelectorAll(':scope > small')) if (!s.classList.contains('drone-note')) s.remove(); }
        return li;
      }));
    };
    render();
    show('zombie');
  };
}
export const characterName = (id) => CHARACTERS.find((c) => c.id === id)?.name ?? '';

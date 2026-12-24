import {
  ARENA_WIDTH, ARENA_HEIGHT, RAIL_Y, MIN_X, MAX_X, SPRITE_SIZE, TEAM_COLOR, TEAM_NAME,
  MAX_HP, WEAPONS, COVER, TICK, CHARACTERS, TANK, SHIP, KATA, EVADE, RANKED, SCOPE_ZOOM,
} from '../game/config.js';
import { drawZombieHud, drawHubHud } from './modehud.js';
import {
  WAVES, ELEVATOR, CRACK_TIME, ROOF_STAIRS, CORRIDOR_STAIRS, currentWave, stageProgress, waveLabel, endlessLabel, ENDLESS,
  DRIVE_ROAD, DRIVE_Y, DRIVE_CAR,
} from '../game/story.js';
import { reserveOf, spent } from '../game/ammo.js';
import {
  movesOf, foeName, RESOLVE_TIME as KATA_RESOLVE,
} from '../game/gunkata.js';

const INK = '#30353E';
// 데스스타 그림 위치·크기(판정 중심 기준)
const DS_DRAW_DY = 40, DS_DRAW_SCALE = 0.85;
// 도로 탱크 그림 크기(위에서 본 길이·폭)
const TANK_DRAW = { l: 230, w: 124 };
// 대교: 다리 상판 양쪽 끝(그 밖은 강), 가운데가 벌어질 때 틈의 최대 높이, 배 그림 폭
const BRIDGE_DECK = { left: 56, right: ARENA_WIDTH - 56 };
const BRIDGE_GAP = 250;
const SHIP_W = 120;
const MAX_DPR = 2;
const RECOIL_TIME = 0.08;
const SPARK_TIME = 0.15;
const EFFECT_TIME = 0.6;
const EXPLODE_TIME = 0.4;
const LASER_TIME = 0.1;
const MEGA_TIME = 0.6;
const GAUGE_H = 6;
const SMOKE_TIME = 1.1;   // 로켓 연기가 퍼지며 사라지는 시간
const SMOKE_STEP = 26;    // 연기 덩이 사이 거리
// 오른쪽 팀 체력판. 상단은 윗변, 하단은 아랫변 기준으로 캐릭터·체력바와 겹치지 않게 둔다.
const TEAM_BOX = { isbTop: RAIL_Y.isb + 98, earthBottom: RAIL_Y.earth - 102, w: 190, right: 20 };
const HP_BAR = { w: 100, h: 10 };

function hpColor(ratio) {
  return ratio > 0.5 ? '#36D14A' : ratio > 0.25 ? '#FFC21A' : '#FF3B30';
}

/**
 * 체력바: 어떤 배경에서도 잘 보이도록 흰 테두리 + 진한 바탕, 25%마다 눈금, 위쪽 광택.
 * 높이가 14px 이상이면 막대 안에 남은 체력 숫자를 함께 쓴다(showText=false면 생략).
 */
function drawHpBar(ctx, x, y, w, h, hp, max = MAX_HP, showText = h >= 14) {
  const ratio = Math.max(0, Math.min(1, hp / max));
  const r = Math.min(h / 2, 6);
  ctx.save();
  // 바깥 흰 테두리(밝은 바탕) + 검은 그림자(어두운 바탕)
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x - 2, y - 2, w + 4, h + 4, r + 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#15181F';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  if (ratio > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    const fill = hpColor(ratio);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * ratio, h);
    // 위쪽 광택
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y, w * ratio, h * 0.38);
    // 위험할 때 막대 끝을 밝게
    if (ratio <= 0.25) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(x + w * ratio - 2, y, 2, h);
    }
    ctx.restore();
  }
  // 25% 눈금
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const k of [0.25, 0.5, 0.75]) {
    ctx.moveTo(x + w * k, y + 2);
    ctx.lineTo(x + w * k, y + h - 2);
  }
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
  if (showText && Number.isFinite(hp)) {
    ctx.font = `900 ${Math.round(h * 0.78)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    const text = `${Math.max(0, Math.round(hp))}`;
    ctx.strokeText(text, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  }
  ctx.restore();
}

// 엄폐물 금: 크기에 대한 비율 좌표 폴리라인. 내구도가 75%·50%·25% 아래로 내려갈 때마다 한 줄씩 늘어난다.
const CRACKS = [
  [[0.18, 0], [0.24, 0.35], [0.16, 0.6], [0.22, 1]],
  [[0.62, 0], [0.55, 0.4], [0.66, 0.7], [0.6, 1]],
  [[0.4, 1], [0.44, 0.55], [0.36, 0.3], [0.42, 0], [0.84, 0.25], [0.9, 0.7]],
];
// 부서질 때 흩어지는 파편: [방향 각도, 속도, 크기]
const DEBRIS = [[-2.6, 160, 14], [-1.9, 220, 10], [-1.2, 190, 16], [-0.4, 150, 12], [0.5, 200, 10],
  [1.3, 170, 14], [2.1, 210, 12], [2.9, 140, 16]];
const DEBRIS_TIME = 0.6;

/** manifest와 필수 이미지를 불러온다. 실패하면 파일 경로를 담은 Error를 던진다. */
export async function loadAssets() {
  const manifestPath = 'assets/manifest.json';
  const res = await fetch(manifestPath).catch(() => null);
  if (!res || !res.ok) throw new Error(manifestPath);
  const manifest = await res.json();
  const assets = {};
  await Promise.all(manifest.assets.map(async (entry) => {
    const img = new Image();
    img.src = manifest.pathBase + entry.path;
    try { await img.decode(); } catch { throw new Error(img.src); }
    assets[entry.id] = { img, anchor: entry.bodyAnchor, hands: entry.hands ?? null }; // hands: 무기 없는 그림의 손 자리(3D 총 쥐는 곳)
  }));
  return assets;
}

export function createRenderer(canvas, wrap, assets) {
  const ctx = canvas.getContext('2d');
  let elapsedTime = 0; // 경기 시작 뒤 흐른 시간(즉사기 충전 표시용)
  let effects = [];
  // 킬캠 카메라: 지금 보는 중심(x, y)과 확대 배율(z). 매 프레임 목표로 부드럽게 따라간다.
  const cam = { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, z: 1 };
  // 로켓 연기: 탄마다 마지막으로 연기를 남긴 자리(SMOKE_STEP마다 한 덩이)
  const smokeFrom = new Map();
  function puffSmoke(b) {
    const last = smokeFrom.get(b.id);
    if (last && Math.hypot(b.x - last.x, b.y - last.y) < SMOKE_STEP) return;
    smokeFrom.set(b.id, { x: b.x, y: b.y });
    if (smokeFrom.size > 200) smokeFrom.delete(smokeFrom.keys().next().value);
    const back = Math.atan2(b.vy, b.vx) + Math.PI;
    effects.push({ kind: 'smoke', x: b.x + Math.cos(back) * 20, y: b.y + Math.sin(back) * 20, seed: b.id % 7, age: 0 });
  }
  const recoil = {};
  // HUD 확대 배율: 휴대폰처럼 게임 화면이 작게 줄어들면 조준점·체력바도 같이 작아져 안 보인다.
  // 화면에 보이는 크기가 원래 크기(1600×1000을 꽉 채운 화면 기준)만큼은 되도록 HUD만 따로 키운다(최대 3배).
  let uiScale = 1;
  /** (ax, ay)를 기준점으로 HUD 조각을 k배 키워 그린다 */
  function scaled(ax, ay, k, draw) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(k, k);
    ctx.translate(-ax, -ay);
    draw();
    ctx.restore();
  }

  function resize() {
    const scale = Math.min(wrap.clientWidth / ARENA_WIDTH, wrap.clientHeight / ARENA_HEIGHT);
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.style.width = `${ARENA_WIDTH * scale}px`;
    canvas.style.height = `${ARENA_HEIGHT * scale}px`;
    canvas.width = Math.max(1, Math.round(ARENA_WIDTH * scale * dpr));
    canvas.height = Math.max(1, Math.round(ARENA_HEIGHT * scale * dpr));
    uiScale = scale > 0 ? Math.max(1, Math.min(3, 1 / scale)) : 1;
  }
  new ResizeObserver(resize).observe(wrap);
  resize();

  function drawPlayer(p, input, time, reducedMotion) {
    // 하늘(공중전)의 비행체(라이트닝·건쉽·데스스타)는 그림 파일 대신 직접 그린다
    const aircraft = p.plane || CHARACTERS.find((c) => c.id === p.characterId)?.aircraft;
    if (aircraft && !p.alive && !p.plane) return; // 격추된 건쉽은 이미 터져 사라졌다
    // 무기별 그림(manifest id '<캐릭터>@<무기>')이 있으면 그것을, 없으면 기본 그림을 쓴다.
    const { img, anchor } = aircraft ? { img: null, anchor: [0.5, 0.5] } : assets[`${p.characterId}@${p.weapon}`] ?? assets[p.characterId];
    const size = SPRITE_SIZE * p.scale; // 드론처럼 크게 그리는 캐릭터도 판정 원은 같다
    const color = TEAM_COLOR[p.team];
    const hurt = p.hurt > 0;

    if (!p.alive) {
      // 쓰러진 캐릭터: 옆으로 눕히고 흐리게, KO 표시(격추된 라이트닝은 회색으로 기울어 연기)
      ctx.save();
      ctx.translate(p.x, p.y + 10);
      ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = 0.45;
      ctx.filter = 'grayscale(1)';
      if (aircraft) { ctx.rotate(-Math.PI / 2 + 0.6); drawLightning(0, 0, 0, 0.9, time, true); }
      else ctx.drawImage(img, -anchor[0] * size, -anchor[1] * size, size, size);
      ctx.restore();
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#D9443A';
      ctx.strokeText('KO', p.x, p.y);
      ctx.fillText('KO', p.x, p.y);
      return;
    }

    // 단검 돌진: 지나온 길에 팀 색 잔상
    if (p.dash && !reducedMotion) {
      const len = Math.hypot(p.dash.vx, p.dash.vy);
      const ux = (p.dash.returning ? -p.dash.vx : p.dash.vx) / len, uy = (p.dash.returning ? -p.dash.vy : p.dash.vy) / len;
      for (let i = 3; i >= 1; i--) {
        ctx.globalAlpha = 0.12 * (4 - i);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x - ux * i * 26, p.y - uy * i * 26, p.radius * (1 - i * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 단검 돌진 중에는 무적: 흰 빛 테두리
    if (p.dash) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFD45E';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 보스(스토리 모드 스미스 요원): 몸 둘레에 맥동하는 붉은 기운
    if (p.boss) {
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 5);
      ctx.fillStyle = `rgba(217,68,58,${0.12 + 0.12 * pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 26 + pulse * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 판정 위치를 알려주는 몸 중심 팀 링. 피격 직후에는 빨갛게 번쩍인다.
    ctx.lineWidth = hurt ? 5 : 3;
    ctx.strokeStyle = hurt ? '#D9443A' : color;
    ctx.globalAlpha = hurt ? 1 : 0.45;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + (hurt ? 6 : 0), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 드론은 늘 둥실 떠 있고, 제트팩 캐릭터는 떠서 움직이며, 사람은 걸을 때만 통통 튄다.
    const moving = input.moveAxis !== 0 && !p.dash;
    const bounce = p.jetpack ? -12 + (reducedMotion ? 0 : Math.sin(time * 4 + p.x * 0.01) * 3)
      : reducedMotion ? 0
      : p.drone ? Math.sin(time * 5 + p.x * 0.01) * 5
      : moving ? Math.sin(time * 20) * 2 : 0;
    const squash = !reducedMotion && recoil[p.id] > 0 ? 0.92 : 1;
    const shake = !reducedMotion && hurt ? Math.sin(time * 90) * 3 : 0;
    const facing = Math.cos(p.aim) < 0 ? -1 : 1; // 원본은 오른쪽을 본다. 반전 시 앵커도 함께 반전된다.
    if (aircraft) {
      // 비행체는 조준 방향으로 기수를 돌린다(옆으로 움직이면 살짝 기운다)
      ctx.save();
      ctx.globalAlpha = hurt ? 0.7 : 1;
      const tilt = reducedMotion ? 0 : input.moveAxis * 0.18;
      if (p.plane) drawLightning(p.x + shake, p.y, p.aim + Math.PI / 2 + tilt, 0.95, time, reducedMotion, p.boost > 0);
      // 데스스타는 화면 위 끝에 잘리지 않게 판정 중심보다 조금 아래, 0.85배로 그린다
      else if (p.characterId === 'deathstar') drawDeathstar(p.x + shake, p.y + DS_DRAW_DY, DS_DRAW_SCALE, time, reducedMotion);
      else drawIsbGunship(p.x + shake, p.y, p.aim + Math.PI / 2 + tilt, 0.55, time, reducedMotion);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(p.x + shake, p.y + bounce);
      ctx.scale(facing * squash, squash);
      ctx.globalAlpha = hurt ? 0.7 : 1;
      ctx.drawImage(img, -anchor[0] * size, -anchor[1] * size, size, size);
      ctx.restore();
    }
    // 제트팩 불꽃은 그림 위에 그려 치마에 가리지 않게 한다
    if (p.jetpack) drawJetFlame(p, anchor, size, facing, bounce, moving, time, reducedMotion);

    if (p.weapon === 'instakill') drawMegaCannon(p, time, reducedMotion);
    if (p.weapon === 'dualrpg') drawDualRpg(p);
    if (p.weapon === 'jsniper') drawSniperRifle(p);
    // 크로스보우: 조준 방향으로 겨눈 모습으로 덧그린다
    if (p.weapon === 'crossbow') {
      const { img: bow } = assets.crossbow;
      ctx.save();
      ctx.translate(p.x + Math.cos(p.aim) * 30, p.y - 4 + Math.sin(p.aim) * 30);
      ctx.rotate(p.aim);
      if (Math.cos(p.aim) < 0) ctx.scale(1, -1); // 왼쪽을 겨눠도 뒤집혀 보이지 않게
      ctx.drawImage(bow, -34, -28, 90, 56);
      ctx.restore();
    }

    // 현재 조준 방향 눈금(항상). 조준선은 그리지 않는다(한 화면을 함께 보므로 다른 사람의 조준선이 보이지 않게)
    const cos = Math.cos(p.aim), sin = Math.sin(p.aim);
    // 떼면 쏘는 무기(RPG·저격총)의 쿨타임, 방전, 과열 동안은 눈금을 회색으로 표시
    const weapon = WEAPONS[p.weapon];
    const reloading = (weapon.trigger === 'release' && p.cooldown > 0) ||
      (weapon.ownCooldown && (p.cooldowns[weapon.id] ?? 0) > 0) ||
      (weapon.battery && p.battery <= 0) || (weapon.heat && p.overheat > 0);
    ctx.fillStyle = reloading ? '#9A9EA5' : color;
    ctx.beginPath();
    ctx.arc(p.x + cos * p.radius, p.y + sin * p.radius, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = p.boss ? `BOSS ${p.name}` : `${p.id} ${p.name}`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = p.boss ? '#B3261E' : color;
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y + 47, w, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, p.x, p.y + 60);
    drawHpBar(ctx, p.x - HP_BAR.w / 2, p.y + 76, HP_BAR.w, HP_BAR.h, p.hp, p.maxHp);
    const gaugeY = p.y + 76 + HP_BAR.h + 3;
    const drawn = drawGauge(p, p.x - HP_BAR.w / 2, gaugeY, HP_BAR.w);
    let row = drawn ? 1 : 0;
    // 단검·샷건 쿨타임: 보라 막대(무기를 바꿔 들고 있어도 표시)
    const secondary = WEAPONS[p.secondary];
    const secondaryLeft = p.cooldowns[p.secondary] ?? 0;
    if (!p.primaryOnly && secondary?.ownCooldown && secondaryLeft > 0) {
      bar(p.x - HP_BAR.w / 2, gaugeY + row * (GAUGE_H + 2), HP_BAR.w, 1 - secondaryLeft / secondary.interval, '#8E6BD6');
      row++;
    }
    // 수류탄(아이템) 쿨타임: 던진 뒤 다시 쓸 수 있을 때까지 회색 막대
    if (!p.primaryOnly && p.grenadeCooldown > 0 && !WEAPONS[p.item ?? 'grenade'].hold) { // 연사 아이템(게틀링)은 쿨타임 막대 없음
      bar(p.x - HP_BAR.w / 2, gaugeY + row * (GAUGE_H + 2), HP_BAR.w,
        1 - p.grenadeCooldown / WEAPONS[p.item ?? 'grenade'].interval, '#9A9EA5');
    }
  }

  function bar(x, y, w, ratio, color) {
    ctx.fillStyle = 'rgba(48,53,62,0.35)';
    ctx.fillRect(x, y, w, GAUGE_H);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), GAUGE_H);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, GAUGE_H);
  }

  /**
   * 체력바 아래 무기 상태 막대. 레이저는 배터리(빨강), 기관단총은 열(주황, 과열 중엔 빨강).
   * 해당 없으면 그리지 않고 false를 돌려준다.
   */
  function drawGauge(p, x, y, w) {
    const weapon = WEAPONS[p.weapon];
    let ratio, color;
    if (weapon.instakill) {
      // 즉사기: 전투 시작부터 readyAfter초까지, 쏜 뒤에는 쿨타임 동안 차오르는 빨간 막대, 다 차면 금색
      ratio = elapsedTime < weapon.readyAfter ? elapsedTime / weapon.readyAfter
        : weapon.interval > 0 ? 1 - p.cooldown / weapon.interval : 1;
      color = ratio >= 1 ? '#FFC53D' : '#D9443A';
    } else if (p.reload && p.reload.weapon === weapon.id) {
      // 장전 중: 차오르는 하늘색 막대
      ratio = 1 - p.reload.t / p.reload.total; color = '#4FB3FF';
    } else if (weapon.battery) {
      ratio = p.battery / weapon.battery.shots; color = '#E0312B';
    } else if (weapon.charge && p.charge > 0) {
      // 개틀링 충전: 주황(가득이면 금색)
      ratio = p.charge / weapon.charge.max; color = ratio >= 1 ? '#FFC53D' : '#F2A33A';
    } else if (weapon.heat && (p.heat > 0 || p.overheat > 0)) {
      ratio = p.overheat > 0 ? 1 : p.heat / weapon.heat.max;
      color = p.overheat > 0 ? '#D9443A' : '#F2A33A';
    } else {
      return false;
    }
    bar(x, y, w, ratio, color);
    return true;
  }

  /** 제트팩 불꽃: 그림 속 분사구에서 아래로. 움직일 때 길고 크게, 멈춰 있을 때는 작게 일렁인다. */
  function drawJetFlame(p, anchor, size, facing, bounce, moving, time, reducedMotion) {
    const [nx, ny] = p.jetpack;
    const x = p.x + (nx - anchor[0]) * size * facing;
    const y = p.y + bounce + (ny - anchor[1]) * size;
    const flicker = reducedMotion ? 1 : 0.8 + Math.random() * 0.4;
    const len = (moving ? 58 : 24) * flicker, wide = moving ? 14 : 9;
    // 움직이는 반대쪽으로 살짝 기운 불꽃
    const tilt = moving ? -Math.sign(p.x - p.previousX || 0) * 0.35 : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    for (const [l, w, c] of [[len, wide, 'rgba(255,120,40,0.85)'], [len * 0.65, wide * 0.6, '#FFD45E'], [len * 0.3, wide * 0.3, '#FFFFFF']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-w, 0);
      ctx.quadraticCurveTo(0, l * 1.1, w, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** 즉사기: 몸보다 큰 레이저포. 쓸 수 있으면 포구가 빨갛게 맥동하고, 쓰기 전·쓴 뒤에는 어둡다. */
  function drawMegaCannon(p, time, reducedMotion) {
    const weapon = WEAPONS.instakill;
    const ready = elapsedTime >= weapon.readyAfter && p.cooldown <= 0;
    ctx.save();
    ctx.translate(p.x + Math.cos(p.aim) * 10, p.y - 6 + Math.sin(p.aim) * 10);
    ctx.rotate(p.aim);
    if (Math.cos(p.aim) < 0) ctx.scale(1, -1);
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#4A505A';
    ctx.beginPath(); ctx.roundRect(-30, -16, 104, 32, 8); ctx.fill(); ctx.stroke();       // 포신 몸통
    ctx.fillStyle = '#2A2E35';
    ctx.beginPath(); ctx.roundRect(-44, -22, 30, 44, 6); ctx.fill(); ctx.stroke();        // 뒤쪽 동력부
    ctx.fillStyle = '#6B7380';
    ctx.beginPath(); ctx.roundRect(70, -22, 22, 44, 6); ctx.fill(); ctx.stroke();         // 포구
    ctx.strokeStyle = '#D9443A'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(62, -8); ctx.moveTo(-24, 8); ctx.lineTo(62, 8); ctx.stroke(); // 빨간 줄
    const pulse = reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(time * 10);
    ctx.globalAlpha = ready ? pulse : 0.35;
    ctx.fillStyle = ready ? '#FF3355' : '#7A2A33';
    ctx.beginPath(); ctx.arc(92, 0, ready ? 16 : 10, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** 즉사기 레이저: 조준 방향으로 나가 상대에게 휘어 꽂히는 거대한 빛줄기 */
  function drawMegaLaser(fx) {
    const k = fx.age / MEGA_TIME;
    const dist = Math.hypot(fx.x2 - fx.x1, fx.y2 - fx.y1);
    const cx = fx.x1 + Math.cos(fx.aim) * dist * 0.5, cy = fx.y1 + Math.sin(fx.aim) * dist * 0.5;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = 1 - k * 0.7;
    for (const [w, c] of [[90, 'rgba(255,40,90,0.25)'], [54, 'rgba(255,40,90,0.55)'], [30, '#FF2A55'], [12, '#FFFFFF']]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w * (1 - k * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx.x1, fx.y1);
      ctx.quadraticCurveTo(cx, cy, fx.x2, fx.y2);
      ctx.stroke();
    }
    if (fx.hit) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(fx.x2, fx.y2, 70 * (1 - k * 0.6), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /** 팀별 체력 요약: 팀 이름과 멤버마다 이름·총기·체력바 */
  function drawTeam(team, players) {
    const members = players.filter((p) => p.team === team);
    const h = 40 + members.length * 30;
    drawTeamBox(team, players, ARENA_WIDTH - TEAM_BOX.right - TEAM_BOX.w, team === 'isb' ? TEAM_BOX.isbTop : TEAM_BOX.earthBottom - h);
  }

  /** 팀 체력판: 왼쪽 위가 (x, y) */
  function drawTeamBox(team, players, x, y) {
    const members = players.filter((p) => p.team === team);
    const w = TEAM_BOX.w, h = 40 + members.length * 30;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = TEAM_COLOR[team];
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(assets[`${team}-badge`].img, x + 10, y + 6, 26, 26);
    ctx.fillStyle = INK;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(TEAM_NAME[team], x + 44, y + 20);
    members.forEach((p, i) => {
      const my = y + 40 + i * 30;
      ctx.fillStyle = p.alive ? INK : '#9A9EA5';
      // 이름·무기 이름이 길면 판 안에 들어가도록 글자를 줄인다
      const text = `${p.id} ${p.name} · ${WEAPONS[p.weapon].name}`;
      let size = 13;
      ctx.font = `bold ${size}px system-ui, sans-serif`;
      while (size > 8 && ctx.measureText(text).width > w - 24) ctx.font = `bold ${--size}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(text, x + 12, my + 2);
      ctx.textAlign = 'right';
      ctx.fillText(p.alive ? `${p.hp}` : 'KO', x + w - 12, my + 17);
      drawHpBar(ctx, x + 12, my + 12, w - 60, 10, p.hp, p.maxHp);
    });
  }

  /** 엄폐물: 콘크리트 방호벽. 팀 진영 엄폐물은 윗면에 팀 색 띠를 두른다. 깎일수록 금이 늘고 위에 내구도 바를 띄운다. */
  /** 엄폐물. roadTime이 있으면(4스테이지 도로) 엄폐물을 짐칸에 실은 트럭이 함께 달린다. */
  function drawCovers(covers, roadTime = null, reducedMotion = false) {
    for (const c of covers) {
      if (c.hp <= 0) continue;
      if (roadTime !== null) drawTruck(c, roadTime, reducedMotion);
      if (c.steel) { drawSteel(c); continue; }
      const x = c.x - c.w / 2, y = c.y - c.h / 2;
      ctx.fillStyle = 'rgba(48,53,62,0.25)';
      ctx.beginPath();
      ctx.roundRect(x + 6, y + 8, c.w, c.h, 8);
      ctx.fill();
      ctx.fillStyle = '#8F8A80';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, c.w, c.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.team ? TEAM_COLOR[c.team] : '#FFD45E';
      ctx.fillRect(x + 4, y + 4, c.w - 8, 8);
      ctx.strokeStyle = 'rgba(48,53,62,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let bx = x + c.w / 4; bx < x + c.w - 1; bx += c.w / 4) {
        ctx.moveTo(bx, y + 14); ctx.lineTo(bx, y + c.h - 4);
      }
      ctx.stroke();

      const ratio = c.hp / COVER.hp;
      const stage = ratio < 0.25 ? 3 : ratio < 0.5 ? 2 : ratio < 0.75 ? 1 : 0;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      for (const crack of CRACKS.slice(0, stage)) {
        ctx.beginPath();
        crack.forEach(([u, v], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + u * c.w, y + v * c.h));
        ctx.stroke();
      }
      if (c.hp < COVER.hp) drawHpBar(ctx, x + 10, y - 14, c.w - 20, 8, c.hp, COVER.hp);
    }
  }

  /** 도로의 엄폐물을 실은 평판 트럭(위에서 봄, 오른쪽으로 달림): 짐칸이 엄폐물보다 조금 크고 오른쪽에 운전석 */
  function drawTruck(c, time, reducedMotion) {
    const bed = { w: c.w + 40, h: Math.max(c.h + 40, 88) };
    const x = c.x - bed.w / 2, y = c.y - bed.h / 2 + (reducedMotion ? 0 : Math.sin(time * 9 + c.x) * 1.2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.roundRect(x + 6, y + 10, bed.w + 70, bed.h, 10); ctx.fill();
    ctx.fillStyle = '#0D0F14';
    for (const wx of [x + 26, x + bed.w - 30, x + bed.w + 40]) for (const side of [0, 1]) ctx.fillRect(wx - 16, y - 6 + side * (bed.h), 32, 12);
    ctx.fillStyle = '#4A4F5A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, bed.w, bed.h, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#B8862E';
    ctx.beginPath(); ctx.roundRect(x + bed.w + 4, y + 4, 62, bed.h - 8, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(120,170,230,0.6)';
    ctx.fillRect(x + bed.w + 46, y + 12, 12, bed.h - 24);
    ctx.fillStyle = '#FFF7D6';
    ctx.fillRect(x + bed.w + 62, y + 12, 4, 10);
    ctx.fillRect(x + bed.w + 62, y + bed.h - 22, 4, 10);
    ctx.fillStyle = '#FF3B30';
    ctx.fillRect(x - 3, y + 8, 4, 12);
    ctx.fillRect(x - 3, y + bed.h - 20, 4, 12);
  }

  /** 강철 엄폐물: 파란빛 도는 금속판 + 리벳 + 팀 색 띠. 금·내구도 바 없음. */
  function drawSteel(c) {
    const x = c.x - c.w / 2, y = c.y - c.h / 2;
    ctx.fillStyle = 'rgba(48,53,62,0.3)';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 8, c.w, c.h, 6);
    ctx.fill();
    const grad = ctx.createLinearGradient(0, y, 0, y + c.h);
    grad.addColorStop(0, '#C7D0DB');
    grad.addColorStop(0.5, '#7D8A99');
    grad.addColorStop(1, '#56626F');
    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x, y, c.w, c.h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = TEAM_COLOR[c.team];
    ctx.fillRect(x + 4, y + 4, c.w - 8, 6);
    ctx.fillStyle = '#E6EBF1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    for (const rx of [x + 12, x + c.w - 12]) {
      for (const ry of [y + 18, y + c.h - 9]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STEEL', c.x, c.y + 5);
  }

  function drawDebris(fx, reducedMotion) {
    const k = fx.age / DEBRIS_TIME;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = '#8F8A80';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const [angle, speed, size] of DEBRIS) {
      const d = reducedMotion ? 20 : speed * fx.age;
      const px = fx.x + Math.cos(angle) * d, py = fx.y + Math.sin(angle) * d + (reducedMotion ? 0 : 200 * fx.age * fx.age);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(reducedMotion ? angle : angle + fx.age * 8);
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.strokeRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawJet(jet) {
    const { img } = assets['fighter-jet'];
    const w = 260, h = 200;
    // 그림자: 옥상 위 하늘 높이 날고 있다는 느낌(탄환은 그 밑으로 지나가므로 전투기는 탄환 위에 그린다)
    ctx.save();
    ctx.translate(jet.x + 30, jet.y + 40);
    ctx.scale(jet.dir, 1);
    ctx.globalAlpha = 0.18;
    ctx.filter = 'brightness(0)';
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
    ctx.save();
    ctx.translate(jet.x, jet.y);
    ctx.scale(jet.dir, 1);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  /**
   * 스토리 모드에서 들어오는 중인 요원. 아직 차례가 오지 않은 요원(t < 0)은 그리지 않는다.
   * rope: 헬리콥터(건쉽)에서 줄을 타고 내려온다. 하늘에서 내려오므로 작게 시작해 레일에 닿으면 제 크기.
   * walk: 엘리베이터에서 걸어 나온다(처음엔 흐리게). fall: 천장에서 떨어진다(크게 시작해 바닥에 내려앉으며 제 크기, 그림자가 진해짐).
   */
  function drawEntering(p, input, time, reducedMotion) {
    const e = p.entering;
    if (e.t < 0) return;
    const k = Math.min(1, e.t / e.duration);
    if (e.kind === 'drive') {
      // 도로: 요원을 태운 차가 뒤에서 달려온다
      drawCar(p.x, p.y, p.team, time, reducedMotion);
      drawPlayer(p, { moveAxis: 0, aiming: false }, time, reducedMotion);
      return;
    }
    if (e.kind === 'chute') {
      // 대교: 낙하산을 메고 내려온다(높이 있을수록 크게), 차 지붕에 닿기 직전 낙하산이 접힌다
      // 위에서 내려다보므로 둥근 낙하산 덮개가 요원을 덮고 있다가, 차 지붕에 닿을 때 걷힌다
      const s = 1 + (1 - k) * 0.6;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s, s);
      ctx.translate(-p.x, -p.y);
      drawPlayer(p, { moveAxis: 0, aiming: false }, time, reducedMotion);
      ctx.restore();
      drawChuteTop(p.x, p.y + 10, s, Math.min(0.75, (1 - k) * 3));
      return;
    }
    if (e.kind === 'walk') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.3 + k * 2);
      drawPlayer(p, { moveAxis: 1, aiming: false }, time, reducedMotion);
      ctx.restore();
      return;
    }
    if (e.kind === 'fall') {
      const s = 1 + (1 - k * k) * 1.4;
      ctx.fillStyle = `rgba(48,53,62,${0.15 + 0.3 * k})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 30, 60 * (0.6 + 0.4 * k), 22 * (0.6 + 0.4 * k), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s, s);
      ctx.rotate(reducedMotion ? 0 : (1 - k) * 0.6);
      ctx.translate(-p.x, -p.y);
      drawPlayer(p, input, time, reducedMotion);
      ctx.restore();
      return;
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, e.fromY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    const s = 0.55 + 0.45 * k;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    ctx.translate(-p.x, -p.y);
    drawPlayer(p, input, time, reducedMotion);
    ctx.restore();
  }

  /**
   * 위에서 본 라이트닝(쌍동 전투기, 주인공 전용기). 기수는 angle 방향(0이면 위쪽).
   * 가운데 짧은 동체(조종석)와 엔진이 달린 꼬리 붐 두 개, 긴 주날개, 두 붐을 잇는 꼬리 날개. 은색 몸체에 파란 무늬.
   * boost(과냉각 중)이면 엔진 뒤로 파란 불꽃.
   */
  /**
   * 위에서 본 공중전 적 건쉽 'ISB 원반 포격정'(이 게임용 디자인). 기수는 angle 방향(0이면 위쪽).
   * 흑연색 원반 + 주황 테두리·V자 줄, 가운데 주황빛 반응로 고리(돈다), 앞 조종석과 볼 포탑 둘(쌍 포신), 양옆 고리 엔진.
   */
  function drawIsbGunship(x, y, angle, scale, time, reducedMotion) {
    const hull = '#4A4F58', dark = '#24272D', plate = '#6B717C', orange = '#D56A26';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3 / scale;
    ctx.lineJoin = 'round';
    // 그림자
    ctx.fillStyle = 'rgba(20,30,60,0.18)';
    ctx.beginPath(); ctx.ellipse(22, 30, 150, 120, 0, 0, Math.PI * 2); ctx.fill();
    // 양옆 고리 엔진(기둥 + 세운 고리)
    for (const s of [-1, 1]) {
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.roundRect(s > 0 ? 120 : -184, -8, 64, 18, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = plate;
      ctx.beginPath(); ctx.roundRect(s * 186 - 14, -36, 28, 70, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FF8A2A';
      ctx.beginPath(); ctx.ellipse(s * 186, 44, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 앞 볼 포탑(쌍 포신) + 조종석 쐐기
    ctx.fillStyle = dark;
    for (const s of [-1, 1]) for (const d of [-6, 6]) { ctx.beginPath(); ctx.roundRect(s * 40 + d - 2, -190, 4, 50, 2); ctx.fill(); }
    ctx.fillStyle = plate;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 40, -130, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-24, -80); ctx.lineTo(-14, -150); ctx.lineTo(0, -166); ctx.lineTo(14, -150); ctx.lineTo(24, -80); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FF3B30';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * 8 - 3, -150, 6, 16, 2); ctx.fill(); }
    // 원반 선체
    ctx.fillStyle = hull;
    ctx.beginPath(); ctx.ellipse(0, 0, 138, 120, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = orange;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, 128, 110, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-78, -66); ctx.lineTo(-24, -24); ctx.moveTo(78, -66); ctx.lineTo(24, -24); ctx.stroke();
    // 반응로: 어두운 우물 + 도는 주황 고리와 살
    ctx.fillStyle = dark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3 / scale;
    ctx.beginPath(); ctx.arc(0, 6, 42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#FF8A2A';
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(0, 6, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.translate(0, 6);
    ctx.rotate(reducedMotion ? 0 : time * 2);
    ctx.strokeStyle = plate;
    ctx.lineWidth = 5;
    for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.stroke(); }
    ctx.restore();
    // 가장자리 붉은 표시등(깜빡임)
    if (reducedMotion || Math.floor(time * 2) % 2 === 0) {
      ctx.fillStyle = '#FF3B30';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 120, 10, 7, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }

  function drawLightning(x, y, angle, scale, time, reducedMotion, boost = false) {
    const silver = '#C9CED6', blue = '#2F6FD6', dark = '#6B7380';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5 / scale;
    ctx.lineJoin = 'round';
    // 그림자
    ctx.fillStyle = 'rgba(20,30,60,0.18)';
    ctx.beginPath(); ctx.ellipse(18, 26, 92, 30, 0, 0, Math.PI * 2); ctx.fill();
    // 엔진 불꽃(과냉각이면 파랗게 길게)
    for (const bx of [-30, 30]) {
      const len = boost ? 34 + (reducedMotion ? 0 : Math.random() * 10) : 12;
      ctx.fillStyle = boost ? 'rgba(90,170,255,0.85)' : 'rgba(255,170,60,0.75)';
      ctx.beginPath(); ctx.moveTo(bx - 5, 52); ctx.lineTo(bx, 52 + len); ctx.lineTo(bx + 5, 52); ctx.fill();
    }
    // 꼬리 날개(두 붐을 잇는 수평 꼬리) + 수직 꼬리 두 장
    ctx.fillStyle = silver;
    ctx.beginPath(); ctx.roundRect(-40, 40, 80, 10, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = blue;
    for (const bx of [-30, 30]) { ctx.beginPath(); ctx.roundRect(bx - 4, 36, 8, 18, 3); ctx.fill(); ctx.stroke(); }
    // 주날개: 끝은 둥글고 파란 날개 끝
    ctx.fillStyle = silver;
    ctx.beginPath();
    ctx.moveTo(-86, -6); ctx.lineTo(86, -6); ctx.quadraticCurveTo(96, 0, 86, 8); ctx.lineTo(-86, 8); ctx.quadraticCurveTo(-96, 0, -86, -6);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = blue;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 88, 1, 6, 7, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = 'rgba(48,53,62,0.35)';
    ctx.lineWidth = 1.2 / scale;
    for (const lx of [-64, -48, 48, 64]) { ctx.beginPath(); ctx.moveTo(lx, -5); ctx.lineTo(lx, 7); ctx.stroke(); }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5 / scale;
    // 꼬리 붐(엔진 나셀) 두 개: 앞쪽 엔진은 파란 덮개
    for (const bx of [-30, 30]) {
      ctx.fillStyle = silver;
      ctx.beginPath(); ctx.roundRect(bx - 7, -34, 14, 86, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = blue;
      ctx.beginPath(); ctx.ellipse(bx, -30, 8, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 프로펠러: 빠르게 도는 원판 + 날 두 장
      ctx.fillStyle = 'rgba(200,210,225,0.35)';
      ctx.beginPath(); ctx.ellipse(bx, -44, 20, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(bx, -44);
      ctx.scale(Math.cos(reducedMotion ? 0.7 : time * 40 + bx), 1);
      ctx.fillStyle = '#4A3A20';
      ctx.fillRect(-20, -2, 40, 4);
      ctx.restore();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(bx, -44, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    // 가운데 동체(조종석) — 파란 기수
    ctx.fillStyle = silver;
    ctx.beginPath(); ctx.ellipse(0, -10, 11, 34, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = blue;
    ctx.beginPath(); ctx.ellipse(0, -36, 7, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9FD3F2';
    ctx.beginPath(); ctx.ellipse(0, -10, 6, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /**
   * 위에서 본 거대 비행선 데스스타(ISB 공중 요새). 길쭉한 강철 선체, 가운데 함교, 양옆 엔진과 프로펠러,
   * 아래(지구방위팀 쪽)를 향한 포탑 여러 개, 붉은 경고등. angle·alpha·scale은 엔딩 컷씬의 추락용.
   */
  function drawDeathstar(x, y, scale, time, reducedMotion, alpha = 1, angle = 0) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    // 그림자
    ctx.fillStyle = 'rgba(20,30,60,0.2)';
    ctx.beginPath(); ctx.ellipse(40, 60, 330, 92, 0, 0, Math.PI * 2); ctx.fill();
    // 양옆 엔진 날개와 프로펠러
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#3B4250';
      ctx.beginPath(); ctx.roundRect(sx > 0 ? 180 : -300, -26, 120, 52, 14); ctx.fill(); ctx.stroke();
      for (const ex of [sx * 230, sx * 280]) {
        ctx.fillStyle = 'rgba(180,190,205,0.4)';
        ctx.beginPath(); ctx.arc(ex, -40, 26, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(ex, -40);
        ctx.rotate(reducedMotion ? 0.4 : time * 18 * sx);
        ctx.fillStyle = '#2A2E35';
        ctx.fillRect(-26, -3, 52, 6);
        ctx.fillRect(-3, -26, 6, 52);
        ctx.restore();
      }
    }
    // 선체
    const hull = ctx.createLinearGradient(0, -110, 0, 110);
    hull.addColorStop(0, '#7A8290');
    hull.addColorStop(0.5, '#4E5562');
    hull.addColorStop(1, '#2F343D');
    ctx.fillStyle = hull;
    ctx.beginPath(); ctx.ellipse(0, 0, 300, 105, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 늑골(가로 줄)과 판
    ctx.strokeStyle = 'rgba(20,24,30,0.45)';
    ctx.lineWidth = 3;
    for (let i = -4; i <= 4; i++) {
      const rx = i * 60;
      const ry = 105 * Math.sqrt(Math.max(0, 1 - (rx / 300) ** 2));
      ctx.beginPath(); ctx.moveTo(rx, -ry); ctx.lineTo(rx, ry); ctx.stroke();
    }
    ctx.beginPath(); ctx.ellipse(0, 0, 300, 52, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    // 함교(가운데 위)와 ISB 표식
    ctx.fillStyle = '#2A2E35';
    ctx.beginPath(); ctx.roundRect(-70, -50, 140, 70, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FF4B3A';
    for (let i = 0; i < 5; i++) { ctx.fillRect(-56 + i * 26, -36, 14, 8); }
    ctx.fillStyle = '#D56A26';
    ctx.beginPath(); ctx.roundRect(-48, -2, 96, 34, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ISB', 0, 16);
    // 아래를 향한 포탑들
    for (const tx of [-220, -140, 140, 220, -60, 60]) {
      const ty = 105 * Math.sqrt(Math.max(0, 1 - (tx / 300) ** 2)) - 18;
      ctx.fillStyle = '#2A2E35';
      ctx.beginPath(); ctx.arc(tx, ty, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(tx - 4, ty, 8, 30);
    }
    // 깜빡이는 경고등
    const blink = reducedMotion ? 1 : (Math.sin(time * 6) > 0 ? 1 : 0.3);
    ctx.fillStyle = `rgba(255,60,50,${blink})`;
    for (const lx of [-290, 290]) { ctx.beginPath(); ctx.arc(lx, 0, 8, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  /*
   * 하늘(공중전) 배경: 비 내리는 밤, 도시 상공. 라이트닝이 앞으로(위로) 날아가니 땅(도시)·구름·비가 계속 아래로 흘러간다.
   * 도시는 가로 한 줄(블록·건물 지붕·불 켜진 창문·가로등 길)을 미리 몇 장 그려 두고 줄마다 골라 이어 붙인다.
   * 가까운 구름은 더 빨리 흐르고(원근), 빗줄기가 비스듬히 떨어지며, 가끔 번개가 쳐 화면이 번쩍인다.
   */
  const CITY_ROW_H = 260;
  const CITY_SPEED = 170;     // 도시가 흘러가는 속도(초당)
  const CLOUD_SPEED = 420;    // 가까운 비구름
  const RAIN_SPEED = 1500;
  let cityRows = null;

  /** 시드 고정 난수(도시 줄 그림을 늘 같게) */
  function cityRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 도시 한 줄(가로 1600 × 세로 260): 위쪽 가로 도로 + 세로 골목으로 나뉜 블록, 블록마다 건물 지붕과 창문 불빛 */
  function makeCityRow(seed) {
    const c = document.createElement('canvas');
    c.width = ARENA_WIDTH;
    c.height = CITY_ROW_H;
    const g = c.getContext('2d');
    const rnd = cityRng(seed);
    g.fillStyle = '#0B0F1A';
    g.fillRect(0, 0, c.width, c.height);
    // 가로 큰길: 젖은 아스팔트 + 차선 + 가로등 불빛 웅덩이
    g.fillStyle = '#161B27';
    g.fillRect(0, 0, c.width, 44);
    g.fillStyle = 'rgba(255,214,110,0.55)';
    for (let x = 20; x < c.width; x += 80) g.fillRect(x, 20, 34, 3);
    for (let x = 40; x < c.width; x += 160) {
      const glow = g.createRadialGradient(x, 6, 0, x, 6, 46);
      glow.addColorStop(0, 'rgba(255,200,110,0.35)');
      glow.addColorStop(1, 'rgba(255,200,110,0)');
      g.fillStyle = glow;
      g.fillRect(x - 46, -40, 92, 92);
    }
    // 블록(세로 골목으로 나뉨)
    let x = 0;
    while (x < c.width) {
      const w = 150 + Math.floor(rnd() * 120);
      const bx = x + 14, bw = Math.min(w - 28, c.width - bx);
      // 블록 바닥
      g.fillStyle = '#121725';
      g.fillRect(bx, 56, bw, CITY_ROW_H - 64);
      // 건물 지붕 2~4개
      let by = 62;
      while (by < CITY_ROW_H - 30) {
        const bh = 50 + Math.floor(rnd() * 80);
        const h = Math.min(bh, CITY_ROW_H - 12 - by);
        let cx = bx + 6;
        while (cx < bx + bw - 30) {
          const cw = Math.min(40 + Math.floor(rnd() * 70), bx + bw - 6 - cx);
          const shade = 28 + Math.floor(rnd() * 26);
          g.fillStyle = `rgb(${shade},${shade + 4},${shade + 18})`;
          g.fillRect(cx, by, cw, h - 6);
          g.strokeStyle = 'rgba(0,0,0,0.6)';
          g.lineWidth = 2;
          g.strokeRect(cx, by, cw, h - 6);
          // 창문 불빛(지붕 가장자리에 비치는 빛)
          for (let wy = by + 8; wy < by + h - 14; wy += 12) {
            for (let wx = cx + 6; wx < cx + cw - 8; wx += 10) {
              if (rnd() < 0.32) {
                g.fillStyle = rnd() < 0.85 ? 'rgba(255,214,120,0.85)' : 'rgba(160,220,255,0.8)';
                g.fillRect(wx, wy, 5, 6);
              }
            }
          }
          // 옥상 장치·네온
          if (rnd() < 0.3) {
            g.fillStyle = rnd() < 0.5 ? 'rgba(255,70,170,0.9)' : 'rgba(70,230,255,0.9)';
            g.fillRect(cx + 4, by + 4, Math.min(26, cw - 8), 5);
          }
          if (rnd() < 0.25) {
            g.fillStyle = '#FF3B30';
            g.beginPath(); g.arc(cx + cw - 6, by + 6, 2.5, 0, Math.PI * 2); g.fill();
          }
          cx += cw + 6;
        }
        by += h;
      }
      x += w;
    }
    return c;
  }

  function drawSkyBackground(time, reducedMotion) {
    if (!cityRows) cityRows = Array.from({ length: 6 }, (_, i) => makeCityRow(1000 + i * 7919));
    const t = reducedMotion ? 0 : time;
    // 도시: 위에서부터 줄을 이어 붙이고 아래로 흘려보낸다(줄 번호마다 같은 그림)
    const scroll = t * CITY_SPEED;
    const first = Math.floor(scroll / CITY_ROW_H);
    const offset = scroll - first * CITY_ROW_H;
    for (let j = -1; j * CITY_ROW_H < ARENA_HEIGHT + CITY_ROW_H; j++) {
      const id = j - first;
      const row = cityRows[((id * 2654435761) >>> 0) % cityRows.length];
      ctx.drawImage(row, 0, j * CITY_ROW_H + offset);
    }
    // 도로 위를 달리는 차 불빛(앞 흰빛·뒤 붉은빛)
    for (let i = 0; i < 14; i++) {
      const lane = i % 2;
      const rowY = ((i % 5) - 1) * CITY_ROW_H + offset; // 그 줄 위쪽 큰길
      const dir = lane ? 1 : -1;
      const x = ((i * 233 + t * (90 + (i % 4) * 25) * dir) % ARENA_WIDTH + ARENA_WIDTH) % ARENA_WIDTH;
      ctx.fillStyle = dir > 0 ? 'rgba(255,250,220,0.9)' : 'rgba(255,60,50,0.9)';
      ctx.fillRect(x, rowY + 12 + lane * 14, 8, 3);
    }
    // 밤 하늘 높이에서 내려다보는 느낌: 짙은 남색으로 덮고(아래쪽은 조금 밝게)
    const night = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
    night.addColorStop(0, 'rgba(6,10,26,0.62)');
    night.addColorStop(1, 'rgba(12,20,44,0.38)');
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    // 가까운 비구름: 도시보다 빨리 흐른다
    for (let i = 0; i < 7; i++) {
      const span = ARENA_HEIGHT + 500;
      const y = ((i * 263 + t * CLOUD_SPEED * (0.8 + (i % 3) * 0.2)) % span) - 250;
      const x = (i * 431 + 120) % ARENA_WIDTH;
      const k = 0.8 + (i % 3) * 0.3;
      ctx.fillStyle = `rgba(60,68,92,${0.28 + (i % 2) * 0.12})`;
      for (const [dx, dy, r] of [[0, 0, 90], [80, 16, 70], [-80, 20, 64], [24, -30, 60]]) {
        ctx.beginPath(); ctx.ellipse(x + dx * k, y + dy * k, r * k * 1.5, r * k, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawRain(time, reducedMotion);
  }

  /*
   * 4스테이지 도로 배경: 비 내리는 밤, 도시의 넓은 도로를 위에서 내려다본다. 모두 오른쪽으로 달리고 있으니
   * 차선 점선·가로등 불빛·젖은 노면의 반사가 계속 왼쪽으로 흘러간다. 위아래 끝은 갓길 난간과 건물 지붕.
   * 차선 경계(LANES)는 요원(위)·엄폐물 트럭·탱크·주인공(아래)이 각자 차선 하나씩 쓰게 나눴다.
   */
  const ROAD_SPEED = 900;     // 노면이 흘러가는 속도(초당)
  const ROAD_EDGE = 26;       // 위아래 갓길 두께
  const LANES = [180, 320, 440, 560, 680, 820];
  const CAR = { l: 150, w: 84 };

  function drawRoadBackground(time, reducedMotion) {
    const t = reducedMotion ? 0 : time;
    const asphalt = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
    asphalt.addColorStop(0, '#161A24');
    asphalt.addColorStop(0.5, '#1E2330');
    asphalt.addColorStop(1, '#161A24');
    ctx.fillStyle = asphalt;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    const scroll = (t * ROAD_SPEED) % 2000;
    // 젖은 노면에 비친 가로등 불빛(길게 번진 주황 빛)
    for (let i = 0; i < 6; i++) {
      for (const top of [true, false]) {
        const x = ((i * 400 + (top ? 0 : 200) - scroll) % 2400 + 2400) % 2400 - 400;
        const y = top ? ROAD_EDGE + 40 : ARENA_HEIGHT - ROAD_EDGE - 40;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 170);
        glow.addColorStop(0, 'rgba(255,190,100,0.22)');
        glow.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = glow;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1.8, 1);
        ctx.translate(-x, -y);
        ctx.fillRect(x - 170, y - 170, 340, 340);
        ctx.restore();
      }
    }
    // 네온 간판 반사(분홍·하늘색 번짐)
    for (let i = 0; i < 4; i++) {
      const x = ((i * 530 + 260 - scroll * 0.9) % 2120 + 2120) % 2120 - 260;
      const y = i % 2 ? 150 : ARENA_HEIGHT - 150;
      ctx.fillStyle = i % 2 ? 'rgba(255,70,170,0.07)' : 'rgba(70,230,255,0.07)';
      ctx.beginPath(); ctx.ellipse(x, y, 160, 46, 0, 0, Math.PI * 2); ctx.fill();
    }
    // 차선: 흰 점선이 왼쪽으로 흐른다(가운데 두 줄은 노란 중앙선 대신 굵은 흰 선)
    for (const [i, y] of LANES.entries()) {
      ctx.fillStyle = i === 2 || i === 3 ? 'rgba(255,214,110,0.55)' : 'rgba(235,240,250,0.55)';
      const dash = 90, gap = 70, period = dash + gap;
      const off = scroll % period;
      for (let x = -off; x < ARENA_WIDTH; x += period) ctx.fillRect(x, y - 3, dash, 6);
    }
    // 갓길: 위아래 난간과 그 너머 건물 지붕(어둡게), 난간 기둥이 흐른다
    for (const top of [true, false]) {
      const y0 = top ? 0 : ARENA_HEIGHT - ROAD_EDGE;
      ctx.fillStyle = '#0B0F1A';
      ctx.fillRect(0, y0, ARENA_WIDTH, ROAD_EDGE);
      const railY = top ? ROAD_EDGE - 4 : ARENA_HEIGHT - ROAD_EDGE + 2;
      ctx.fillStyle = '#8A93A3';
      ctx.fillRect(0, railY, ARENA_WIDTH, 3);
      ctx.fillStyle = '#5E6672';
      const off = (t * ROAD_SPEED) % 60;
      for (let x = -off; x < ARENA_WIDTH; x += 60) ctx.fillRect(x, top ? railY - 6 : railY, 4, 9);
      // 지붕 창문 불빛
      for (let i = 0; i < 30; i++) {
        const x = ((i * 97 - t * ROAD_SPEED * 0.97) % ARENA_WIDTH + ARENA_WIDTH) % ARENA_WIDTH;
        if ((i * 7) % 3 === 0) continue;
        ctx.fillStyle = i % 4 ? 'rgba(255,214,120,0.7)' : 'rgba(160,220,255,0.7)';
        ctx.fillRect(x, y0 + (top ? 5 : 10), 6, 6);
      }
    }
    // 바람에 날리는 물보라·속도선
    if (!reducedMotion) {
      ctx.strokeStyle = 'rgba(200,215,240,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const y = 40 + ((i * 211) % (ARENA_HEIGHT - 80));
        const x = ((i * 389 - time * ROAD_SPEED * 1.6) % (ARENA_WIDTH + 300) + ARENA_WIDTH + 300) % (ARENA_WIDTH + 300) - 150;
        ctx.moveTo(x, y); ctx.lineTo(x + 120, y);
      }
      ctx.stroke();
    }
    drawRain(time, reducedMotion, true);
  }

  /** 비: 비스듬히 빠르게 떨어지는 빗줄기(도로에서는 바닥에 튀는 물방울도). 번개가 가끔 번쩍인다. */
  function drawRain(time, reducedMotion, splash = false) {
    const t = reducedMotion ? 0 : time;
    ctx.strokeStyle = 'rgba(170,195,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 150; i++) {
      const sx = (i * 113) % ARENA_WIDTH;
      const y = ((i * 337 + t * RAIN_SPEED * (0.85 + (i % 5) * 0.06)) % (ARENA_HEIGHT + 80)) - 40;
      const x = (sx - y * 0.18 + ARENA_WIDTH * 2) % ARENA_WIDTH;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 34);
    }
    ctx.stroke();
    if (splash && !reducedMotion) {
      ctx.strokeStyle = 'rgba(190,210,255,0.4)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 40; i++) {
        const k = (time * 2.3 + i * 0.37) % 1;
        const x = (i * 271 + Math.floor(time * 2.3 + i * 0.37) * 577) % ARENA_WIDTH;
        const y = (i * 523 + Math.floor(time * 2.3 + i * 0.37) * 311) % ARENA_HEIGHT;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath(); ctx.ellipse(x, y, 4 + k * 12, 2 + k * 5, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (!reducedMotion) {
      const p = time % 7.3;
      const flash = p < 0.08 ? 0.45 : p > 0.18 && p < 0.26 ? 0.3 : 0;
      if (flash) {
        ctx.fillStyle = `rgba(220,230,255,${flash})`;
        ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      }
    }
  }

  /**
   * 위에서 본 달리는 자동차(오른쪽으로 달림). 지구방위팀은 파란 스포츠카, ISB는 검은 세단에 주황 줄.
   * 앞(오른쪽)으로 전조등 빛, 뒤(왼쪽)로 붉은 미등과 물보라. (x, y)는 지붕 가운데(그 위에 캐릭터가 선다).
   * parked(대교에 멈춰 선 차)면 흔들림·전조등 빛·물보라가 없다.
   */
  function drawCar(x, y, team, time, reducedMotion, alpha = 1, parked = false) {
    const { l, w } = CAR;
    const bob = reducedMotion || parked ? 0 : Math.sin(time * 11 + x * 0.05) * 1.5;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y + 10 + bob);
    if (!parked) drawCarBeam(l, w, reducedMotion);
    drawCarBody(l, w, team, time, reducedMotion);
    ctx.restore();
  }

  function drawCarBeam(l, w, reducedMotion) {
    // 전조등 빛
    const beam = ctx.createLinearGradient(l / 2, 0, l / 2 + 260, 0);
    beam.addColorStop(0, 'rgba(255,248,210,0.35)');
    beam.addColorStop(1, 'rgba(255,248,210,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(l / 2, -w / 2 + 10); ctx.lineTo(l / 2 + 260, -w / 2 - 40); ctx.lineTo(l / 2 + 260, w / 2 + 40); ctx.lineTo(l / 2, w / 2 - 10);
    ctx.closePath(); ctx.fill();
    // 뒤로 튀는 물보라
    if (!reducedMotion) {
      ctx.fillStyle = 'rgba(200,215,240,0.18)';
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(-l / 2 - 26 - Math.random() * 10, side * (w / 2 - 6), 36, 10, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawCarBody(l, w, team, time, reducedMotion) {
    // 그림자·바퀴
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.roundRect(-l / 2 + 6, -w / 2 + 10, l, w, 22); ctx.fill();
    ctx.fillStyle = '#0D0F14';
    for (const wx of [-l / 2 + 34, l / 2 - 40]) for (const side of [-1, 1]) ctx.fillRect(wx - 18, side * w / 2 - 7, 36, 14);
    // 차체
    const body = team === 'earth' ? ['#2E7BE0', '#1B4F99'] : ['#2A2D35', '#15171C'];
    const grad = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
    grad.addColorStop(0, body[0]);
    grad.addColorStop(0.5, body[1]);
    grad.addColorStop(1, body[0]);
    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-l / 2, -w / 2, l, w, 26); ctx.fill(); ctx.stroke();
    // 줄무늬(팀 색)
    ctx.fillStyle = team === 'earth' ? 'rgba(255,255,255,0.75)' : TEAM_COLOR.isb;
    ctx.fillRect(-l / 2 + 8, -6, l - 16, 5);
    ctx.fillRect(-l / 2 + 8, 3, l - 16, 5);
    // 앞뒤 유리(지붕은 가운데)
    ctx.fillStyle = 'rgba(120,170,230,0.55)';
    ctx.beginPath(); ctx.roundRect(l / 2 - 62, -w / 2 + 12, 26, w - 24, 8); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-l / 2 + 26, -w / 2 + 14, 20, w - 28, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-l / 2 + 50, -w / 2 + 10, l - 116, w - 20, 10); ctx.stroke();
    // 전조등·미등
    ctx.fillStyle = '#FFF7D6';
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(l / 2 - 6, side * (w / 2 - 14), 5, 9, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#FF3B30';
    for (const side of [-1, 1]) ctx.fillRect(-l / 2 + 1, side * (w / 2 - 14) - 8, 5, 16);
    // 경찰 경광등처럼 ISB 차 지붕엔 주황 경광등
    if (team === 'isb') {
      const on = reducedMotion ? 1 : (Math.floor(time * 6) % 2);
      ctx.fillStyle = on ? '#FF9D3F' : '#7A3A12';
      ctx.fillRect(-14, -w / 2 + 4, 28, 8);
    }
  }

  /**
   * 위에서 본 탱크(도로에서 전투기 대신). 무한궤도 두 줄, 몸체, 가운데 포탑에 위·아래로 뻗은 포신 두 개
   * (위아래 양쪽으로 포탄을 쏜다). 막 쐈을 때는 포구에 불꽃.
   */
  function drawTank(jet, time, reducedMotion) {
    const len = TANK_DRAW.l, w = TANK_DRAW.w;
    const flash = jet.fireTimer > TANK.missile.interval - 0.12;
    ctx.save();
    ctx.translate(jet.x, jet.y);
    ctx.scale(jet.dir, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.roundRect(-len / 2 + 8, -w / 2 + 12, len, w, 14); ctx.fill();
    // 무한궤도(움직이는 마디)
    const tread = reducedMotion ? 0 : (time * 140) % 16;
    for (const side of [-1, 1]) {
      const ty = side > 0 ? w / 2 - 22 : -w / 2;
      ctx.fillStyle = '#1C1F18';
      ctx.fillRect(-len / 2, ty, len, 22);
      ctx.fillStyle = '#3A3F33';
      for (let x = -len / 2 + tread; x < len / 2; x += 16) ctx.fillRect(x, ty + 2, 6, 18);
    }
    // 몸체
    ctx.fillStyle = '#56663F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-len / 2 + 14, -w / 2 + 16, len - 28, w - 32, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6E7F50';
    ctx.fillRect(len / 2 - 60, -w / 2 + 22, 34, w - 44);
    ctx.fillStyle = '#FFF7D6';
    for (const side of [-1, 1]) ctx.fillRect(len / 2 - 18, side * (w / 2 - 30) - 4, 6, 8);
    ctx.fillStyle = '#C0392B';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ISB', -len / 2 + 50, 0);
    // 포신 두 개(위·아래)와 포탑
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#3F4A2D';
      ctx.fillRect(-7, side > 0 ? 20 : -20 - 70, 14, 70);
      ctx.fillStyle = '#2A3120';
      ctx.fillRect(-9, side > 0 ? 82 : -92, 18, 10);
      if (flash) {
        ctx.fillStyle = '#FFD45E';
        ctx.beginPath(); ctx.arc(0, side * 104, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FF9D3F';
        ctx.beginPath(); ctx.arc(0, side * 104, 9, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#4B5A36';
    ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3A4529';
    ctx.beginPath(); ctx.arc(10, -6, 12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }


  /* ───────── 5스테이지 대교 · 대교 가는 길 ───────── */

  /** 눈: 천천히 흔들리며 내리는 눈송이(density배 많이). 동작 줄이기면 멈춘 눈송이. */
  function drawSnow(time, reducedMotion, density = 1) {
    const t = reducedMotion ? 0 : time;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const n = Math.round(130 * density);
    for (let i = 0; i < n; i++) {
      const r = 1.6 + (i % 4) * 0.9;
      const y = ((i * 263 + t * (60 + (i % 5) * 18)) % (ARENA_HEIGHT + 40)) - 20;
      const x = ((i * 157) % ARENA_WIDTH) + Math.sin(t * 0.9 + i) * 18;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  /** 눈더미(손그림의 구름 모양): (x, y) 가운데, 반지름 rx·ry */
  function drawSnowPile(x, y, rx, ry, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(40,50,70,0.25)';
    ctx.beginPath(); ctx.ellipse(x + 6, y + 8, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F4F7FB';
    ctx.strokeStyle = '#9FB0C6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.ellipse(x + Math.cos(a) * rx * 0.55, y + Math.sin(a) * ry * 0.45, rx * 0.5, ry * 0.65, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.ellipse(x - rx * 0.15, y - ry * 0.2, rx * 0.65, ry * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** 구멍(손그림의 동그라미): 눈길에 뚫린 깊은 구멍 */
  function drawHole(x, y, r) {
    ctx.fillStyle = '#E7EDF5';
    ctx.beginPath(); ctx.ellipse(x, y, r + 7, (r + 7) * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    g.addColorStop(0, '#05070C');
    g.addColorStop(1, '#2A3242');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  /** 가로등(위에서 봄): 기둥 머리와 노란 불빛. side는 등이 길 쪽으로 뻗는 방향(1 오른쪽, -1 왼쪽) */
  function drawLampTop(x, y, side) {
    const glow = ctx.createRadialGradient(x + side * 40, y, 0, x + side * 40, y, 130);
    glow.addColorStop(0, 'rgba(255,214,140,0.35)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x + side * 40 - 130, y - 130, 260, 260);
    ctx.strokeStyle = '#3A3F4D';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * 40, y); ctx.stroke();
    ctx.fillStyle = '#3A3F4D';
    ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFE7A6';
    ctx.beginPath(); ctx.ellipse(x + side * 44, y, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
  }

  /**
   * 대교 배경(위에서 봄): 강 위를 세로로 가로지르는 눈 덮인 다리 상판. 가운데에 노란 점선 중앙선, 양쪽 난간에 가로등과 눈더미.
   * open(0~1)만큼 다리 가운데(y = SHIP.y)가 벌어져 강이 보인다(들어 올린 상판 끝은 줄무늬 경고판).
   */
  function drawBridgeBackground(story, time, reducedMotion) {
    const t = reducedMotion ? 0 : time;
    const open = story?.bridge?.open ?? 0;
    // 강물: 짙은 남색, 잔물결이 오른쪽으로 흐른다
    ctx.fillStyle = '#0E1A2B';
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.strokeStyle = 'rgba(160,200,240,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const x = ((i * 211 + t * 40) % (ARENA_WIDTH + 80)) - 40, y = (i * 97) % ARENA_HEIGHT;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 12, y - 5, x + 24, y);
    }
    ctx.stroke();
    // 상판(벌어진 틈 위·아래 두 쪽)
    const gapH = BRIDGE_GAP * open;
    const halves = [[0, SHIP.y - gapH / 2], [SHIP.y + gapH / 2, ARENA_HEIGHT]];
    const { left, right } = BRIDGE_DECK;
    for (const [y0, y1] of halves) {
      if (y1 - y0 < 1) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(left + 8, y0 + 8, right - left, y1 - y0);
      const deck = ctx.createLinearGradient(left, 0, right, 0);
      deck.addColorStop(0, '#C9D3DF');
      deck.addColorStop(0.5, '#AEB9C7');
      deck.addColorStop(1, '#C9D3DF');
      ctx.fillStyle = deck;
      ctx.fillRect(left, y0, right - left, y1 - y0);
      // 바퀴 자국(눈길)
      ctx.fillStyle = 'rgba(90,100,120,0.18)';
      for (const x of [260, 330, 610, 680, 920, 990, 1270, 1340]) ctx.fillRect(x, y0, 18, y1 - y0);
      // 차선: 가운데 노란 점선(손그림), 양옆 흰 점선
      for (const [x, color] of [[ARENA_WIDTH / 2, 'rgba(255,214,90,0.9)'], [ARENA_WIDTH / 4 + 30, 'rgba(255,255,255,0.6)'], [ARENA_WIDTH * 0.75 - 30, 'rgba(255,255,255,0.6)']]) {
        ctx.fillStyle = color;
        for (let y = y0 + 20; y < y1 - 30; y += 90) ctx.fillRect(x - 5, y, 10, 50);
      }
      // 난간과 그 위 눈
      for (const x of [left, right - 14]) {
        ctx.fillStyle = '#5E6672';
        ctx.fillRect(x, y0, 14, y1 - y0);
        ctx.fillStyle = '#F4F7FB';
        ctx.fillRect(x + 2, y0, 10, y1 - y0);
      }
    }
    // 들어 올린 상판 끝: 노랑·검정 줄무늬 경고판(벌어질수록 두꺼워 보인다)
    if (open > 0.01) {
      for (const [y, dir] of [[SHIP.y - gapH / 2, -1], [SHIP.y + gapH / 2, 1]]) {
        const h = 26 * open;
        const yy = dir < 0 ? y - h : y;
        ctx.fillStyle = '#2A2E35';
        ctx.fillRect(left, yy, right - left, h);
        ctx.save();
        ctx.beginPath(); ctx.rect(left, yy, right - left, h); ctx.clip();
        ctx.fillStyle = '#FFC93C';
        for (let x = left - 40; x < right; x += 40) {
          ctx.beginPath(); ctx.moveTo(x, yy + h); ctx.lineTo(x + 20, yy + h); ctx.lineTo(x + 40, yy); ctx.lineTo(x + 20, yy); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      // 경고등
      const blink = reducedMotion || Math.floor(time * 4) % 2;
      ctx.fillStyle = blink ? '#FF3B30' : '#6A1A16';
      for (const x of [left + 30, right - 30]) for (const y of [SHIP.y - gapH / 2 - 40, SHIP.y + gapH / 2 + 40]) {
        ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 난간 가로등·눈더미(손그림처럼 양쪽 끝)
    for (const y of [150, 420, 640, 880]) {
      if (Math.abs(y - SHIP.y) < gapH / 2 + 20) continue;
      drawLampTop(left + 7, y, 1);
      drawLampTop(right - 7, y + 60, -1);
    }
    for (const [x, y] of [[left + 60, 300], [right - 70, 230], [left + 50, 760], [right - 60, 700]]) {
      if (Math.abs(y - SHIP.y) < gapH / 2 + 40) continue;
      drawSnowPile(x, y, 48, 22);
    }
    drawSnow(time, reducedMotion);
  }

  /** 다리 위에 멈춰 선 차(위에서 봄, 세로). 지구방위팀은 위쪽(ISB 쪽)을, ISB 차는 아래쪽을 본다. 지붕엔 눈이 쌓였다. */
  function drawParkedCar(x, y, team, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(team === 'earth' ? -Math.PI / 2 : Math.PI / 2);
    drawCar(0, -10, team, 0, true, alpha, true);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.roundRect(-30, -28, 52, 36, 10); ctx.fill();
    ctx.restore();
  }

  /** 배(위에서 봄): 긴 회색 선체, 갑판 위 함교, 가운데 포탑에서 위·아래로 대포. 막 쐈을 때 포구에 불꽃. 뒤로 하얀 물살. */
  function drawShip(jet, time, reducedMotion) {
    const len = SHIP.length, w = SHIP_W;
    const flash = jet.fireTimer > SHIP.missile.interval - 0.12;
    ctx.save();
    ctx.translate(jet.x, jet.y);
    ctx.scale(jet.dir, 1);
    // 물살
    ctx.fillStyle = 'rgba(230,240,255,0.35)';
    ctx.beginPath(); ctx.moveTo(-len / 2, -w / 2 + 10); ctx.lineTo(-len / 2 - 120, -w / 2 - 30); ctx.lineTo(-len / 2 - 120, w / 2 + 30); ctx.lineTo(-len / 2, w / 2 - 10); ctx.closePath(); ctx.fill();
    if (!reducedMotion) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 6; i++) {
        const k = (time * 1.5 + i / 6) % 1;
        ctx.beginPath(); ctx.arc(-len / 2 - k * 130, (i % 2 ? 1 : -1) * (w / 2 - 6 + k * 30), 5 + k * 6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 선체: 뱃머리(오른쪽)가 뾰족
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.moveTo(-len / 2 + 10, -w / 2 + 12); ctx.lineTo(len / 2 - 70, -w / 2 + 12); ctx.lineTo(len / 2 + 10, 12); ctx.lineTo(len / 2 - 70, w / 2 + 12); ctx.lineTo(-len / 2 + 10, w / 2 + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5B6573';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-len / 2, -w / 2); ctx.lineTo(len / 2 - 80, -w / 2); ctx.lineTo(len / 2, 0); ctx.lineTo(len / 2 - 80, w / 2); ctx.lineTo(-len / 2, w / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7C8796';
    ctx.beginPath(); ctx.moveTo(-len / 2 + 14, -w / 2 + 14); ctx.lineTo(len / 2 - 90, -w / 2 + 14); ctx.lineTo(len / 2 - 26, 0); ctx.lineTo(len / 2 - 90, w / 2 - 14); ctx.lineTo(-len / 2 + 14, w / 2 - 14); ctx.closePath(); ctx.fill();
    // 함교와 ISB 표시, 갑판의 눈
    ctx.fillStyle = '#3F4752';
    ctx.beginPath(); ctx.roundRect(-len / 2 + 50, -30, 90, 60, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(160,210,255,0.7)';
    ctx.fillRect(-len / 2 + 120, -22, 12, 44);
    ctx.fillStyle = '#C0392B';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ISB', len / 2 - 120, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (const [x, y] of [[-60, -40], [40, 38], [140, -36]]) { ctx.beginPath(); ctx.ellipse(x, y, 26, 8, 0, 0, Math.PI * 2); ctx.fill(); }
    // 대포 두 문(위·아래)과 포탑
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#2E343C';
      ctx.fillRect(-8, side > 0 ? 18 : -18 - 62, 16, 62);
      if (flash) {
        ctx.fillStyle = '#FFD45E';
        ctx.beginPath(); ctx.arc(0, side * 90, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FF9D3F';
        ctx.beginPath(); ctx.arc(0, side * 90, 10, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#4A535F';
    ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /** 존슨 요원의 빨간 조준선: 곧 쏠 저격 방향. 쏠 때가 가까울수록 진하고 굵어진다. */
  function drawSniperLines(lines, k, time, reducedMotion) {
    const blink = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(time * 30);
    for (const a of lines.angles) {
      const dist = 1500;
      const x1 = lines.x + Math.cos(a) * 40, y1 = lines.y + Math.sin(a) * 40;
      const x2 = lines.x + Math.cos(a) * dist, y2 = lines.y + Math.sin(a) * dist;
      ctx.strokeStyle = `rgba(255,30,30,${(0.2 + 0.25 * k) * blink})`;
      ctx.lineWidth = 10 + 8 * k;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,40,40,${(0.55 + 0.45 * k) * blink})`;
      ctx.lineWidth = 2 + 2 * k;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  }

  /** 존슨 요원의 저격총: 요원 1 그림 위에 긴 총열·조준경을 조준 방향으로 덧그린다. */
  function drawSniperRifle(p) {
    const s = p.scale ?? 1;
    ctx.save();
    ctx.translate(p.x + Math.cos(p.aim) * 14 * s, p.y - 8 * s + Math.sin(p.aim) * 14 * s);
    ctx.rotate(p.aim);
    if (Math.cos(p.aim) < 0) ctx.scale(1, -1);
    ctx.scale(s, s);
    ctx.fillStyle = '#2A2E35';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-26, -6, 52, 12, 3); ctx.fill(); ctx.stroke();
    ctx.fillRect(26, -2.5, 46, 5);
    ctx.fillStyle = '#5B3A22';
    ctx.beginPath(); ctx.moveTo(-26, -6); ctx.lineTo(-46, -2); ctx.lineTo(-46, 10); ctx.lineTo(-26, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.roundRect(-8, -14, 28, 8, 3); ctx.fill();
    ctx.fillStyle = '#FF3B30';
    ctx.beginPath(); ctx.arc(20, -10, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /**
   * 대교 가는 길(위에서 봄): 눈 내리는 밤길이 아래로 흘러간다(차는 위로 달림). 손그림처럼 가운데 노란 점선, 양쪽 갓길에 가로등과 눈더미.
   * 길 위 구멍·눈더미, 각자의 차, 끝에는 대교 입구(탑과 줄). 위쪽에 대교까지 남은 거리 막대.
   */
  function drawDrive(match, cut, time, reducedMotion) {
    const { left, right } = DRIVE_ROAD;
    const scroll = cut.dist;
    const screenY = (d) => DRIVE_Y - (d - scroll);
    // 갓길(눈밭)과 길
    ctx.fillStyle = '#DCE4EE';
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.fillStyle = '#C6D0DC';
    for (let i = 0; i < 40; i++) {
      const y = ((i * 173 + scroll) % (ARENA_HEIGHT + 100)) - 50;
      const x = i % 2 ? (i * 37) % (left - 60) + 20 : right + 40 + (i * 53) % (ARENA_WIDTH - right - 80);
      ctx.beginPath(); ctx.ellipse(x, y, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
    const road = ctx.createLinearGradient(left, 0, right, 0);
    road.addColorStop(0, '#9AA5B4');
    road.addColorStop(0.5, '#8693A3');
    road.addColorStop(1, '#9AA5B4');
    ctx.fillStyle = road;
    ctx.fillRect(left, 0, right - left, ARENA_HEIGHT);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(left, 0, 18, ARENA_HEIGHT);
    ctx.fillRect(right - 18, 0, 18, ARENA_HEIGHT);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(left, 0); ctx.lineTo(left, ARENA_HEIGHT); ctx.moveTo(right, 0); ctx.lineTo(right, ARENA_HEIGHT); ctx.stroke();
    // 가운데 노란 점선(아래로 흐름)
    ctx.fillStyle = 'rgba(255,214,90,0.9)';
    const cx = (left + right) / 2;
    for (let y = (scroll % 120) - 120; y < ARENA_HEIGHT; y += 120) ctx.fillRect(cx - 6, y, 12, 60);
    // 갓길 가로등·눈더미(흐름)
    for (let i = 0; i < 6; i++) {
      const y = ((i * 260 + scroll) % 1560) - 180;
      drawLampTop(left - 26, y, 1);
      drawLampTop(right + 26, y + 130, -1);
      drawSnowPile(left - 120, y + 70, 60, 28);
      drawSnowPile(right + 120, y + 200, 60, 28);
    }
    // 장애물
    for (const o of cut.obstacles) {
      const y = screenY(o.d);
      if (y < -80 || y > ARENA_HEIGHT + 80) continue;
      if (o.kind === 'hole') drawHole(o.x, y, o.r);
      else drawSnowPile(o.x, y, o.rx, o.ry);
    }
    // 대교 입구: 길 끝에 커다란 탑 두 개와 늘어진 줄, 그 너머 다리 상판
    const by = screenY(cut.length);
    if (by > -400) {
      // 입구 너머: 양옆은 강, 상판 양쪽에 눈 덮인 난간
      ctx.fillStyle = '#0E1A2B';
      ctx.fillRect(0, by - 1200, left - 40, 1200);
      ctx.fillRect(right + 40, by - 1200, ARENA_WIDTH - right - 40, 1200);
      ctx.fillStyle = '#AEB9C7';
      ctx.fillRect(left - 40, by - 1200, right - left + 80, 1200);
      for (const x of [left - 40, right + 26]) {
        ctx.fillStyle = '#5E6672';
        ctx.fillRect(x, by - 1200, 14, 1200);
        ctx.fillStyle = '#F4F7FB';
        ctx.fillRect(x + 2, by - 1200, 10, 1200);
      }
      ctx.fillStyle = 'rgba(255,214,90,0.9)';
      for (let y = by - 40; y > by - 1200; y -= 90) ctx.fillRect(cx - 5, y - 50, 10, 50);
      for (const x of [left - 40, right + 40]) {
        ctx.fillStyle = '#7A3A2A';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.roundRect(x - 34, by - 60, 68, 90, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#F4F7FB';
        ctx.fillRect(x - 30, by - 60, 60, 12);
      }
      ctx.strokeStyle = 'rgba(70,80,95,0.9)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(left - 40, by - 20); ctx.quadraticCurveTo(cx, by + 60, right + 40, by - 20); ctx.stroke();
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#7A3A2A';
      ctx.strokeText('대교', cx, by - 110);
      ctx.fillText('대교', cx, by - 110);
    }
    // 차와 그 위의 주인공
    for (const car of cut.cars) {
      const p = match.players.find((q) => q.id === car.id);
      if (!p) continue;
      const wob = reducedMotion ? 0 : (car.bump > 0 ? Math.sin(time * 60) * 6 : 0) + (car.skid > 0 ? Math.sin(time * 25) * 0.25 : 0);
      ctx.save();
      ctx.translate(car.x, DRIVE_Y);
      ctx.rotate(-Math.PI / 2 + car.steer * 0.12 + (car.skid > 0 ? wob : 0));
      if (car.safe > 0 && !reducedMotion && Math.floor(time * 12) % 2) ctx.globalAlpha = 0.55;
      drawCar(0, car.bump > 0 ? wob - 10 : -10, 'earth', time, reducedMotion);
      ctx.restore();
      drawPlayer({ ...p, x: car.x, y: DRIVE_Y + 6, aim: -Math.PI / 2, alive: true, hurt: p.hurt },
        { moveAxis: 0, aiming: false }, time, reducedMotion);
    }
    drawSnow(time, reducedMotion, 1.2);
    // 남은 거리 막대
    const k = Math.min(1, cut.dist / cut.length);
    const bw = 520, bx = ARENA_WIDTH / 2 - bw / 2, byy = 46;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(bx - 14, byy - 22, bw + 84, 44, 22); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#C6D0DC';
    ctx.beginPath(); ctx.roundRect(bx, byy - 8, bw, 16, 8); ctx.fill();
    ctx.fillStyle = TEAM_COLOR.earth;
    ctx.beginPath(); ctx.roundRect(bx, byy - 8, Math.max(16, bw * k), 16, 8); ctx.fill();
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('대교', bx + bw + 16, byy + 1);
  }

  /** 건 카타 수련장 배경(옆에서 봄): 지구방위팀 훈련장. 벽의 과녁·안내판, 매트 바닥, 천장 조명 */
  function drawKataDojo(time, reducedMotion) {
    const wall = ctx.createLinearGradient(0, 0, 0, KATA_FLOOR);
    wall.addColorStop(0, '#26364F');
    wall.addColorStop(1, '#3B5072');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    // 벽 패널 줄
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 4;
    for (let x = 0; x < ARENA_WIDTH; x += 200) { ctx.beginPath(); ctx.moveTo(x, 230); ctx.lineTo(x, KATA_FLOOR); ctx.stroke(); }
    // 천장 조명(깜빡이지 않는 줄 조명)
    for (const x of [300, 800, 1300]) {
      const glow = ctx.createRadialGradient(x, 240, 0, x, 240, 260);
      glow.addColorStop(0, 'rgba(255,255,230,0.25)');
      glow.addColorStop(1, 'rgba(255,255,230,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 260, 230, 520, 400);
      ctx.fillStyle = '#F4F1E8';
      ctx.fillRect(x - 90, 226, 180, 10);
    }
    // 벽의 과녁 둘
    for (const [x, y] of [[180, 420], [1420, 420]]) {
      for (const [r, c] of [[70, '#F4F1E8'], [52, '#D9443A'], [34, '#F4F1E8'], [16, '#D9443A']]) {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 안내판
    ctx.fillStyle = '#1E2228';
    ctx.beginPath(); ctx.roundRect(ARENA_WIDTH / 2 - 210, 290, 420, 70, 12); ctx.fill();
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFD45E';
    ctx.fillText('지구방위팀 훈련장', ARENA_WIDTH / 2, 326);
    // 매트 바닥
    ctx.fillStyle = '#2E6B4F';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, ARENA_HEIGHT - KATA_FLOOR);
    ctx.fillStyle = '#3F8A66';
    for (let x = 0; x < ARENA_WIDTH; x += 160) ctx.fillRect(x, KATA_FLOOR, 150, 14);
    ctx.fillStyle = '#F4F1E8';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, 4);
  }

  /** 대교 칼싸움 배경(옆에서 봄): 눈 내리는 밤, 다리 철골과 늘어진 줄, 눈 덮인 상판 */
  function drawKataBridge(time, reducedMotion) {
    const sky = ctx.createLinearGradient(0, 0, 0, KATA_FLOOR);
    sky.addColorStop(0, '#0A1022');
    sky.addColorStop(1, '#2C3B5C');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    // 먼 도시 불빛과 강
    for (const b of KATA_CITY) {
      const top = KATA_FLOOR - 60 - b.h * 0.6;
      ctx.fillStyle = '#141B30';
      ctx.fillRect(b.x, top, b.w, KATA_FLOOR - top);
    }
    // 탑과 줄
    ctx.strokeStyle = '#7A3A2A';
    ctx.lineWidth = 34;
    for (const x of [260, 1340]) { ctx.beginPath(); ctx.moveTo(x, 90); ctx.lineTo(x, KATA_FLOOR); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(200,210,225,0.7)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-100, 140); ctx.quadraticCurveTo(260, 60, 260, 100); ctx.quadraticCurveTo(800, 520, 1340, 100); ctx.quadraticCurveTo(1340, 60, 1700, 140); ctx.stroke();
    ctx.lineWidth = 2;
    for (let x = 300; x < 1320; x += 60) {
      const k = (x - 260) / 1080;
      const y = 100 + 4 * 210 * k * (1 - k);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, KATA_FLOOR - 40); ctx.stroke();
    }
    // 난간과 눈 덮인 상판
    ctx.fillStyle = '#5E6672';
    ctx.fillRect(0, KATA_FLOOR - 50, ARENA_WIDTH, 10);
    for (let x = 0; x < ARENA_WIDTH; x += 70) ctx.fillRect(x, KATA_FLOOR - 50, 6, 50);
    ctx.fillStyle = '#AEB9C7';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, ARENA_HEIGHT - KATA_FLOOR);
    ctx.fillStyle = '#F4F7FB';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, 14);
    drawSnow(time, reducedMotion, 1.3);
  }

  /** 위에서 본 낙하산: (x, y) 가운데 둥근 덮개(빨강·흰 조각 8개). s는 크기 배율, alpha는 투명도 */
  function drawChuteTop(x, y, s, alpha) {
    if (alpha <= 0.01) return;
    const r = 64 * s;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#F4F1E8' : '#D9443A';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(x, y, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /**
   * 낙하산: 캐릭터(x, y) 위로 펼쳐진 붉은·흰 줄무늬 덮개와 줄. open(0~1)만큼 펼쳐지고, s는 크기 배율.
   */
  function drawChute(x, y, s, open, alpha = 1) {
    if (open <= 0.01) return;
    const cw = 150 * s * (0.3 + 0.7 * open), ch = 70 * s * open, cy = y - 120 * s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(230,235,245,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const k of [-1, -0.5, 0.5, 1]) { ctx.moveTo(x + k * cw / 2, cy); ctx.lineTo(x + k * 10 * s, y - 20 * s); }
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, cy, cw / 2, ch, 0, Math.PI, 0);
    ctx.closePath();
    ctx.clip();
    const n = 6;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#F4F1E8' : '#D9443A';
      ctx.fillRect(x - cw / 2 + (cw / n) * i, cy - ch, cw / n + 1, ch + 2);
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, cy, cw / 2, ch, 0, Math.PI, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 낙하산 컷씬: 하늘에서는 라이트닝에서 뛰어내린 주인공이 작아지며(떨어지며) 낙하산을 펴고, 라이트닝은 위로 날아간다.
   * 도로로 바뀐 뒤에는 각자의 차가 달리고, 주인공이 낙하산을 타고 내려와 지붕에 내려앉으면 낙하산이 접히며 뒤로 날아간다.
   */
  function drawParachuteCutscene(match, cut, time, reducedMotion) {
    for (const h of cut.heroes) {
      const p = match.players.find((q) => q.id === h.id);
      if (!p) continue;
      const pose = (x, y, scale) => ({
        ...p, plane: false, alive: true, hurt: 0, x, y, scale, aim: -Math.PI / 2,
        weapon: p.ground?.primary ?? p.primary, primaryOnly: true,
      });
      if (!cut.switched) {
        if (h.planeAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = h.planeAlpha;
          drawLightning(h.planeX, h.planeY, 0, 0.95, time, reducedMotion);
          ctx.restore();
        }
        if (!h.jumped) continue;
        drawChute(h.x, h.y, h.scale, h.chute);
        drawPlayer(pose(h.x, h.y, (p.ground?.scale ?? 1) * h.scale), { moveAxis: 0, aiming: false }, time, reducedMotion);
        continue;
      }
      drawCar(h.toX, RAIL_Y.earth, 'earth', time, reducedMotion);
      if (h.landed) {
        // 접히며 뒤로 날아가는 낙하산
        drawChute(h.x - (1 - h.chute) * 260, h.y - (1 - h.chute) * 40, 1, h.chute, h.chute);
      } else {
        drawChute(h.x, h.y, 1, h.chute);
      }
      drawPlayer(pose(h.x, h.y, p.scale), { moveAxis: 0, aiming: false }, time, reducedMotion);
    }
  }

  /** 위에서 본 헬리콥터·건쉽. 기수는 dir 쪽(-1이면 왼쪽). 그림자 → 동체 → 회전 날개 순. */
  function drawCarrier(c, time, reducedMotion) {
    const gunship = c.kind === 'gunship';
    const k = (gunship ? 1.35 : 1) * (c.scale ?? 1); // scale: 공중전 적 건쉽은 작게
    const body = gunship ? '#4B5A44' : '#5E7FA3';
    const dark = gunship ? '#323C2E' : '#3E5876';
    const down = c.state === 'down';
    const fade = down ? Math.max(0, 1 - c.fall / 1.4) : 1;
    const rotor = reducedMotion ? 0.6 : time * (down ? 9 : 22);
    ctx.save();
    ctx.globalAlpha = fade;
    // 그림자(하늘 높이 떠 있음)
    ctx.fillStyle = 'rgba(48,53,62,0.18)';
    ctx.beginPath();
    ctx.ellipse(c.x + 34, c.y + 64, 96 * k, 34 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.scale(k, k); // 기수는 왼쪽(-x)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4 / k;
    ctx.lineJoin = 'round';
    // 꼬리(오른쪽으로 길게) + 꼬리 날개
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.roundRect(30, -8, 112, 16, 6); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(128, -26, 14, 52, 5); ctx.fill(); ctx.stroke();
    // 꼬리 회전 날개
    ctx.save();
    ctx.translate(135, 30);
    ctx.rotate(rotor * 1.6);
    ctx.lineWidth = 3 / k;
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
    ctx.restore();
    if (gunship) {
      // 건쉽: 짧은 날개 + 로켓 포드 + 기수 기관포
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.roundRect(-12, -62, 26, 124, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2A2E35';
      for (const y of [-58, 40]) { ctx.beginPath(); ctx.roundRect(-30, y, 46, 18, 8); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.roundRect(-98, -5, 30, 10, 3); ctx.fill(); ctx.stroke();
    }
    // 동체
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(-6, 0, 72, 36, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // 조종석 유리(기수 쪽)
    ctx.fillStyle = '#9FD3F2';
    ctx.beginPath();
    ctx.ellipse(-44, 0, 24, 22, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // 문(요원이 내리는 곳)과 표식
    ctx.fillStyle = dark;
    ctx.fillRect(-4, -34, 34, 8);
    ctx.fillRect(-4, 26, 34, 8);
    ctx.fillStyle = '#D56A26';
    ctx.font = `bold ${gunship ? 14 : 16}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ISB', 18, 1);
    // 주 회전 날개: 흐릿한 원판 + 날개 2(건쉽 4)장
    ctx.fillStyle = 'rgba(48,53,62,0.12)';
    ctx.beginPath(); ctx.arc(0, 0, 112, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.rotate(rotor);
    ctx.fillStyle = '#30353E';
    const blades = gunship ? 4 : 2;
    for (let i = 0; i < blades; i++) {
      ctx.rotate(Math.PI * 2 / blades);
      ctx.fillRect(-4, -112, 8, 112);
    }
    ctx.restore();
    ctx.fillStyle = '#C9CDD2';
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    // 격추: 불길과 연기
    if (down) {
      ctx.save();
      ctx.globalAlpha = fade;
      for (let i = 0; i < 4; i++) {
        const r = 26 + i * 10 + (reducedMotion ? 0 : Math.sin(time * 20 + i) * 4);
        ctx.fillStyle = i % 2 ? 'rgba(255,157,63,0.7)' : 'rgba(80,80,80,0.45)';
        ctx.beginPath(); ctx.arc(c.x - 20 + i * 18, c.y - 10 - i * 8, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * 복도 엘리베이터(기획서 그림처럼 정면에서 본 모습): 위쪽 벽 가운데 두 짝 문(◁ ▷)과 오른쪽 호출 버튼.
   * open(0~1)만큼 문이 양옆으로 열리고 안쪽 불빛이 보인다. 열려 있는 동안 버튼이 켜진다.
   */
  function drawElevator(e) {
    const { x, w } = ELEVATOR;
    const left = x - w / 2, top = 2, h = 62;
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    // 안쪽(문이 열리면 보임)
    ctx.fillStyle = '#FFE9A8';
    ctx.fillRect(left, top, w, h);
    ctx.fillStyle = 'rgba(255,212,94,0.5)';
    ctx.fillRect(left + 10, top + 8, w - 20, 12);
    // 문 두 짝
    const half = w / 2, slide = half * 0.92 * e.open;
    ctx.fillStyle = '#AEB6BF';
    ctx.lineWidth = 3;
    for (const [dx, sign] of [[0, -1], [half, 1]]) {
      const dxs = left + dx + sign * slide;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, w, h);
      ctx.clip();
      ctx.fillRect(dxs, top, half, h);
      ctx.strokeRect(dxs, top, half, h);
      // ◁ ▷ 표시
      ctx.fillStyle = INK;
      const cx = dxs + half / 2, cy = top + h / 2;
      ctx.beginPath();
      ctx.moveTo(cx - sign * 9, cy - 10); ctx.lineTo(cx + sign * 9, cy); ctx.lineTo(cx - sign * 9, cy + 10);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#AEB6BF';
    }
    // 문틀
    ctx.lineWidth = 5;
    ctx.strokeRect(left, top, w, h);
    // 호출 버튼 판
    ctx.fillStyle = '#DADDE1';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(left + w + 14, top + 12, 18, 38, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = e.open > 0 || e.target > 0 ? '#FFB23F' : '#F5F5F5';
    for (const by of [top + 22, top + 38]) {
      ctx.beginPath(); ctx.arc(left + w + 23, by, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  /**
   * 복도 벽 포탑(기획서 그림처럼 삼각대 위 상자 + 포신). 포신은 플레이어를 따라 돈다.
   * 쏘는 동안 빨간 불이 깜빡이고, 다시 쏘기 1.5초 전부터 노란 경고 원이 깜빡인다.
   */
  function drawTurret(t, story, time, reducedMotion) {
    const firing = story.turretFiring && story.phase === 'fight';
    const warning = !story.turretFiring && story.phase === 'fight' && story.turretTimer < 1.5;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    // 삼각대
    for (const a of [-0.5, 0, 0.5]) {
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(Math.sin(a) * 30 - t.dir * 8, 44); ctx.stroke();
    }
    if (warning && (reducedMotion || Math.sin(time * 18) > 0)) {
      ctx.strokeStyle = '#FFB23F';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
    }
    // 포신(조준 방향)
    ctx.save();
    ctx.rotate(t.aim);
    ctx.fillStyle = '#4A505A';
    ctx.beginPath(); ctx.roundRect(8, -6, 40, 12, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2A2E35';
    ctx.beginPath(); ctx.arc(50, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    // 몸통 상자
    ctx.fillStyle = '#7D8A99';
    ctx.beginPath(); ctx.roundRect(-22, -16, 40, 30, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = firing && (reducedMotion || Math.sin(time * 20) > 0) ? '#FF3B30' : '#7A2A33';
    ctx.beginPath(); ctx.arc(-t.dir * 10, -24, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /** 천장이 무너지기 직전: 떨어질 자리에 커지는 그림자와 떨어지는 먼지 */
  function drawCeiling(c, time, reducedMotion) {
    const k = Math.min(1, c.t / CRACK_TIME);
    ctx.fillStyle = `rgba(48,53,62,${0.1 + 0.3 * k})`;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 30, 40 + 90 * k, 16 + 30 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9C978E';
    for (let i = 0; i < 10; i++) {
      const fall = reducedMotion ? 0.5 : (time * 1.6 + i * 0.37) % 1;
      const x = c.x + Math.sin(i * 2.3) * (40 + 70 * k), y = c.y - 60 + fall * 120;
      ctx.globalAlpha = (1 - fall) * k;
      ctx.fillRect(x - 3, y - 3, 6 + (i % 3) * 2, 6);
    }
    ctx.globalAlpha = 1;
  }

  /** 스토리 모드 하늘: 헬리콥터·건쉽, 헬리콥터를 격추하는 전투기와 미사일 */
  function drawStoryCraft(story, time, reducedMotion) {
    if (story.carrier) drawCarrier(story.carrier, time, reducedMotion);
    if (story.missile) {
      const m = story.missile;
      ctx.fillStyle = '#FFB23F';
      ctx.beginPath(); ctx.moveTo(m.x - 16, m.y - 5); ctx.lineTo(m.x - 34, m.y); ctx.lineTo(m.x - 16, m.y + 5); ctx.fill();
      ctx.fillStyle = '#D9443A';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.x + 20, m.y); ctx.lineTo(m.x + 10, m.y - 7); ctx.lineTo(m.x - 16, m.y - 7); ctx.lineTo(m.x - 16, m.y + 7); ctx.lineTo(m.x + 10, m.y + 7);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (story.jet) drawJet(story.jet);
  }

  /** 스토리 모드 안내: 왼쪽 가운데 웨이브 표시 + 웨이브 시작·클리어 때 가운데 큰 글씨 */
  function drawStoryHud(story) {
    const index = currentWave(story);
    const wave = WAVES[index];
    const { n, total } = stageProgress(index);
    // 연속 플레이: 몇 번째 웨이브인지와 받은 보상
    const text = story.endless ? `${endlessLabel(story)} · 레벨 +${story.endless.cleared} · 코인 +${story.endless.rewards}${ENDLESS.reward > 1 ? ` (다음 코인까지 ${ENDLESS.reward - (story.endless.cleared % ENDLESS.reward)}웨이브)` : ' (웨이브마다 코인 +1)'}`
      : `${waveLabel(index)} (${n}/${total})`;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 24;
    ctx.fillStyle = wave.boss ? '#B3261E' : TEAM_COLOR.isb;
    ctx.beginPath();
    ctx.roundRect(36, ARENA_HEIGHT / 2 - 18, w, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(text, 48, ARENA_HEIGHT / 2 + 1);

    const b = story.banner;
    if (!b) return;
    // 들어올 때 커지고 나갈 때 흐려진다
    const fadeIn = Math.min(1, b.t / 0.25), fadeOut = Math.min(1, (b.duration - b.t) / 0.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut));
    ctx.translate(ARENA_WIDTH / 2, 330);
    const s = 0.8 + 0.2 * fadeIn;
    ctx.scale(s, s);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = b.text.includes('보스') || b.text.includes('경고') ? '#B3261E' : INK;
    ctx.strokeText(b.text, 0, 0);
    ctx.fillText(b.text, 0, 0);
    if (b.sub) {
      ctx.font = 'bold 32px system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.fillStyle = INK;
      ctx.strokeText(b.sub, 0, 70);
      ctx.fillText(b.sub, 0, 70);
    }
    ctx.restore();
  }

  /**
   * 엔딩 컷씬의 스미스 요원과 총알. 스미스 요원은 달릴 때 잔상이 남고, 차인 뒤에는 빙글빙글 돌며
   * 건물 밖으로 날아가 작아지며(아래로 떨어지며) 사라진다.
   */
  function drawCutsceneActors(match, cut, time, reducedMotion) {
    const boss = match.players.find((p) => p.id === cut.bossId);
    const { smith } = cut;
    const { img, anchor } = assets[boss.characterId];
    const facing = cut.hero.x < smith.x ? -1 : 1;
    const sprite = (x, y, alpha) => {
      const size = SPRITE_SIZE * smith.scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(smith.angle);
      // 쓰러졌다가 일어나는 모습: 처음엔 옆으로 누워 있다
      ctx.rotate((1 - smith.standing) * Math.PI / 2);
      ctx.scale(facing, 1);
      ctx.drawImage(img, -anchor[0] * size, -anchor[1] * size, size, size);
      ctx.restore();
    };
    if (!reducedMotion) smith.trail.forEach((p, i) => sprite(p.x, p.y, smith.alpha * 0.25 * (1 - i / smith.trail.length)));
    if (!cut.kicked) {
      // 보스의 붉은 기운
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 8);
      ctx.fillStyle = `rgba(217,68,58,${0.15 + 0.15 * pulse})`;
      ctx.beginPath();
      ctx.arc(smith.x, smith.y, boss.radius + 30, 0, Math.PI * 2);
      ctx.fill();
    }
    sprite(smith.x, smith.y, smith.alpha);

    const { img: bullet } = assets.bullet;
    for (const b of cut.bullets) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      ctx.drawImage(bullet, -16, -8, 32, 16);
      ctx.restore();
    }
  }

  /**
   * 계단 컷씬의 문: 옥상에서는 계단실(배경 그림의 작은 건물) 문이 열려 어두운 계단이 보이고,
   * 복도에서는 왼쪽 벽 아래쪽 문이 열린다. 문 위에 '계단' 표지.
   */
  function drawStairsDoor(cut, stage) {
    const roof = stage !== 'corridor';
    const d = roof ? ROOF_STAIRS : CORRIDOR_STAIRS;
    const x = d.x - d.w / 2, y = d.y - d.h / 2;
    ctx.save();
    // 열린 문 안쪽: 어두운 계단
    ctx.fillStyle = '#1E2228';
    ctx.fillRect(x, y, d.w, d.h);
    ctx.strokeStyle = '#5E6672';
    ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      if (roof) { ctx.moveTo(x + 6, y + (d.h * i) / 4); ctx.lineTo(x + d.w - 6, y + (d.h * i) / 4); }
      else { ctx.moveTo(x + (d.w * i) / 4, y + 6); ctx.lineTo(x + (d.w * i) / 4, y + d.h - 6); }
      ctx.stroke();
    }
    // 문짝: 열리는 만큼 접힌다
    ctx.fillStyle = '#8A5A2B';
    if (roof) ctx.fillRect(x, y, d.w * (1 - cut.door * 0.85), d.h);
    else ctx.fillRect(x, y, d.w, d.h * (1 - cut.door * 0.85));
    // '계단' 표지
    const sx = roof ? d.x : d.x + 46, sy = roof ? y - 22 : y - 18;
    ctx.fillStyle = '#2E9E5B';
    ctx.beginPath(); ctx.roundRect(sx - 34, sy - 13, 68, 26, 6); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(roof ? '계단 ▼' : '계단', sx, sy + 1);
    ctx.restore();
  }

  /** 라이트닝 컷씬(옥상): 무전하는 주인공과 날아와 머무는 라이트닝(이륙하며 커짐) */
  function drawLightningCutscene(match, cut, inputs, time, reducedMotion) {
    const hero = match.players.find((p) => p.id === cut.hero.id);
    if (hero && cut.scene === 'roof' && cut.hero.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = cut.hero.alpha;
      drawPlayer({ ...hero, plane: false, x: cut.hero.x, y: cut.hero.y, aim: -Math.PI / 2, hurt: 0, alive: true }, { moveAxis: 0, aiming: false }, time, reducedMotion);
      ctx.restore();
    }
    if (cut.plane.visible) drawLightning(cut.plane.x, cut.plane.y, cut.plane.angle + Math.PI / 2, cut.plane.scale, time, reducedMotion);
  }

  /** 컷씬: 위아래 검은 띠(영화처럼)와 아래 띠의 자막 */
  function drawLetterbox(cut) {
    const k = Math.min(1, cut.t / 0.5);
    const h = 70 * k;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, ARENA_WIDTH, 22 * k); // 위 띠는 얇게(ISB 레일의 스미스 요원이 가리지 않게)
    ctx.fillRect(0, ARENA_HEIGHT - h, ARENA_WIDTH, h);
    if (!cut.caption || k < 1) return;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(cut.caption, ARENA_WIDTH / 2, ARENA_HEIGHT - h / 2);
  }

  /** 킬캠 카메라 목표: 장면의 focus(쓰러진 요원·주인공)와 zoom. 킬캠이 아니면 전체 화면. */
  function moveCamera(killcam, dt, reducedMotion) {
    const shot = killcam?.shot;
    const focus = shot?.focus ? killcam[shot.focus] : null;
    const target = focus ? { x: focus.x, y: focus.y, z: shot.zoom } : { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, z: 1 };
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    cam.x += (target.x - cam.x) * k;
    cam.y += (target.y - cam.y) * k;
    cam.z += (target.z - cam.z) * k;
  }

  /** 킬캠 중 경기장 위(카메라와 함께 확대)에 그리는 것: 무전기와 말풍선, 주인공 둘레의 반짝이 */
  function drawKillcamWorld(match, k, time, reducedMotion) {
    const mode = k.shot.mode;
    if (mode === 'radio') {
      const { x, y } = k.victim;
      // 바닥에 누운 요원 손의 무전기
      ctx.fillStyle = '#30353E';
      ctx.fillRect(x + 26, y - 8, 14, 24);
      ctx.strokeStyle = '#30353E';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 36, y - 8); ctx.lineTo(x + 40, y - 24); ctx.stroke();
      const blink = reducedMotion || Math.sin(time * 12) > 0;
      ctx.fillStyle = blink ? '#FF3B30' : '#7A2A33';
      ctx.beginPath(); ctx.arc(x + 33, y - 2, 3, 0, Math.PI * 2); ctx.fill();
    }
    // 말풍선(무전·도발)
    if (k.shot.bubble) {
      const { x, y } = k.victim;
      const text = k.shot.bubble;
      ctx.font = 'bold 22px system-ui, sans-serif';
      const w = ctx.measureText(text).width + 24;
      const bx = x + 50, by = y + 30;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(bx, by, w, 38, 12); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 10, by); ctx.lineTo(x + 38, y + 14); ctx.lineTo(bx + 26, by); ctx.fill();
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 12, by + 20);
    }
    if (mode === 'johnson-shot') {
      // 존슨 요원의 첫 저격: 빨간 조준선 세 줄과 총구 불꽃
      const { x, y } = k.victim;
      const angles = [-7, 0, 7].map((d) => Math.PI / 2 + (d * Math.PI) / 180);
      drawSniperLines({ x, y, angles }, 1, time, reducedMotion);
      if (reducedMotion || Math.sin(time * 20) > 0) {
        ctx.fillStyle = '#FFD45E';
        ctx.beginPath(); ctx.arc(x, y + 50, 18, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (mode === 'sigh') {
      // 한숨: 이마의 땀방울
      const { x, y } = k.hero;
      const drop = reducedMotion ? 0 : (time * 20) % 14;
      ctx.fillStyle = '#7FC4F2';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 34, y - 70 + drop);
      ctx.quadraticCurveTo(x + 46, y - 50 + drop, x + 34, y - 46 + drop);
      ctx.quadraticCurveTo(x + 22, y - 50 + drop, x + 34, y - 70 + drop);
      ctx.fill(); ctx.stroke();
    }
    if (mode === 'what') {
      // 깜짝: 머리 위 물음표·느낌표
      const { x, y } = k.hero;
      const bob = reducedMotion ? 0 : Math.sin(time * 10) * 4;
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#D9443A';
      ctx.strokeText('?!', x + 40, y - 92 + bob);
      ctx.fillText('?!', x + 40, y - 92 + bob);
    }
    if (mode === 'hero') {
      const { x, y } = k.hero;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (reducedMotion ? 0 : time * 2);
        const r = 70 + (reducedMotion ? 0 : Math.sin(time * 6 + i) * 8);
        star(x + Math.cos(a) * r, y - 20 + Math.sin(a) * r * 0.7, i % 2 ? 9 : 14, i % 2 ? '#FFD45E' : '#FFFFFF');
      }
    }
  }

  /** 반짝이 별 */
  function star(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? r * 0.4 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  /** 킬캠 화면 안내: 검은 띠·자막, 처치 순간 'K.O.!', 보스 무전(붉은 화면 + 초상: 스미스 요원·윌슨 요원) */
  function drawKillcamOverlay(k, time, reducedMotion) {
    const mode = k.shot.mode;
    if (mode === 'smith') {
      const t = k.t - 1.4;
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 4);
      ctx.fillStyle = `rgba(110,0,0,${0.35 + 0.1 * pulse})`;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      // 무전 화면: 오른쪽에서 밀려 들어오는 스미스 요원 초상
      const slide = reducedMotion ? 1 : Math.min(1, t / 0.4);
      const { img, anchor } = assets[k.shot.portrait ?? 'isb-agent-1']; // 무전한 보스(스미스 요원·윌슨 요원)
      const size = 520;
      const px = ARENA_WIDTH - 330 + (1 - slide) * 500, py = 560;
      ctx.save();
      ctx.fillStyle = '#1A0B0D';
      ctx.beginPath(); ctx.roundRect(px - 250, py - 400, 500, 520, 24); ctx.fill();
      ctx.strokeStyle = '#FF3B30';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath(); ctx.roundRect(px - 250, py - 400, 500, 520, 24); ctx.clip();
      ctx.drawImage(img, px - anchor[0] * size, py - anchor[1] * size, size, size);
      if (k.shot.portrait === 'wilson') drawRpgTube(px - 10, py + 40, 0.06, 2.3); // 아래쪽 손에 든 두 번째 RPG
      ctx.fillStyle = 'rgba(200,20,30,0.28)'; // 붉은 무전 화면 색
      ctx.fillRect(px - 250, py - 400, 500, 520);
      // 무전 잡음 줄
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let y = py - 400; y < py + 120; y += 8) ctx.fillRect(px - 250, y + ((time * 60) % 8), 500, 2);
      ctx.restore();
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FF3B30';
      ctx.fillText(reducedMotion || Math.sin(time * 6) > -0.3 ? '● 무전 수신 중' : '', px, py - 430);
    }
    if (mode === 'kill') {
      // 처치 순간: 'K.O.!'가 커졌다 자리 잡는다
      const s = reducedMotion ? 1 : 1 + Math.max(0, 0.6 - k.t) * 1.5;
      ctx.save();
      ctx.translate(ARENA_WIDTH / 2, ARENA_HEIGHT * 0.5); // 확대된 요원(레일 쪽)을 가리지 않게 가운데
      ctx.scale(s, s);
      ctx.font = 'bold 96px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#D9443A';
      ctx.strokeText('K.O.!', 0, 0);
      ctx.fillText('K.O.!', 0, 0);
      ctx.restore();
    }
    drawLetterbox({ t: k.t, caption: k.shot.caption });
  }

  /** R-10 컷씬 끝: 주인공이 어깨에 멘 RPG(로켓이 끼워진 발사관) */
  /** RPG 발사관 하나(로켓 장전): (x, y)에서 angle 방향, s배 크기 */
  function drawRpgTube(x, y, angle, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (Math.cos(angle) < 0) ctx.scale(1, -1); // 왼쪽을 겨눠도 손잡이가 아래로
    ctx.scale(s, s);
    ctx.fillStyle = '#7A4A2A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-34, -8, 72, 16, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3A2A1E';
    ctx.fillRect(-8, 6, 8, 12); // 손잡이
    ctx.drawImage(assets.rocket.img, 32, -10, 38, 20);
    ctx.restore();
  }

  /**
   * 윌슨 요원의 두 번째 RPG: 그림(요원 2)이 허리에 RPG 하나를 들고 있으니, 나머지 하나를 어깨에 메고 조준 방향으로 겨눈다.
   */
  function drawDualRpg(p) {
    const s = p.scale ?? 1;
    drawRpgTube(p.x + Math.cos(p.aim) * 10 * s, p.y - 26 * s + Math.sin(p.aim) * 10 * s, p.aim, s * 0.85);
  }

  function drawHeldRpg(pose) {
    ctx.save();
    ctx.translate(pose.x + Math.cos(pose.aim) * 20, pose.y - 6 + Math.sin(pose.aim) * 20);
    ctx.rotate(pose.aim);
    ctx.fillStyle = '#4E6B3A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-34, -9, 76, 18, 5); ctx.fill(); ctx.stroke();
    ctx.drawImage(assets.rocket.img, 30, -11, 44, 22);
    ctx.restore();
  }

  /**
   * R-10 엔딩 컷씬: 다시 떠오른 R-10(지지직 불꽃), 주인공이 쏜 RPG 로켓. 폭발 뒤 R-10은 흐려지며 사라진다.
   * 레이저 난사는 'laser' 이벤트 효과로 그린다.
   */
  function drawR10Cutscene(match, cut, time, reducedMotion) {
    const boss = match.players.find((p) => p.id === cut.bossId);
    const { r10 } = cut;
    const { img, anchor } = assets[boss.characterId];
    const size = SPRITE_SIZE * r10.scale;
    const wobble = reducedMotion ? 0 : Math.sin(time * 30) * 4 * (1 - r10.rise * 0.5);
    ctx.save();
    ctx.globalAlpha = r10.alpha;
    ctx.translate(r10.x + wobble, r10.y - r10.rise * 10);
    ctx.rotate((1 - r10.rise) * 0.5);
    ctx.drawImage(img, -anchor[0] * size, -anchor[1] * size, size, size);
    ctx.restore();
    if (r10.alpha > 0 && !reducedMotion) {
      // 고장 불꽃
      for (let i = 0; i < 4; i++) {
        if (Math.sin(time * 25 + i * 1.7) < 0.3) continue;
        const a = time * 7 + i * 1.6;
        star(r10.x + Math.cos(a) * 50, r10.y + Math.sin(a) * 34, 8, '#FFD45E');
      }
    }
    if (cut.rocket && !cut.rocket.hit) {
      const { x, y, angle } = cut.rocket;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = '#FFB23F';
      ctx.beginPath(); ctx.moveTo(-20, -7); ctx.lineTo(-48 - (reducedMotion ? 0 : Math.random() * 12), 0); ctx.lineTo(-20, 7); ctx.fill();
      ctx.drawImage(assets.rocket.img, -26, -13, 52, 26);
      ctx.restore();
    }
  }

  /* ───────── 건 카타(옆에서 본 시점) ─────────
   * 밤 하늘·도시 불빛을 뒤로 한 옥상 끝에서 주인공(왼쪽)과 스미스 요원(오른쪽)이 마주 본다.
   * 스미스 요원의 공격 자세(점프·슬라이딩·정면 조준·단검)와 주인공의 반격(숙이기·공중제비·쳐내기·단검 막기)을
   * 공격 상태(warn 빛나는 중, counter 반격, hit 피격)와 진행도로 그린다.
   */
  const KATA_FLOOR = 800, KATA_HX = 470, KATA_SX = 1130, KATA_SIZE = SPRITE_SIZE * 2.8, KATA_FOOT = 0.95;
  const kEase = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
  const kClamp = (k) => Math.max(0, Math.min(1, k));
  // 도시 불빛: 건물 높이·창문을 한 번만 정해 둔다
  const KATA_CITY = Array.from({ length: 18 }, (_, i) => {
    const h = 160 + ((i * 97) % 7) * 45 + ((i * 31) % 3) * 30;
    return { x: i * 92 - 20, w: 84 + ((i * 13) % 3) * 10, h, lit: (i * 7919) % 97 };
  });

  /** 2스테이지(복도) 건 카타 배경: ISB 본부 복도를 옆에서 본 모습(벽·문·천장 조명·붉은 카펫) */
  function drawKataCorridor(time, reducedMotion) {
    const wall = ctx.createLinearGradient(0, 0, 0, KATA_FLOOR);
    wall.addColorStop(0, '#3A4150');
    wall.addColorStop(1, '#5E6672');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    // 천장과 조명
    ctx.fillStyle = '#262B35';
    ctx.fillRect(0, 0, ARENA_WIDTH, 120);
    for (let x = 140; x < ARENA_WIDTH; x += 330) {
      const on = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 3 + x);
      ctx.fillStyle = `rgba(255,244,214,${0.16 * on})`;
      ctx.beginPath(); ctx.moveTo(x - 30, 120); ctx.lineTo(x + 30, 120); ctx.lineTo(x + 130, KATA_FLOOR); ctx.lineTo(x - 130, KATA_FLOOR); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF4D6';
      ctx.fillRect(x - 40, 112, 80, 10);
    }
    // 벽 패널과 문
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    for (let x = 0; x < ARENA_WIDTH; x += 200) { ctx.beginPath(); ctx.moveTo(x, 120); ctx.lineTo(x, KATA_FLOOR); ctx.stroke(); }
    for (const x of [250, 1010]) {
      ctx.fillStyle = '#8A5A2B';
      ctx.fillRect(x, KATA_FLOOR - 330, 150, 330);
      ctx.fillStyle = '#FFD45E';
      ctx.beginPath(); ctx.arc(x + 128, KATA_FLOOR - 160, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#D56A26';
    ctx.beginPath(); ctx.roundRect(1330, 230, 140, 70, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ISB', 1400, 267);
    // 바닥: 붉은 카펫
    ctx.fillStyle = '#4A4E57';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, ARENA_HEIGHT - KATA_FLOOR);
    ctx.fillStyle = '#8E3B3B';
    ctx.fillRect(0, KATA_FLOOR + 10, ARENA_WIDTH, 120);
    ctx.fillStyle = '#C9A24A';
    ctx.fillRect(0, KATA_FLOOR + 14, ARENA_WIDTH, 5);
    ctx.fillRect(0, KATA_FLOOR + 121, ARENA_WIDTH, 5);
  }

  /** 건 카타 배경(4스테이지 도로): 비 내리는 밤, 옆으로 흘러가는 도시. 둘은 달리는 트레일러 지붕 위에서 맞선다. */
  function drawKataRoad(time, reducedMotion) {
    const t = reducedMotion ? 0 : time;
    const sky = ctx.createLinearGradient(0, 0, 0, KATA_FLOOR);
    sky.addColorStop(0, '#070A18');
    sky.addColorStop(1, '#1D2140');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    // 먼 도시: 왼쪽으로 흘러간다(가로로 이어 붙임)
    const span = ARENA_WIDTH + 200;
    const off = (t * 260) % span;
    for (const shift of [0, span]) {
      for (const b of KATA_CITY) {
        const x = b.x - off + shift;
        if (x > ARENA_WIDTH || x + b.w < 0) continue;
        const top = KATA_FLOOR - 120 - b.h;
        ctx.fillStyle = '#121630';
        ctx.fillRect(x, top, b.w, b.h + 120);
        for (let wy = top + 18; wy < KATA_FLOOR - 130; wy += 34) {
          for (let wx = 12; wx < b.w - 14; wx += 24) {
            if (((wx * 3 + wy * 7 + b.lit) % 5) >= 2) continue;
            ctx.fillStyle = 'rgba(255,214,110,0.5)';
            ctx.fillRect(x + wx, wy, 10, 14);
          }
        }
      }
    }
    // 가로등이 빠르게 지나간다
    for (let i = 0; i < 4; i++) {
      const x = ((i * 520 - t * 1100) % 2080 + 2080) % 2080 - 240;
      ctx.fillStyle = '#3A3F4D';
      ctx.fillRect(x, 260, 10, KATA_FLOOR - 260);
      ctx.fillRect(x, 260, 70, 8);
      const glow = ctx.createRadialGradient(x + 66, 270, 0, x + 66, 270, 120);
      glow.addColorStop(0, 'rgba(255,200,110,0.45)');
      glow.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 60, 150, 250, 240);
    }
    // 트레일러 지붕(발판)과 그 아래 젖은 도로·바퀴
    ctx.fillStyle = '#15181F';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, ARENA_HEIGHT - KATA_FLOOR);
    const roof = ctx.createLinearGradient(0, KATA_FLOOR, 0, KATA_FLOOR + 60);
    roof.addColorStop(0, '#A9B0BC');
    roof.addColorStop(1, '#5E6672');
    ctx.fillStyle = roof;
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, 60);
    ctx.fillStyle = '#2E7BE0';
    ctx.fillRect(0, KATA_FLOOR + 60, ARENA_WIDTH, 70);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(0, KATA_FLOOR + 90, ARENA_WIDTH, 6);
    const spin = (t * 20) % (Math.PI * 2);
    for (const wx of [220, 420, 1180, 1380]) {
      ctx.fillStyle = '#0D0F14';
      ctx.beginPath(); ctx.arc(wx, KATA_FLOOR + 150, 42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5E6672';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(wx + Math.cos(spin) * 30, KATA_FLOOR + 150 + Math.sin(spin) * 30); ctx.lineTo(wx - Math.cos(spin) * 30, KATA_FLOOR + 150 - Math.sin(spin) * 30); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(235,240,250,0.5)';
    for (let x = -((t * 1100) % 200); x < ARENA_WIDTH; x += 200) ctx.fillRect(x, ARENA_HEIGHT - 12, 110, 6);
    drawRain(time, reducedMotion);
  }

  function drawKataBackground(time, reducedMotion) {
    const sky = ctx.createLinearGradient(0, 0, 0, KATA_FLOOR);
    sky.addColorStop(0, '#0B1030');
    sky.addColorStop(0.6, '#2A1E4A');
    sky.addColorStop(1, '#5B2E4F');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.fillStyle = '#F6EFC8';
    ctx.beginPath(); ctx.arc(1320, 170, 70, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(246,239,200,0.12)';
    ctx.beginPath(); ctx.arc(1320, 170, 120, 0, Math.PI * 2); ctx.fill();
    // 먼 도시
    for (const b of KATA_CITY) {
      const top = KATA_FLOOR - 120 - b.h;
      ctx.fillStyle = '#161A33';
      ctx.fillRect(b.x, top, b.w, b.h + 120);
      for (let wy = top + 18; wy < KATA_FLOOR - 130; wy += 34) {
        for (let wx = b.x + 12; wx < b.x + b.w - 14; wx += 24) {
          const on = ((wx * 3 + wy * 7 + b.lit) % 5) < 2;
          if (!on) continue;
          const flicker = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(time * 2 + wx + wy);
          ctx.fillStyle = `rgba(255,214,110,${0.55 * flicker})`;
          ctx.fillRect(wx, wy, 10, 14);
        }
      }
    }
    // 옥상 난간(뒤)과 바닥
    ctx.strokeStyle = '#5E6672';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, KATA_FLOOR - 120); ctx.lineTo(ARENA_WIDTH, KATA_FLOOR - 120); ctx.stroke();
    ctx.lineWidth = 4;
    for (let x = 20; x < ARENA_WIDTH; x += 80) { ctx.beginPath(); ctx.moveTo(x, KATA_FLOOR - 120); ctx.lineTo(x, KATA_FLOOR - 20); ctx.stroke(); }
    const floor = ctx.createLinearGradient(0, KATA_FLOOR, 0, ARENA_HEIGHT);
    floor.addColorStop(0, '#8C8579');
    floor.addColorStop(1, '#3E3A35');
    ctx.fillStyle = floor;
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, ARENA_HEIGHT - KATA_FLOOR);
    ctx.fillStyle = '#B8B0A2';
    ctx.fillRect(0, KATA_FLOOR, ARENA_WIDTH, 8);
  }

  /** 옆 모습 캐릭터 하나. footY는 발 높이, pose: { facing, rot(라디안, 몸 가운데 기준), sx, sy, alpha, hurt, scale(크기 배율) } */
  function kataSprite(characterId, x, footY, pose = {}) {
    const { img, anchor } = assets[`${characterId}@pistol`] ?? assets[characterId];
    const { facing = 1, rot = 0, sx = 1, sy = 1, alpha = 1, hurt = false, scale = 1 } = pose;
    const size = KATA_SIZE * scale;
    const cy = footY - (KATA_FOOT - anchor[1]) * size * sy;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, cy);
    ctx.rotate(rot);
    ctx.scale(facing * sx, sy);
    if (hurt) ctx.filter = 'drop-shadow(0 0 18px #FF2A2A) saturate(1.6)';
    ctx.drawImage(img, -anchor[0] * size, -anchor[1] * size, size, size);
    ctx.restore();
    return { x, y: cy };
  }

  /** 몸 가운데(cx, cy)에서 각도 angle 쪽 총구 위치 */
  const kataMuzzle = (c, facing, rise = 0) => ({ x: c.x + facing * KATA_SIZE * 0.33, y: c.y - KATA_SIZE * 0.06 - rise });

  /** 총알 줄기(laser면 R-10의 붉은 레이저) */
  function kataTracer(x1, y1, x2, y2, k, laser = false) {
    if (k <= 0 || k >= 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.lineCap = 'round';
    ctx.strokeStyle = laser ? 'rgba(255,40,40,0.4)' : 'rgba(255,220,120,0.5)';
    ctx.lineWidth = laser ? 18 : 12;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = laser ? '#FF2A2A' : '#FFF6D6';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
    star(x1, y1, 26 * (1 - k), '#FFD45E');
  }

  function kataDagger(x, y, angle, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#5A3A1E';
    ctx.fillRect(-26, -6, 26, 12);
    ctx.fillStyle = '#30353E';
    ctx.fillRect(-2, -14, 8, 28);
    ctx.fillStyle = '#E6EAF0';
    ctx.strokeStyle = '#30353E';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(72, 0); ctx.lineTo(6, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function kataPistol(x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#2A2E35';
    ctx.fillRect(-26, -9, 52, 16);
    ctx.fillRect(-26, 0, 16, 30);
    ctx.restore();
  }

  function kataWord(text, x, y, size, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 6;
    ctx.strokeStyle = '#000';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /**
   * 지금 공격의 두 사람 자세를 그린다. 적은 쓰러뜨린 요원·스미스 요원·R-10 중 하나이고,
   * R-10(드론)은 공중에 떠서 상공 레이저·저공 돌진·정면 레이저·프로펠러 돌진으로 같은 자리를 움직인다.
   */
  function drawKataActors(match, k, time, reducedMotion) {
    const hero = match.players.find((p) => p.id === k.heroId);
    const foe = match.players.find((p) => p.id === k.foeId);
    const { drone } = k;
    // 드론은 바닥 위에 떠 있다(둥실)
    const hover = drone ? 190 + (reducedMotion ? 0 : Math.sin(time * 4) * 10) : 0;
    const a = k.attack;
    const u = a?.state === 'warn' ? kClamp(a.t / KATA.warn) : 0;
    const r = a && a.state !== 'warn' ? kClamp(a.t / KATA_RESOLVE) : 0;
    const back = kEase((r - 0.6) / 0.4); // 장면 끝에 제자리로
    const ok = a?.state === 'counter', hit = a?.state === 'hit';
    let hx = KATA_HX, hFoot = KATA_FLOOR, hRot = 0, hSy = 1, hSx = 1;
    let sx = KATA_SX, sFoot = KATA_FLOOR - hover, sRot = 0, sSy = 1;
    const sHurt = ok && r > 0.25 && r < 0.6;
    const hHurt = hit && r < 0.45;
    const fx = []; // 몸 위에 그릴 효과(총알 줄기 등)
    const stagger = k.finish !== null ? Math.sin(time * 9) * 0.12 : 0;

    if (a?.kind === 1) {
      // 점프 사격: 웅크렸다 뛰어올라 공중에서 아래로 쏜다
      const air = a.state === 'warn' ? 330 * kEase((u - 0.25) / 0.75) : 330 * (1 - kEase(r / 0.6));
      sFoot = KATA_FLOOR - hover - air;
      sSy = a.state === 'warn' && u < 0.25 && !drone ? 0.86 : 1;
      sRot = a.state === 'warn' ? -0.25 * u : ok ? -0.25 + r * 4 * (1 - back) : -0.25 * (1 - r);
      if (ok) { hSy = r < 0.75 ? 0.6 : 0.6 + 0.4 * kEase((r - 0.75) / 0.25); hSx = 1.12 - 0.12 * back; }
    } else if (a?.kind === 2) {
      // 슬라이딩 사격: 뒤로 누워 미끄러져 들어온다
      const slideX = 860;
      sx = a.state === 'warn' ? KATA_SX + (slideX - KATA_SX) * kEase(u) : slideX + (KATA_SX - slideX) * back;
      const lie = a.state === 'warn' ? kEase(u / 0.4) : 1 - back;
      // 사람은 얼굴이 하늘을 보게 뒤로 눕고(왼쪽을 본 채), 드론은 앞으로 기울어 바닥 가까이 내려온다
      sRot = drone ? -0.35 * lie : 1.15 * lie;
      sFoot = drone ? KATA_FLOOR - hover + (hover - 40) * lie : KATA_FLOOR - 18 * lie;
      if (ok) {
        // 공중제비: 뒤로 한 바퀴 돌며 높이 뛰어오른다
        const flip = kClamp(r / 0.75);
        hFoot = KATA_FLOOR - 300 * Math.sin(Math.PI * flip);
        hRot = -Math.PI * 2 * kEase(flip);
        hx = KATA_HX - 60 * Math.sin(Math.PI * flip);
      }
    } else if (a?.kind === 3) {
      // 정면 권총: 한 걸음 다가와 똑바로 겨눈다(붉은 조준선)
      sx = a.state === 'warn' ? KATA_SX - 60 * kEase(u) : KATA_SX - 60 * (1 - back);
      if (ok) hx = KATA_HX + (sx - 230 - KATA_HX) * kEase(r / 0.22) * (1 - back);
    } else if (a?.kind === 4) {
      // 단검 찌르기: 단검을 들고 주인공에게 달려든다
      const near = KATA_HX + 200;
      sx = a.state === 'warn' ? KATA_SX + (near - KATA_SX) * kEase(u) : ok ? near + 120 * kEase(r / 0.3) + (KATA_SX - near - 120) * back : near + (KATA_SX - near) * back;
      sRot = a.state === 'warn' ? 0.12 * u : 0;
    }
    if (hit) { hx -= 40 * Math.sin(Math.PI * kClamp(r / 0.4)); }
    if (k.finish !== null) sRot += stagger;

    const shake = (on) => (on && !reducedMotion ? Math.sin(time * 80) * 6 : 0);
    const H = kataSprite(hero.characterId, hx + shake(hHurt), hFoot, { facing: 1, rot: hRot, sx: hSx, sy: hSy, hurt: hHurt });
    if (k.boss) {
      // 보스(스미스 요원·R-10): 붉은 기운
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 6);
      ctx.fillStyle = `rgba(217,68,58,${0.12 + 0.12 * pulse})`;
      ctx.beginPath(); ctx.ellipse(sx, sFoot - KATA_SIZE * 0.3, KATA_SIZE * 0.3, KATA_SIZE * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    }
    const S = kataSprite(foe.characterId, sx + shake(sHurt), sFoot, { facing: -1, rot: sRot, sy: sSy, hurt: sHurt, scale: drone ? 0.9 : 1 });
    const hm = kataMuzzle(H, 1);
    // 드론의 레이저 발사기는 몸 앞쪽 가운데
    const sm = drone ? { x: S.x - KATA_SIZE * 0.3, y: S.y } : kataMuzzle(S, -1);

    if (a?.kind === 3 && a.state === 'warn') {
      // 붉은 조준선이 주인공 가슴으로
      ctx.save();
      ctx.strokeStyle = `rgba(255,40,40,${0.4 + 0.5 * u})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 8]);
      ctx.beginPath(); ctx.moveTo(sm.x, sm.y); ctx.lineTo(H.x + 20, H.y); ctx.stroke();
      ctx.restore();
    }
    if (a?.kind === 4) {
      // 적의 단검(쳐내지면 하늘로 튕겨 나간다). 드론은 단검 대신 프로펠러로 들이받는다.
      if (drone) {
        if (a.state === 'warn' || hit) star(S.x - KATA_SIZE * 0.3, S.y - 40, 22 + (reducedMotion ? 0 : Math.sin(time * 40) * 6), '#E6EAF0');
      } else if (ok && r > 0.2) {
        const f = kClamp((r - 0.2) / 0.6);
        if (f < 1) kataDagger(sx - 120 + 260 * f, S.y - 60 - 380 * Math.sin(Math.PI * f * 0.8), -1 + f * 12, 1.1);
      } else {
        const thrust = a.state === 'warn' ? kEase((u - 0.6) / 0.4) : hit ? 1 : 0.6;
        kataDagger(S.x - KATA_SIZE * 0.22 - 60 * thrust, S.y - 10, Math.PI + 0.25 * (1 - thrust), 1.1);
      }
      if (ok) {
        kataDagger(H.x + KATA_SIZE * 0.2 + 40 * Math.sin(Math.PI * kClamp(r / 0.3)), H.y - 30, -0.6 + 0.9 * kClamp(r / 0.3), 1.1);
        if (r < 0.35) { star((H.x + S.x) / 2, H.y - 40, 70 * (1 - r / 0.35), '#FFFFFF'); kataWord('챙!', (H.x + S.x) / 2, H.y - 150, 70, '#FFD45E', 1 - r / 0.35); }
      }
    }
    if (a?.kind === 3 && ok) {
      // 쳐낸 권총이 빙글빙글 날아간다(드론은 포신을 쳐내 불꽃만)
      const f = kClamp((r - 0.15) / 0.6);
      if (!drone && r > 0.15 && f < 1) kataPistol(sx + 40 + 300 * f, S.y - 40 - 420 * Math.sin(Math.PI * f * 0.8), f * 14);
      if (r < 0.3) star(sm.x, sm.y, 50 * (1 - r / 0.3), '#FFFFFF');
      fx.push(() => kataTracer(hm.x, hm.y, S.x, S.y - 10, (r - 0.3) / 0.25));
    }
    // 반격 사격(1 숙여서 위로, 2 공중제비 중 아래로)
    if (ok && a.kind === 1) fx.push(() => kataTracer(hm.x, hm.y - 30, S.x, S.y, (r - 0.08) / 0.25));
    if (ok && a.kind === 2) fx.push(() => kataTracer(H.x, H.y, S.x, S.y, (r - 0.35) / 0.25));
    // 피격: 적의 공격이 주인공에게(드론은 붉은 레이저)
    if (hit && a.kind !== 4) fx.push(() => kataTracer(sm.x, sm.y, H.x, H.y, r / 0.25, drone));
    if (drone && a?.kind === 3 && a.state === 'warn') star(sm.x, sm.y, 14 + 24 * u, '#FF2A2A'); // 레이저 충전
    if (hit && r < 0.6 && !k.training) kataWord(`-${KATA.damage}`, H.x + 60, H.y - 200 - r * 80, 64, '#FF3B30', 1 - r / 0.6);
    if (ok && r < 0.7) kataWord(['', '격추!', '공중제비!', '쳐내기!', '막았다!'][a.kind], S.x, S.y - 230 - r * 60, 56, '#7CF29A', 1 - r / 0.7);
    for (const f of fx) f();
  }

  /** 눌러야 할 버튼 안내: 빛나는 키캡과 남은 시간 고리 */
  function drawKataPrompt(k, time, reducedMotion) {
    const a = k.attack;
    if (a?.state !== 'warn') return;
    const left = 1 - kClamp(a.t / KATA.warn);
    const x = ARENA_WIDTH / 2, y = 330;
    const glow = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(time * 30);
    ctx.save();
    ctx.fillStyle = `rgba(255,212,94,${0.25 * glow})`;
    ctx.beginPath(); ctx.arc(x, y, 120, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#FFD45E';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(x, y, 104, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
    ctx.fillStyle = '#FFF6D6';
    ctx.strokeStyle = '#30353E';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(x - 70, y - 70, 140, 140, 22); ctx.fill(); ctx.stroke();
    ctx.restore();
    kataWord(String(a.kind), x, y + 4, 110, '#B3261E');
    const move = movesOf(k)[a.kind];
    kataWord(`${move.name} → ${a.kind} ${move.hint}`, x, y + 150, 40, '#FFD45E');
  }

  /** 위쪽 안내: 제목, 대응 횟수(10칸), 주인공 체력 */
  function drawKataHud(match, k, time, reducedMotion) {
    const hero = match.players.find((p) => p.id === k.heroId);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, ARENA_WIDTH, 50);
    ctx.fillRect(0, ARENA_HEIGHT - 80, ARENA_WIDTH, 80);
    kataWord(k.training ? '건 카타 수련장' : '건 카타', ARENA_WIDTH / 2, 110, 64, '#FFFFFF');
    if (k.training) {
      // 수련장: 끝이 없으니 칸 대신 기록(대응 성공·실수·연속 성공·최고 연속)
      kataWord(`연속 ${k.training.streak}`, ARENA_WIDTH / 2, 170, 44, k.training.streak >= 10 ? '#FFD45E' : '#7CF29A');
      kataWord(`대응 ${k.done} · 실수 ${k.misses} · 최고 연속 ${k.training.best}`, ARENA_WIDTH / 2, 215, 26, '#FFFFFF');
    } else {
      const w = 46, gap = 12, x0 = ARENA_WIDTH / 2 - (k.goal * (w + gap) - gap) / 2;
      for (let i = 0; i < k.goal; i++) {
        ctx.fillStyle = i < k.done ? '#7CF29A' : 'rgba(255,255,255,0.2)';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(x0 + i * (w + gap), 160, w, 22, 6); ctx.fill(); ctx.stroke();
      }
      kataWord(`대응 ${k.done} / ${k.goal}`, ARENA_WIDTH / 2, 210, 30, '#FFFFFF');
    }
    // 주인공 체력
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${hero.id} ${hero.name}`, 60, 100);
    drawHpBar(ctx, 60, 125, 380, 22, hero.hp, hero.maxHp, false);
    ctx.fillText(k.training ? '체력 ∞ (무한)' : `${hero.hp} / ${hero.maxHp}`, 60, 175);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FF8A80';
    ctx.fillText(foeName(match.players.find((p) => p.id === k.foeId)), ARENA_WIDTH - 60, 100);
    // 자막
    if (k.caption) {
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(k.caption, ARENA_WIDTH / 2, ARENA_HEIGHT - 40);
    }
    if (!k.attack && k.t < k.intro) {
      const s = kEase(k.t / 0.4);
      kataWord('건 카타 모드!', ARENA_WIDTH / 2, 420, 120 * s, '#FFD45E', Math.min(1, (k.intro - k.t) / 0.4));
    }
    if (k.finish !== null) kataWord('건 카타 완료!', ARENA_WIDTH / 2, 420, 110, '#7CF29A');
  }

  function drawGunKata(match, time, reducedMotion) {
    const k = match.gunkata;
    // 옥상(1스테이지)은 밤의 옥상 끝, 복도(2스테이지)는 본부 복도, 도로(4스테이지)는 달리는 트레일러 지붕, 대교(5스테이지)는 눈 내리는 다리
    if (match.training) drawKataDojo(time, reducedMotion);
    else if (match.story?.stage === 'corridor') drawKataCorridor(time, reducedMotion);
    else if (match.story?.stage === 'road') drawKataRoad(time, reducedMotion);
    else if (match.story?.stage === 'bridge') drawKataBridge(time, reducedMotion);
    else drawKataBackground(time, reducedMotion);
    drawKataActors(match, k, time, reducedMotion);
    drawKataPrompt(k, time, reducedMotion);
    drawKataHud(match, k, time, reducedMotion);
  }

  function floatText(text, x, y, color) {
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = color;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }

  /* ───────── 1인칭 3D 화면 위 HUD(2D 캔버스, 3D 화면 위에 겹쳐 그림) ─────────
   * 화면 칸(view)마다: 이름표·체력(3D에서 투영한 위치), 조준점·명중 표시, 맞은 방향 표시, 라이트닝 조종석(손에 든 총은 3D로 guns.js가 그림),
   * 왼쪽 아래 내 체력, 오른쪽 아래 무기·쿨타임, 왼쪽 위 레이더(위에서 본 작은 지도, 내가 보는 쪽이 위).
   */
  const hud = { hitMarker: {}, hurtFrom: {}, kick: {} };

  function hudEvents(events, match) {
    for (const e of events) {
      if (e.type === 'fire') hud.kick[e.playerId] = 1;
      if (e.type !== 'hit') continue;
      if (e.ownerId) hud.hitMarker[e.ownerId] = 0.25;
      const owner = match?.players.find((p) => p.id === e.ownerId);
      const from = owner ? { x: owner.x, y: owner.y } : null;
      if (e.victimId) hud.hurtFrom[e.victimId] = { from, age: 0 };
    }
  }

  /**
   * 라이트닝 조종석: 화면을 조종실 안처럼 덮고 창문(앞 유리·좌우 옆창)으로만 바깥이 보인다(적도 창문으로 보임).
   * 창틀 기둥·지붕·고무 테두리·유리 반사, 아래에는 계기판(눈부심 가리개·원형 계기·다기능 화면·경고등·조종간).
   */
  function drawCockpit(p, rect, time, reducedMotion) {
    const { x, y, w, h } = rect;
    const P = (u, v) => [x + w * u, y + h * v];
    // 창문(화면 비율 좌표): 앞 유리, 왼쪽·오른쪽 옆창
    const front = [P(0.28, 0.07), P(0.72, 0.07), P(0.79, 0.62), P(0.21, 0.62)];
    const left = [P(0, 0.17), P(0.235, 0.07), P(0.17, 0.62), P(0, 0.68)];
    const right = [P(1, 0.17), P(0.765, 0.07), P(0.83, 0.62), P(1, 0.68)];
    const windows = [front, left, right];
    const poly = (pts) => { ctx.moveTo(...pts[0]); for (const q of pts.slice(1)) ctx.lineTo(...q); ctx.closePath(); };
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();

    // 유리: 살짝 푸른 빛과 비스듬한 반사 줄
    for (const win of windows) {
      ctx.save();
      ctx.beginPath(); poly(win); ctx.clip();
      ctx.fillStyle = 'rgba(120,170,220,0.07)';
      ctx.fillRect(x, y, w, h);
      const shift = reducedMotion ? 0 : (time * 12) % 80;
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 26;
      for (let k = -2; k < 4; k++) {
        const sx = win[0][0] + k * w * 0.12 + shift;
        ctx.beginPath(); ctx.moveTo(sx, win[0][1]); ctx.lineTo(sx - h * 0.35, win[2][1]); ctx.stroke();
      }
      ctx.restore();
    }

    // 조종실 몸체: 화면 전체에서 창문만 뚫는다(even-odd)
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    for (const win of windows) poly(win);
    const body = ctx.createLinearGradient(0, y, 0, y + h);
    body.addColorStop(0, '#2E3440');
    body.addColorStop(0.5, '#1D222B');
    body.addColorStop(1, '#0F1218');
    ctx.fillStyle = body;
    ctx.fill('evenodd');

    // 창틀 고무 테두리 + 안쪽 금속 테
    ctx.lineJoin = 'round';
    for (const win of windows) {
      ctx.beginPath(); poly(win);
      ctx.strokeStyle = '#07090D'; ctx.lineWidth = 12; ctx.stroke();
      ctx.strokeStyle = '#59606C'; ctx.lineWidth = 3; ctx.stroke();
    }
    // 창틀 나사(리벳)
    ctx.fillStyle = '#7A828F';
    for (const win of windows) {
      for (let i = 0; i < win.length; i++) {
        const [ax, ay] = win[i], [bx, by] = win[(i + 1) % win.length];
        const len = Math.hypot(bx - ax, by - ay), n = Math.floor(len / 70);
        for (let k = 1; k < n; k++) {
          const t = k / n;
          ctx.beginPath(); ctx.arc(ax + (bx - ax) * t, ay + (by - ay) * t, 2.6, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // 지붕 손잡이·백미러
    ctx.fillStyle = '#3A414D';
    ctx.beginPath(); ctx.roundRect(x + w * 0.42, y + h * 0.012, w * 0.16, h * 0.035, 8); ctx.fill();
    ctx.fillStyle = 'rgba(160,190,220,0.35)';
    ctx.beginPath(); ctx.roundRect(x + w * 0.435, y + h * 0.018, w * 0.13, h * 0.022, 5); ctx.fill();

    // 계기판: 눈부심 가리개(둥근 윗변) + 판
    const top = y + h * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, top + h * 0.08);
    ctx.quadraticCurveTo(x + w * 0.5, top - h * 0.05, x + w, top + h * 0.08);
    ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
    const dash = ctx.createLinearGradient(0, top, 0, y + h);
    dash.addColorStop(0, '#2A2F38'); dash.addColorStop(0.12, '#161A21'); dash.addColorStop(1, '#0B0E13');
    ctx.fillStyle = dash; ctx.fill();
    ctx.strokeStyle = '#4A515D'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, top + h * 0.08); ctx.quadraticCurveTo(x + w * 0.5, top - h * 0.05, x + w, top + h * 0.08); ctx.stroke();

    // 가운데 다기능 화면 2개(레이더 쓸기·지평선)
    const mfd = (cx, kind) => {
      const mw = w * 0.11, mh = h * 0.13, mx = cx - mw / 2, my = y + h * 0.7;
      ctx.fillStyle = '#05080B'; ctx.beginPath(); ctx.roundRect(mx - 6, my - 6, mw + 12, mh + 12, 8); ctx.fill();
      ctx.fillStyle = '#071A10'; ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = 'rgba(90,255,150,0.75)'; ctx.lineWidth = 2;
      if (kind === 'radar') {
        const rx = mx + mw / 2, ry = my + mh * 0.9, rr = mh * 0.8;
        for (const k of [0.35, 0.7, 1]) { ctx.beginPath(); ctx.arc(rx, ry, rr * k, Math.PI, Math.PI * 2); ctx.stroke(); }
        const a = Math.PI + (reducedMotion ? 0.5 : (time * 1.6) % 1) * Math.PI;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(a) * rr, ry + Math.sin(a) * rr); ctx.stroke();
      } else {
        const roll = reducedMotion ? 0 : Math.sin(time * 0.8) * 0.12;
        ctx.save(); ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip();
        ctx.translate(mx + mw / 2, my + mh / 2); ctx.rotate(roll);
        ctx.fillStyle = 'rgba(60,140,255,0.35)'; ctx.fillRect(-mw, -mh, mw * 2, mh);
        ctx.fillStyle = 'rgba(150,100,40,0.35)'; ctx.fillRect(-mw, 0, mw * 2, mh);
        ctx.beginPath(); ctx.moveTo(-mw, 0); ctx.lineTo(mw, 0); ctx.stroke();
        ctx.restore();
        ctx.beginPath(); ctx.moveTo(mx + mw * 0.3, my + mh / 2); ctx.lineTo(mx + mw * 0.7, my + mh / 2); ctx.stroke();
      }
    };
    mfd(x + w * 0.42, 'radar');
    mfd(x + w * 0.58, 'horizon');

    // 원형 계기(속도·고도·연료·엔진): 바늘이 천천히 흔들린다
    const gauges = [[0.31, 0.74], [0.69, 0.74], [0.31, 0.89], [0.69, 0.89]];
    gauges.forEach(([u, v], i) => {
      const [cx, cy] = P(u, v), r = Math.min(w, h) * 0.045;
      ctx.fillStyle = '#05070A'; ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6A717D'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(230,236,245,0.7)'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 10; k++) {
        const a = Math.PI * 0.75 + (k / 9) * Math.PI * 1.5;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
      }
      const a = Math.PI * 0.75 + (0.35 + 0.3 * (reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * (0.7 + i * 0.4) + i))) * Math.PI * 1.5;
      ctx.strokeStyle = p.boost > 0 ? '#5AAAFF' : '#FFB347'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85); ctx.stroke();
    });

    // 경고등 줄: 체력이 낮으면 빨강이 깜빡임
    const low = p.hp <= p.maxHp * 0.25;
    for (let k = 0; k < 6; k++) {
      const [lx, ly] = P(0.4 + k * 0.04, 0.665);
      const on = k === 0 ? low && (reducedMotion || Math.sin(time * 8) > 0) : k === 5 ? p.boost > 0 : true;
      ctx.fillStyle = k === 0 ? (on ? '#FF3B30' : '#4A1512') : k === 5 ? (on ? '#5AAAFF' : '#14304A') : '#2FCB5A';
      ctx.beginPath(); ctx.roundRect(lx - 9, ly - 5, 18, 10, 3); ctx.fill();
    }

    // 조종간(아래 가운데)
    const [sx, sy] = P(0.5, 0.97);
    const lean = Math.max(-1, Math.min(1, (p.x - (p.previousX ?? p.x)) * 0.2));
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(lean * 0.25);
    ctx.fillStyle = '#20242C'; ctx.fillRect(-9, -h * 0.12, 18, h * 0.14);
    ctx.fillStyle = '#2C313B'; ctx.beginPath(); ctx.roundRect(-34, -h * 0.17, 68, h * 0.07, 14); ctx.fill();
    ctx.fillStyle = '#C0392B'; ctx.beginPath(); ctx.arc(-18, -h * 0.15, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  /**
   * 조준점: 작은 형광 연두 십자 + 가운데 점, 검은 테두리로 밤하늘·회색 바닥·붉은 조준선 어디서든 또렷하게.
   * 쏠 수 없는 동안(쿨타임·장전·방전·과열)은 흰색, 내 탄이 맞으면 붉은 X 표시.
   */
  function drawCrosshair(p, rect, reloading, kick, hitT, at = null) {
    // at: 크로스헤어 자리(3인칭 강습 건쉽은 조준점이 화면에 비치는 곳), 없으면 화면 가운데
    const cx = at?.x ?? rect.x + rect.w / 2, cy = at?.y ?? rect.y + rect.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    const k = crosshairScale();
    ctx.scale(k, k);
    const gap = 5 + kick * 10, len = 9;
    const color = reloading ? '#F2F4F7' : '#3DFF5A';
    const arms = () => {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.beginPath(); ctx.moveTo(dx * gap, dy * gap); ctx.lineTo(dx * (gap + len), dy * (gap + len)); ctx.stroke();
      }
    };
    ctx.lineCap = 'round';
    // 바깥쪽 옅은 그림자 → 검은 테두리 → 색 십자
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 3;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5;
    arms();
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    arms();
    // 가운데 점: 검은 테두리 + 색 점
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
    if (hitT > 0) {
      const a = Math.min(1, hitT * 5);
      for (const [w, c] of [[5, `rgba(0,0,0,${0.85 * a})`], [2.5, `rgba(255,60,50,${a})`]]) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { ctx.beginPath(); ctx.moveTo(dx * 8, dy * 8); ctx.lineTo(dx * 16, dy * 16); ctx.stroke(); }
      }
    }
    ctx.restore();
  }

  /** 조준점 확대 배율: 작은 화면에서도 조금만 키운다 */
  const crosshairScale = () => Math.min(uiScale, 1.6);

  /** 회피(돌진) 중: 화면 가장자리에서 가운데로 빨려 드는 속도선 */
  function drawEvadeLines(p, rect, time, reducedMotion) {
    if (!p.evade || reducedMotion) return;
    const k = Math.max(0, Math.min(1, p.evade.t / EVADE.time));
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    const R = Math.hypot(rect.w, rect.h) / 2;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      const a = i * 2.39996 + Math.floor(time * 30) * 0.7;
      const r0 = R * (0.55 + 0.25 * ((i * 37) % 10) / 10);
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * k})`;
      ctx.lineWidth = 3 + (i % 3) * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 레이더: 위에서 본 작은 지도. 내가 가운데, 보는 쪽이 위. 같은 팀 파랑·상대 주황, 전투기·탱크·배는 흰 점 */
  function drawRadar(match, p, rect) {
    const r = Math.min(110, rect.w * 0.09);
    const cx = rect.x + r + 24, cy = rect.y + r + 24;
    // 거대한 경기장(가로 8000 넘음)은 더 멀리까지 보인다
    const range = match.wide ? (match.bounds.maxX - match.bounds.minX > 8000 ? 3600 : 2400) : 1300, k = r / range;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,24,0.6)';
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.clip();
    // 내가 보는 방향이 위로: 경기장 좌표를 -aim-π/2만큼 돌린다
    const rot = -p.aim - Math.PI / 2;
    const toScreen = (x, y) => {
      const dx = (x - p.x) * k, dy = (y - p.y) * k;
      return [cx + dx * Math.cos(rot) - dy * Math.sin(rot), cy + dx * Math.sin(rot) + dy * Math.cos(rot)];
    };
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const Bd = match.wide ? match.bounds : { minX: 0, maxX: ARENA_WIDTH, minY: 0, maxY: ARENA_HEIGHT };
    // 고지대(옅은 네모)
    ctx.fillStyle = 'rgba(255,214,94,0.28)';
    for (const g of match.highs ?? []) {
      if (g.hidden && (g.bridge || (g.base ?? 0) > (p.z ?? 0) + 180 || g.height < (p.z ?? 0) + 60)) continue; // 건물 안에서는 지금 있는 층의 벽만
      ctx.beginPath();
      [[g.x - g.w / 2, g.y - g.h / 2], [g.x + g.w / 2, g.y - g.h / 2], [g.x + g.w / 2, g.y + g.h / 2], [g.x - g.w / 2, g.y + g.h / 2]].forEach(([x, y], i) => {
        const [sx, sy] = toScreen(x, y);
        if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
      });
      ctx.closePath(); ctx.fill();
    }
    ctx.beginPath();
    [[Bd.minX, Bd.minY], [Bd.maxX, Bd.minY], [Bd.maxX, Bd.maxY], [Bd.minX, Bd.maxY]].forEach(([x, y], i) => {
      const [sx, sy] = toScreen(x, y);
      if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
    });
    ctx.closePath(); ctx.stroke();
    for (const c of match.covers ?? []) {
      if (c.hp <= 0) continue;
      const [sx, sy] = toScreen(c.x, c.y);
      ctx.fillStyle = 'rgba(200,200,200,0.5)';
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (match.jet) {
      const [sx, sy] = toScreen(match.jet.x, match.jet.y);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    }
    for (const q of match.players) {
      if (q.id === p.id || (q.entering && q.entering.t < 0)) continue;
      let [sx, sy] = toScreen(q.x, q.y);
      // 레이더 밖 멀리 있는 사람은 가장자리에 붙여 방향을 알려 준다
      const off = Math.hypot(sx - cx, sy - cy);
      if (off > r - 6) { sx = cx + ((sx - cx) / off) * (r - 6); sy = cy + ((sy - cy) / off) * (r - 6); }
      ctx.fillStyle = !q.alive ? '#6A6E76' : q.team === p.team ? '#5AAEFF' : q.boss ? '#FF3B30' : '#FF9D3F';
      ctx.beginPath(); ctx.arc(sx, sy, q.boss ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // 나: 가운데 삼각형(위가 보는 쪽)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx - 6, cy + 6); ctx.lineTo(cx + 6, cy + 6); ctx.closePath(); ctx.fill();
  }

  /** 이름표: 이름·체력바(멀수록 작게). 보스는 붉게 */
  function drawTag(t) {
    const p = t.player;
    if (p.zombie) { // 좀비는 가까울 때 체력 막대만
      if (t.dist > 1500 || p.hp >= p.maxHp) return;
      const k = Math.min(1, 500 / Math.max(160, t.dist)) * Math.min(uiScale, 1.3);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(t.x - 32 * k, t.y - 8 * k, 64 * k, 9 * k);
      ctx.fillStyle = '#7ED957'; ctx.fillRect(t.x - 30 * k, t.y - 6 * k, 60 * k * (p.hp / p.maxHp), 5 * k);
      return;
    }
    if (p.npc) { drawNpcTag(p, t); return; }
    const s = Math.min(1.4, Math.max(0.55, Math.min(1, 700 / Math.max(200, t.dist))) * Math.min(uiScale, 1.4));
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(s, s);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = p.boss ? `BOSS ${p.name}` : p.name;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = p.boss ? '#B3261E' : TEAM_COLOR[p.team];
    ctx.globalAlpha = p.alive ? 0.95 : 0.5;
    ctx.beginPath(); ctx.roundRect(-w / 2, -30, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(p.alive ? label : `${label} · KO`, 0, -20);
    ctx.globalAlpha = 1;
    if (p.alive) drawHpBar(ctx, -HP_BAR.w / 2, -8, HP_BAR.w, HP_BAR.h, p.hp, p.maxHp);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** 도시·로비의 AI 플레이어: 가까이 가면 이름, 대결을 신청했으면 느낌표 */
  function drawNpcTag(p, t) {
    if (t.dist > 1100) return;
    const k = Math.min(1, 520 / Math.max(260, t.dist)) * Math.min(uiScale, 1.3);
    ctx.save();
    ctx.translate(t.x, t.y); ctx.scale(k, k);
    ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(p.name).width + 18;
    ctx.fillStyle = p.wantsDuel ? '#D9443A' : 'rgba(16,22,34,0.72)';
    ctx.beginPath(); ctx.roundRect(-w / 2, -24, w, 22, 11); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(p.name, 0, -12.5);
    if (p.say) {
      ctx.font = 'bold 17px system-ui, sans-serif';
      const sw = ctx.measureText(p.say).width + 26;
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.roundRect(-sw / 2, -64, sw, 32, 14); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-7, -33); ctx.lineTo(7, -33); ctx.lineTo(0, -25); ctx.fill();
      ctx.fillStyle = '#1B2230'; ctx.fillText(p.say, 0, -47);
    }
    ctx.restore();
  }

  /** 화면 테두리 붉은 빛(안쪽으로 번지는 빛 띠). k: 0~1 세기 */
  function redBorder(rect, k) {
    if (k <= 0.01) return;
    const t = Math.min(rect.w, rect.h) * 0.16;
    const sides = [
      [rect.x, rect.y, rect.w, t, rect.x, rect.y, rect.x, rect.y + t],
      [rect.x, rect.y + rect.h - t, rect.w, t, rect.x, rect.y + rect.h, rect.x, rect.y + rect.h - t],
      [rect.x, rect.y, t, rect.h, rect.x, rect.y, rect.x + t, rect.y],
      [rect.x + rect.w - t, rect.y, t, rect.h, rect.x + rect.w, rect.y, rect.x + rect.w - t, rect.y],
    ];
    for (const [x, y, w, h, x0, y0, x1, y1] of sides) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(255,20,20,${0.75 * k})`);
      g.addColorStop(0.35, `rgba(220,0,0,${0.35 * k})`);
      g.addColorStop(1, 'rgba(200,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = `rgba(255,60,60,${0.9 * k})`;
    ctx.lineWidth = 6;
    ctx.shadowColor = 'rgba(255,0,0,0.9)';
    ctx.shadowBlur = 24 * k;
    ctx.strokeRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }

  /** 맞으면 화면 테두리가 붉게 빛나고(맞은 쪽 방향 표시), 체력이 25% 아래면 테두리가 계속 두근두근 붉게 */
  function drawHurt(p, rect, hurt, time = 0, reducedMotion = false) {
    const low = p.alive && p.hp > 0 && p.hp <= p.maxHp * 0.25 ? (reducedMotion ? 0.45 : 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(time * 6))) : 0;
    const k = hurt ? Math.max(0, 1 - hurt.age / 0.9) : 0;
    if (k <= 0 && low <= 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
    redBorder(rect, Math.max(k, low));
    if (k <= 0) { ctx.restore(); return; }
    const g = ctx.createRadialGradient(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.h * 0.3, rect.x + rect.w / 2, rect.y + rect.h / 2, rect.h * 0.8);
    g.addColorStop(0, 'rgba(200,0,0,0)');
    g.addColorStop(1, `rgba(200,0,0,${0.22 * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    if (hurt.from) {
      const a = Math.atan2(hurt.from.y - p.y, hurt.from.x - p.x) - p.aim; // 0 = 정면
      const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2, R = rect.h * 0.3;
      ctx.strokeStyle = `rgba(255,60,40,${0.75 * k})`;
      ctx.lineWidth = 14;
      ctx.beginPath(); ctx.arc(cx, cy, R, a - Math.PI / 2 - 0.35, a - Math.PI / 2 + 0.35); ctx.stroke();
    }
    ctx.restore();
  }

  /** 왼쪽 아래 내 체력, 오른쪽 아래 무기 안내 */
  function drawStatus(p, rect) {
    const pad = 22;
    // 내 체력: 진한 판 위에 막대와 숫자. 체력이 25% 아래면 판 테두리가 붉게
    const bx = rect.x + pad, by = rect.y + rect.h - 80;
    const low = p.alive && p.hp <= p.maxHp * 0.25;
    ctx.fillStyle = 'rgba(8,10,18,0.78)';
    ctx.strokeStyle = low ? '#FF3B30' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(bx, by, 300, 60, 12); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAM_COLOR[p.team] === TEAM_COLOR.earth ? '#8FD0FF' : '#FFB060';
    ctx.fillText(`${p.id} ${p.name}`, bx + 12, by + 15);
    // 회피 남은 횟수: 이름 줄 오른쪽에 점(●)으로, 쿨타임 중이면 회색 점
    drawEvadePips(p, bx + 288, by + 15);
    drawHpBar(ctx, bx + 12, by + 30, 200, 18, p.hp, p.maxHp, false);
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000';
    const hpText = `${Math.max(0, Math.round(p.hp))}`;
    ctx.strokeText(hpText, bx + 224, by + 40);
    ctx.fillStyle = low ? '#FF6A5A' : '#FFFFFF';
    ctx.fillText(hpText, bx + 224, by + 40);
    // 무기: 체력 칸 위
    const weapon = WEAPONS[p.weapon];
    const wx = bx, wy = by - 92;
    ctx.fillStyle = 'rgba(10,14,24,0.6)';
    ctx.beginPath(); ctx.roundRect(wx, wy, 300, 82, 14); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(weapon.name, wx + 14, wy + 20);
    // 남은 총알 / 장탄 수(장전 중이면 '장전 중'), 오른쪽 위
    if (weapon.mag > 0) {
      const left = Math.min(weapon.mag, p.ammo?.[weapon.id] ?? weapon.mag);
      const reloading = p.reload?.weapon === weapon.id;
      ctx.textAlign = 'right';
      ctx.font = reloading ? 'bold 18px system-ui, sans-serif' : 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = reloading ? '#4FB3FF' : left <= Math.max(1, Math.ceil(weapon.mag * 0.25)) ? '#FF6A5A' : '#FFFFFF';
      // 탄창에 남은 총알 / 이번 판에 남은 예비 총알(AI·전용 무기는 무한)
      const rest = reserveOf(p, weapon);
      ctx.fillText(reloading && weapon.shellReload ? `장전 ${left} / ${weapon.mag}` : reloading ? '장전 중…' : spent(p, weapon) ? '총알 없음' : `${left} / ${Number.isFinite(rest) ? rest : '∞'}`, wx + 286, wy + 20);
      ctx.textAlign = 'left';
      // 와일드캣: 수동 장전 뒤 공격력이 오른 동안 붉은 띠, 창: 던지는 법
      if (weapon.rage && p.rage > 0) {
        ctx.fillStyle = 'rgba(255,80,40,0.9)';
        ctx.beginPath(); ctx.roundRect(wx, wy - 30, 300 * Math.min(1, p.rage / weapon.rage.time), 24, 8); ctx.fill();
        ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`공격력 +${Math.round(weapon.rage.bonus * 100)}%`, wx + 12, wy - 17);
      }
    } else if (weapon.energy) {
      // 탄약 무한(에너지 쌍권총)
      ctx.textAlign = 'right';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillStyle = '#7FF4FF';
      ctx.fillText('∞', wx + 286, wy + 20);
      ctx.textAlign = 'left';
    }
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#C9CED6';
    const item = WEAPONS[p.item ?? 'grenade'];
    // 다른 칸: 주무기·보조무기(최대 3개) 중 지금 들지 않은 것(쿨타임이면 남은 초)
    const others = [p.primary, ...(p.secondaries ?? [p.secondary])].filter((id) => id !== p.weapon).map((id) => {
      if (WEAPONS[id] && spent(p, WEAPONS[id])) return `${WEAPONS[id].name} 총알 없음`;
      const cool = WEAPONS[id]?.ownCooldown && WEAPONS[id].interval >= 2 ? p.cooldowns[id] ?? 0 : 0;
      return cool > 0 ? `${WEAPONS[id].name} ${Math.ceil(cool)}초` : WEAPONS[id]?.name;
    });
    const second = p.primaryOnly ? '전용 무기' : `다른 칸 ${others.join(' · ')}`
      + (p.noItem ? '' : ` · ${item.hold ? `${item.name}(누르고 있으면 연사)` : p.grenadeCooldown > 0 ? `${item.name} ${Math.ceil(p.grenadeCooldown)}초` : `${item.name} 준비`}`);
    ctx.save();
    ctx.font = others.length > 2 ? '13px system-ui, sans-serif' : ctx.font;
    ctx.fillText(second, wx + 14, wy + 46, 272);
    ctx.restore();
    if (!drawGauge(p, wx + 14, wy + 64, 272)) {
      const cool = WEAPONS[p.weapon]?.ownCooldown ? p.cooldowns[p.weapon] ?? 0 : 0;
      if (cool > 0) bar(wx + 14, wy + 64, 272, 1 - cool / WEAPONS[p.weapon].interval, '#8E6BD6');
    }  }

  /** 감전·마비(전기 장판·얼음광선)·느려짐(만년서리) 중이면 화면 테두리를 푸르게 하고 가운데 아래에 남은 초를 띄운다 */
  function drawStunned(p, rect) {
    const shock = p.shock ?? 0, freeze = p.freeze ?? 0;
    if (!p.alive || (shock <= 0 && freeze <= 0 && !((p.slowed ?? 0) > 0))) return;
    const left = Math.max(shock, freeze) || p.slowed;
    ctx.save();
    const flick = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 70));
    ctx.strokeStyle = `rgba(95,239,255,${0.45 * flick})`;
    ctx.lineWidth = 18;
    ctx.strokeRect(rect.x + 9, rect.y + 9, rect.w - 18, rect.h - 18);
    const text = shock > 0 ? `⚡ 감전! 움직일 수도 쏠 수도 없음 ${left.toFixed(1)}초` : freeze > 0 ? `❄ 움직일 수 없음 ${left.toFixed(1)}초` : `❄ 느려짐 ${left.toFixed(1)}초`;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 36;
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h * 0.7;
    ctx.fillStyle = 'rgba(6,24,40,0.82)';
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - 22, w, 44, 12); ctx.fill();
    ctx.strokeStyle = '#5FEFFF'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#BFF8FF';
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
  }

  /** 회피 남은 횟수 점(오른쪽 끝이 (x, y)). 다 쓰면 다시 채워질 때까지 회색 점 */
  function drawEvadePips(p, x, y) {
    // 강습 건쉽·공중전 라이트닝: 회피 대신 지금 고도
    if (p.flier || p.plane) {
      ctx.save();
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = '#9FD8FF';
      ctx.fillText(`고도 ${Math.round(p.z ?? 0)}`, x, y + 1);
      ctx.restore();
      return;
    }
    const left = p.evadeCharges ?? EVADE.charges;
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < EVADE.charges; i++) {
      const px = x - 6 - i * 15;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(px, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = EVADE.charges - 1 - i < left ? '#3DFF5A' : '#5A606B';
      ctx.beginPath(); ctx.arc(px, y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = left > 0 ? '#C9F7D0' : '#9AA0AA';
    ctx.fillText('슬라이딩', x - EVADE.charges * 15 - 4, y + 1);
    ctx.restore();
  }

  /** 1인칭 화면 칸 하나의 HUD */
  function drawFpsView(match, v, inputs, time, reducedMotion, dt) {
    const p = v.viewer;
    if (!p) return;
    const rect = v.rect;
    ctx.save();
    ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
    // 조종실은 먼저 그리고, 창문으로 보이는 적의 이름표·체력바는 그 위에(창틀에 가려도 체력은 보이게)
    if (p.alive && p.plane) drawCockpit(p, rect, time, reducedMotion);
    drawEvadeLines(p, rect, time, reducedMotion);
    for (const t of [...v.tags].sort((a, b) => b.dist - a.dist)) drawTag(t);
    const kick = hud.kick[p.id] ?? 0;
    if (p.alive && p.unarmed) { // 도시: 총이 없어 조준점·총알 표시가 없다
    } else if (p.alive) {
      const weapon = WEAPONS[p.weapon];
      const reloading = (weapon.trigger === 'release' && p.cooldown > 0) || (weapon.ownCooldown && (p.cooldowns[weapon.id] ?? 0) > 0)
        || (weapon.battery && p.battery <= 0) || (weapon.heat && p.overheat > 0);
      drawCrosshair(p, rect, p.flier ? false : reloading, kick, hud.hitMarker[p.id] ?? 0, v.crosshair);
      // 떼면 쏘는 무기를 조준 중이면 '떼면 발사'
      if (weapon.trigger === 'release' && !weapon.slash && !weapon.dash && inputs?.[p.id]?.aiming) {
        ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#FFD45E';
        ctx.fillText('떼면 발사', rect.x + rect.w / 2, rect.y + rect.h / 2 + 34 * crosshairScale());
      }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.font = 'bold 56px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#D9443A';
      ctx.strokeText('쓰러짐', rect.x + rect.w / 2, rect.y + rect.h * 0.42);
      ctx.fillText('쓰러짐', rect.x + rect.w / 2, rect.y + rect.h * 0.42);
    }
    drawHurt(p, rect, hud.hurtFrom[p.id], time, reducedMotion);
    if (!match.hub) drawRadar(match, p, rect);
    if (!p.unarmed) scaled(rect.x, rect.y + rect.h, Math.max(1, Math.min(uiScale, 1.3, rect.w / 560)), () => drawStatus(p, rect));
    drawStunned(p, rect);
    drawShieldHud(p, rect);
    drawAbility(p, rect);
    drawBlind(p, rect);
    drawNoteHud(p, rect);
    if (match.ranked) drawRankedHud(match, p, rect);
    if (match.zombie) drawZombieHud(ctx, match, p, rect);
    if (match.hub) drawHubHud(ctx, match, p, rect, uiScale);
    ctx.restore();
  }

  /**
   * 랭크전 목표 표시(화면 위 가운데 판): 경기 이름·우리 팀 역할, 탱크 쟁탈전은 탱크 체력·진행·대포 폭탄·내 폭탄,
   * 모함 점령전은 남은 시간·마커 A·B·C 게이지, 단검 배틀은 남은 인원. 쓰러져 있으면 다시 살아날 때까지 남은 초.
   */
  function drawRankedHud(match, p, rect) {
    const r = match.ranked;
    const cx = rect.x + rect.w / 2, top = rect.y + 104;
    const role = p.team === r.attack ? '공격팀' : '수비팀';
    const name = { tank: '탱크 쟁탈전', capture: '모함 점령전', dagger: '단검 배틀' }[r.kind];
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = 360, h = r.kind === 'dagger' ? 46 : 74;
    ctx.fillStyle = 'rgba(12,16,24,0.7)';
    ctx.beginPath(); ctx.roundRect(cx - w / 2, top, w, h, 12); ctx.fill();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(r.kind === 'dagger' ? name : `${name} · 우리 팀 ${role}`, cx, top + 16);
    ctx.font = 'bold 14px system-ui, sans-serif';
    if (r.kind === 'tank') {
      const t = r.tank;
      const k = Math.max(0, Math.min(1, (t.x - r.startX) / (r.goalX - r.startX)));
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(cx - 150, top + 32, 300, 8);
      ctx.fillStyle = TEAM_COLOR[r.defense]; ctx.fillRect(cx - 150, top + 32, 300 * k, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`탱크 ${r.moving ? '전진 중 ▶' : '멈춤'} · 진행 ${Math.round(k * 100)}% · 체력 ${Math.ceil(t.hp)}`, cx, top + 50);
      const known = r.bombs.length;
      ctx.fillStyle = '#FFB020';
      ctx.fillText(`대포 폭탄 ${r.cannon.bombs}/${RANKED.tank.needed} · 내 폭탄 ${p.bombs ?? 0} · 맵에 남은 폭탄 ${known}`, cx, top + 66);
    } else if (r.kind === 'capture') {
      const left = Math.ceil(r.timeLeft);
      ctx.fillStyle = left <= 20 ? '#FF5A4A' : '#FFFFFF';
      ctx.fillText(`남은 시간 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · 마커 ${RANKED.capture.win}개를 점령하면 공격팀 승리`, cx, top + 36);
      r.markers.forEach((m, i) => {
        const x = cx - 120 + i * 120;
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x - 40, top + 52, 80, 12);
        ctx.fillStyle = m.captured ? '#E0312B' : m.contested ? '#FFFFFF' : '#FF8A2A'; ctx.fillRect(x - 40, top + 52, 80 * m.gauge, 12);
        ctx.fillStyle = m.captured ? '#FF8A80' : '#7FB2FF';
        ctx.fillText(m.id, x - 52, top + 58);
      });
    } else {
      const alive = (team) => match.players.filter((q) => q.team === team && q.alive).length;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`우리 팀 ${alive(p.team)}명 · 상대 팀 ${alive(p.team === 'earth' ? 'isb' : 'earth')}명`, cx, top + 34);
    }
    if (!p.alive && p.respawnIn > 0) {
      ctx.font = 'bold 26px system-ui, sans-serif'; ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${Math.ceil(p.respawnIn)}초 뒤 다시 살아납니다`, cx, rect.y + rect.h * 0.55);
    }
    ctx.restore();
  }

  /**
   * 메모 개선 HUD: 저격총 스코프(꾹 누르는 동안 둥근 조준경 밖이 검게), 개틀링 충전 막대.
   */
  function drawNoteHud(p, rect) {
    if (!p.alive) return;
    const w = WEAPONS[p.weapon];
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    ctx.save();
    if (w?.zoom >= SCOPE_ZOOM && p.ads && !p.reload && !p.flier && !p.plane) {
      const r = Math.min(rect.w, rect.h) * 0.42;
      ctx.fillStyle = 'rgba(0,0,0,0.92)';
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      // 조준경 십자선(가운데는 비움)과 거리 눈금
      ctx.strokeStyle = 'rgba(10,10,10,0.9)'; ctx.lineWidth = 2;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx + dx * 14, cy + dy * 14); ctx.lineTo(cx + dx * r, cy + dy * r); ctx.stroke();
      }
      ctx.lineWidth = 4;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) {
        ctx.beginPath(); ctx.moveTo(cx + dx * r * 0.55, cy + dy * r * 0.55); ctx.lineTo(cx + dx * r, cy + dy * r); ctx.stroke();
      }
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx - 6, cy + i * r * 0.1); ctx.lineTo(cx + 6, cy + i * r * 0.1); ctx.stroke();
      }
      ctx.fillStyle = '#E0312B';
      ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#FFD45E';
      ctx.fillText(`스코프 ${w.zoom}배${w.headshotKill ? ' · 머리를 맞히면 즉사' : ''}`, cx, cy + r + 24);
    }
    // 개틀링 충전: 조준점 아래 막대
    if (w?.charge && p.charge > 0) {
      const k = Math.min(1, p.charge / w.charge.max);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - 80, cy + 46, 160, 12);
      ctx.fillStyle = k >= 1 ? '#FFC53D' : '#F2A33A'; ctx.fillRect(cx - 80, cy + 46, 160 * k, 12);
      ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#FFFFFF';
      ctx.fillText(k >= 1 ? '가득 충전! 떼면 발사' : `충전 ${Math.round(k * 100)}%`, cx, cy + 76);
    }
    ctx.restore();
  }

  /** 폭동 진압 방패를 세웠으면: 화면 아래쪽에 투명한 방패 테두리와 남은 막을 피해·시간 */
  function drawShieldHud(p, rect) {
    if (!p.alive || !p.shield) return;
    const sh = p.shield;
    const w = rect.w * 0.5, h = rect.h * 0.3, x = rect.x + rect.w / 2 - w / 2, y = rect.y + rect.h - h - 8;
    ctx.save();
    // 방패를 손에 들고 있지 않으면(다른 무기로 바꿈) 3D 방패 대신 화면 아래에 방패 테두리를 그린다
    if (p.weapon !== 'riotshield') {
      ctx.fillStyle = 'rgba(184,210,234,0.14)';
      ctx.strokeStyle = 'rgba(20,24,30,0.85)';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.roundRect(x, y, w, h + 40, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(232,236,242,0.5)';
      ctx.fillRect(x + 20, y + 26, w - 40, 10);
    }
    const k = Math.max(0, sh.hp / (sh.max ?? WEAPONS.riotshield.shield.hp));
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 4;
    const text = `🛡 방패 ${Math.ceil(sh.hp)} · ${Math.ceil(sh.t)}초`;
    ctx.strokeText(text, rect.x + rect.w / 2, y - 18);
    ctx.fillText(text, rect.x + rect.w / 2, y - 18);
    bar(rect.x + rect.w / 2 - 120, y - 4, 240, k, '#9FD8FF');
    ctx.restore();
  }

  /** 조준키 능력(카타나 반사·총검 돌진·얼음광선): 조준점 아래에 준비·남은 쿨타임. 총검은 지금 총 모드인지 칼 모드인지도 */
  function drawAbility(p, rect) {
    if (!p.alive) return;
    const w = WEAPONS[p.weapon];
    const [name, key, total] = w?.reflect ? ['반사', 'reflect', w.reflect.cooldown] : w?.lunge ? ['돌진', 'lunge', w.lunge.cooldown]
      : w?.beam ? ['얼음광선', 'beam', w.beam.cooldown] : w?.grapple ? ['갈고리', w.id, w.interval] : [];
    if (!key) return;
    const left = p.cooldowns[key] ?? 0, cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 62 * crosshairScale();
    const live = key === 'reflect' && p.reflect > 0;
    ctx.save();
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(cx - 50, cy, 100, 6);
    ctx.fillStyle = live ? '#FFE9A8' : left > 0 ? '#8E9AAB' : '#5FEFFF';
    ctx.fillRect(cx - 50, cy, 100 * (live ? p.reflect / w.reflect.time : 1 - left / total), 6);
    const text = (w.bayonet ? `${p.blade ? '칼' : '총'} 모드 · ` : '') + (live ? '반사 중!' : left > 0 ? `${name} ${left.toFixed(1)}초` : `${name} 준비`);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = '#FFFFFF';
    ctx.strokeText(text, cx, cy + 20); ctx.fillText(text, cx, cy + 20);
    ctx.restore();
  }

  /** 섬광에 눈이 멀었으면: 화면이 하얗게 바랬다가 서서히 돌아온다 */
  function drawBlind(p, rect) {
    const t = p.blind ?? 0;
    if (t <= 0 || !p.alive) return;
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.97, t / 1.2)})`;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(60,60,70,${Math.min(1, t)})`;
    ctx.fillText(`💥 섬광! 눈이 부심 ${t.toFixed(1)}초`, rect.x + rect.w / 2, rect.y + rect.h * 0.62);
    ctx.restore();
  }

  /** 떠오르는 글자(피해 숫자·MISS·퍽!) */
  /** 3D 화면 위 말풍선(꼬리가 아래 말하는 사람을 가리킴) */
  function drawBubble(b) {
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(b.text).width + 40, h = 58;
    const bx = Math.max(10, Math.min(ARENA_WIDTH - w - 10, b.x - w / 2)), by = Math.max(30, b.y - h - 26);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(bx, by, w, h, 14); ctx.fill(); ctx.stroke();
    const tx = Math.max(bx + 18, Math.min(bx + w - 18, b.x));
    ctx.beginPath(); ctx.moveTo(tx - 10, by + h - 1); ctx.lineTo(tx, by + h + 18); ctx.lineTo(tx + 10, by + h - 1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx - 10, by + h); ctx.lineTo(tx, by + h + 18); ctx.lineTo(tx + 10, by + h); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(b.text, bx + w / 2, by + h / 2 + 1);
  }

  /** 컷씬 중 사람 플레이어 체력(왼쪽 위, 위 검은 띠 아래) */
  function drawCinematicHp(players) {
    players.filter((p) => !p.ai).forEach((p, i) => {
      const x = 24, y = 34 + i * 58;
      ctx.fillStyle = 'rgba(10,14,24,0.6)';
      ctx.beginPath(); ctx.roundRect(x, y, 300, 50, 12); ctx.fill();
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = p.team === 'earth' ? '#8FD0FF' : '#FFB060';
      ctx.fillText(`${p.id} ${p.name}`, x + 12, y + 14);
      drawHpBar(ctx, x + 12, y + 27, 210, 14, p.hp, p.maxHp, false);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(`${Math.max(0, Math.round(p.hp))}`, x + 232, y + 34);
    });
  }

  function drawLabels(v) {
    ctx.save();
    ctx.beginPath(); ctx.rect(v.rect.x, v.rect.y, v.rect.w, v.rect.h); ctx.clip();
    for (const l of v.labels) {
      ctx.globalAlpha = Math.min(1, 3 * (1 - l.age / l.life));
      ctx.font = `bold ${l.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(12,14,20,0.9)'; ctx.fillStyle = l.color; // 하얀 숫자도 또렷하게 검은 테두리
      ctx.strokeText(l.text, l.sx, l.sy);
      ctx.fillText(l.text, l.sx, l.sy);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** 대교 가는 길: 남은 거리 막대 */
  function drawDriveHud(cut) {
    const k = Math.min(1, cut.dist / cut.length);
    const bw = 520, bx = ARENA_WIDTH / 2 - bw / 2, byy = 70;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(bx - 14, byy - 22, bw + 84, 44, 22); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#C6D0DC';
    ctx.beginPath(); ctx.roundRect(bx, byy - 8, bw, 16, 8); ctx.fill();
    ctx.fillStyle = TEAM_COLOR.earth;
    ctx.beginPath(); ctx.roundRect(bx, byy - 8, Math.max(16, bw * k), 16, 8); ctx.fill();
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('대교', bx + bw + 16, byy + 1);
  }

  /** 1인칭 3D 화면 위 2D 그리기(HUD·자막·화면 전환·카운트다운·건 카타). views는 world3d.draw()가 돌려준 화면 칸 */
  function drawOverlay(match, inputs, dt, time, reducedMotion, views, { mouseHint = false } = {}) {
    elapsedTime = match.tick * TICK;
    ctx.setTransform(canvas.width / ARENA_WIDTH, 0, 0, canvas.height / ARENA_HEIGHT, 0, 0);
    ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    // 건 카타는 옆에서 본 시점의 다른 화면(2D)으로 화면 전체를 덮는다
    if (match.gunkata) {
      drawGunKata(match, time, reducedMotion);
      return;
    }
    const paused = match.phase === 'paused';
    if (!paused) {
      for (const id of Object.keys(hud.hitMarker)) hud.hitMarker[id] = Math.max(0, hud.hitMarker[id] - dt);
      for (const id of Object.keys(hud.kick)) hud.kick[id] = Math.max(0, hud.kick[id] - dt * 6);
      for (const h of Object.values(hud.hurtFrom)) h.age += dt;
    }
    const cut = match.cutscene, killcam = match.killcam;
    for (const v of views) {
      if (!v.cinematic) drawFpsView(match, v, inputs, time, reducedMotion, dt);
      else {
        // 처치 컷씬: 이름표·체력바와 말풍선(무전·도발)도 보인다
        ctx.save();
        ctx.beginPath(); ctx.rect(v.rect.x, v.rect.y, v.rect.w, v.rect.h); ctx.clip();
        for (const t of [...v.tags].sort((a, b) => b.dist - a.dist)) drawTag(t);
        if (v.bubble) drawBubble(v.bubble);
        ctx.restore();
      }
      drawLabels(v);
    }
    if (views.length > 1) {
      ctx.fillStyle = '#0D0F14';
      ctx.fillRect(ARENA_WIDTH / 2 - 3, 0, 6, ARENA_HEIGHT);
      if (views.length > 2) ctx.fillRect(0, ARENA_HEIGHT / 2 - 3, ARENA_WIDTH, 6);
    }
    // 컷씬·처치 컷씬 동안에도 사람 플레이어의 체력바를 왼쪽 위에 보여 준다
    if ((killcam || cut) && views.every((v) => v.cinematic)) scaled(0, 0, Math.min(uiScale, 1.8), () => drawCinematicHp(match.players));
    if (killcam) {
      drawKillcamOverlay(killcam, time, reducedMotion);
    } else if (cut) {
      if (['stairs', 'lightning', 'parachute', 'drive'].includes(cut.kind) && cut.fade > 0) {
        ctx.fillStyle = `rgba(0,0,0,${cut.fade})`;
        ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      }
      if (cut.kind === 'lightning' && cut.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${cut.flash})`;
        ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      }
      if (cut.kind === 'drive' && !cut.switched) drawDriveHud(cut);
      drawLetterbox(cut);
    } else {
      if (views.length === 1 && !match.zombie && !match.hub) {
        scaled(ARENA_WIDTH - 20, 20, Math.min(uiScale, 1.3), () => {
          drawTeamBox('isb', match.players, ARENA_WIDTH - 20 - TEAM_BOX.w, 20);
          drawTeamBox('earth', match.players, ARENA_WIDTH - 20 - TEAM_BOX.w, 20 + 52 + match.players.filter((p) => p.team === 'isb').length * 30);
        });
      }
      if (match.story) drawStoryHud(match.story);
    }
    if (match.phase === 'countdown') {
      ctx.font = 'bold 200px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = INK;
      const n = String(Math.ceil(match.countdown));
      ctx.strokeText(n, ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
      ctx.fillText(n, ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
    }
    // 마우스로 시점을 돌리려면 화면을 눌러 포인터를 잠근다
    if (mouseHint && !cut && !killcam) {
      const text = '화면을 클릭하면 마우스로 시점 조작 (Esc 일시정지)';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 30, top = match.zombie ? 92 : 18; // 좀비 모드는 웨이브 표시 아래에
      ctx.fillStyle = 'rgba(10,14,24,0.6)';
      ctx.beginPath(); ctx.roundRect(ARENA_WIDTH / 2 - w / 2, top, w, 38, 19); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(text, ARENA_WIDTH / 2, top + 20);
    }
  }

  return {
    /** step()이 돌려준 이벤트로 짧은 수명의 효과를 만든다(match를 주면 1인칭 HUD의 명중·맞은 방향 표시도). */
    addEvents(events, match = null) {
      hudEvents(events, match);
      for (const e of events) {
        if (e.type === 'fire') recoil[e.playerId] = RECOIL_TIME;
        if (e.type === 'hit') effects.push({ kind: 'hit', x: e.x, y: e.y, damage: e.damage, age: 0 });
        if (e.type === 'block') effects.push({ kind: 'block', x: e.x, y: e.y, age: 0 });
        if (e.type === 'explode') effects.push({ kind: 'explode', x: e.x, y: e.y, radius: e.radius, age: 0 });
        if (e.type === 'megalaser') effects.push({ kind: 'megalaser', x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, aim: e.aim, hit: e.hit, age: 0 });
        if (e.type === 'laser') effects.push({ kind: 'laser', x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, age: 0 });
        if (e.type === 'cover-break') effects.push({ kind: 'debris', x: e.x, y: e.y, age: 0 });
        if (e.type === 'dodge') effects.push({ kind: 'miss', x: e.x, y: e.y, age: 0 });
        if (e.type === 'kick') effects.push({ kind: 'kick', x: e.x, y: e.y, age: 0 });
        if (e.type === 'ceiling-break') effects.push({ kind: 'debris', x: e.x, y: e.y, age: 0 });
        if (e.type === 'land') effects.push({ kind: 'explode', x: e.x, y: e.y + 20, radius: 90, age: 0 });
        if (e.type === 'splash') effects.push({ kind: 'splash', x: e.x, y: e.y, age: 0 });
        if (e.type === 'drift') effects.push({ kind: 'snow', x: e.x, y: e.y - 60, age: 0 });
        if (e.type === 'bump') effects.push({ kind: 'bump', x: e.x, y: e.y - 70, age: 0 });
      }
    },
    drawOverlay,
    reset() {
      effects = [];
      hud.hitMarker = {}; hud.hurtFrom = {}; hud.kick = {};
      smokeFrom.clear();
      for (const id of Object.keys(recoil)) delete recoil[id];
      Object.assign(cam, { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, z: 1 });
    },
    draw(match, inputs, dt, time, reducedMotion) {
      elapsedTime = match.tick * TICK;
      ctx.setTransform(canvas.width / ARENA_WIDTH, 0, 0, canvas.height / ARENA_HEIGHT, 0, 0);
      // 스토리 모드 건 카타: 옆에서 본 시점의 다른 화면
      if (match.gunkata) {
        drawGunKata(match, time, reducedMotion);
        return;
      }
      const killcam = match.killcam;
      moveCamera(killcam, dt, reducedMotion);
      ctx.save();
      if (cam.z > 1.001) {
        // 확대해도 경기장 밖이 보이지 않게 중심을 가둔다
        const hw = ARENA_WIDTH / 2 / cam.z, hh = ARENA_HEIGHT / 2 / cam.z;
        const cx = Math.min(ARENA_WIDTH - hw, Math.max(hw, cam.x)), cy = Math.min(ARENA_HEIGHT - hh, Math.max(hh, cam.y));
        ctx.translate(ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
        ctx.scale(cam.z, cam.z);
        ctx.translate(-cx, -cy);
      }
      // 천장이 울리는 장면(쿠쿵!): 화면이 흔들린다
      if (killcam?.shot.mode === 'rumble' && !reducedMotion) ctx.translate(Math.sin(time * 70) * 12, Math.cos(time * 53) * 9);
      const story = match.story;
      // 스토리 모드 2스테이지는 복도, 3스테이지는 하늘, 4스테이지는 비 내리는 밤의 도로 배경. 라이트닝 컷씬에서 옥상으로 올라가면 옥상 배경.
      const roofScene = match.cutscene?.kind === 'lightning' && match.cutscene.scene === 'roof' && story.stage !== 'sky';
      const driving = match.cutscene?.kind === 'drive' && !match.cutscene.switched;
      if (driving) drawDrive(match, match.cutscene, time, reducedMotion);
      else if (story?.stage === 'sky') drawSkyBackground(time, reducedMotion);
      else if (story?.stage === 'road') drawRoadBackground(time, reducedMotion);
      else if (story?.stage === 'bridge') drawBridgeBackground(story, time, reducedMotion);
      else ctx.drawImage((story?.stage === 'corridor' && !roofScene ? assets.corridor : assets.arena).img, 0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      if (story?.elevator && !roofScene) drawElevator(story.elevator);
      if (story?.turrets && !roofScene) for (const t of story.turrets) drawTurret(t, story, time, reducedMotion);
      if (story?.ceiling) drawCeiling(story.ceiling, time, reducedMotion);
      if (match.cutscene?.kind === 'stairs') drawStairsDoor(match.cutscene, story.stage);

      // 배경 레일은 장식이므로 정확한 판정 Y에 기준선을 덧그린다.
      ctx.lineWidth = 2;
      ctx.globalAlpha = driving ? 0 : 0.5;
      for (const team of ['isb', 'earth']) {
        ctx.strokeStyle = TEAM_COLOR[team];
        ctx.beginPath();
        ctx.moveTo(MIN_X, RAIL_Y[team]); ctx.lineTo(MAX_X, RAIL_Y[team]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (!driving) drawCovers(match.covers, story?.stage === 'road' ? time : null, reducedMotion);

      const paused = match.phase === 'paused';
      const cut = match.cutscene;
      // 5스테이지 대교: 다리 위에 멈춰 선 차들(요원은 낙하산으로 그 지붕에 내려앉는다)
      if (story?.stage === 'bridge' && !driving) {
        for (const p of match.players) if (p.carX !== undefined) drawParkedCar(p.carX, RAIL_Y[p.team], p.team, p.alive ? 1 : 0.7);
      }
      for (const p of match.players) {
        if (!paused && recoil[p.id] > 0) recoil[p.id] -= dt;
        if (p.entering || driving) continue; // 줄 타고 내려오는 요원은 헬리콥터 위에 그린다
        // 라이트닝 컷씬: 하늘로 바뀌기 전에는 주인공·라이트닝을 컷씬이 따로 그린다(동료는 안 보임)
        if (cut?.kind === 'lightning' && !cut.switched && p.team === 'earth') continue;
        // 낙하산 컷씬: 지구방위팀(라이트닝·낙하산·차)은 컷씬이 따로 그린다
        if (cut?.kind === 'parachute' && p.team === 'earth') continue;
        // 4스테이지 도로: 모두 달리는 차 지붕 위에 선다
        if (story?.stage === 'road' && !(cut && p.id === cut.bossId)) drawCar(p.x, p.y, p.team, time, reducedMotion, p.alive ? 1 : 0.7);
        // 데스스타 엔딩: 데스스타와 컷씬 주인공의 라이트닝은 따로 그린다
        if (cut?.kind === 'deathstar' && (p.id === cut.bossId || p.id === cut.heroId)) continue;
        if (cut?.kind === 'stairs' && p.team === 'earth') {
          // 계단 컷씬의 주인공: 계단실 문으로 걸어가 내려가며 작아지고 흐려진다(복도에서는 문에서 걸어 나온다)
          const h = cut.heroes.find((c) => c.id === p.id);
          if (!h || h.alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = h.alpha;
          drawPlayer({ ...p, alive: h.alive, x: h.x, y: h.y, scale: p.scale * h.scale, aim: -Math.PI / 2, hurt: 0 },
            { moveAxis: h.walk, aiming: false }, time, reducedMotion);
          ctx.restore();
          continue;
        }
        if (cut && p.id === cut.bossId) continue; // 엔딩 컷씬의 보스는 따로 그린다
        if (cut && p.id === cut.heroId) {
          // 컷씬의 주인공: 권총(R-10 컷씬 끝에는 RPG)을 들고 보스를 겨누며, 발차기 때 앞으로 뛰어든다
          const pose = { ...p, x: cut.hero.x, y: cut.hero.y - cut.hero.lunge * 50, aim: cut.hero.aim, weapon: cut.hero.weapon };
          drawPlayer(pose, { moveAxis: 0, aiming: false }, time, reducedMotion);
          if (cut.hero.weapon === 'rpg' && !cut.rocket) drawHeldRpg(pose);
          continue;
        }
        drawPlayer(p, inputs[p.id], time, reducedMotion);
      }

      // 존슨 요원의 빨간 조준선(곧 저격총이 이 선을 따라 날아온다)
      const sniper = story?.sniper?.lines;
      if (sniper && !killcam) drawSniperLines(sniper, Math.min(1, sniper.t / WEAPONS.jsniper.volley.aim), time, reducedMotion);

      for (const b of match.projectiles) {
        if (b.weapon === 'jsniper') {
          // 존슨 요원의 저격탄: 붉게 빛나는 긴 탄
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.strokeStyle = 'rgba(255,40,40,0.4)';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(16, 0); ctx.stroke();
          ctx.drawImage(assets.bullet.img, -24, -7, 48, 14);
          ctx.restore();
          continue;
        }
        if (b.weapon === 'jet') {
          // 전투기 미사일: 팀 로켓과 구분되는 붉은 동체 + 흰 테두리, 꼬리 불꽃
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.fillStyle = '#FFB23F';
          ctx.beginPath();
          ctx.moveTo(-16, -5); ctx.lineTo(-30 - Math.random() * 8, 0); ctx.lineTo(-16, 5);
          ctx.fill();
          ctx.fillStyle = '#D9443A';
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(20, 0); ctx.lineTo(10, -7); ctx.lineTo(-16, -7); ctx.lineTo(-16, 7); ctx.lineTo(10, 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          continue;
        }
        if (b.thrown) {
          // 수류탄: 날아가는 동안 커졌다 작아지며 포물선처럼 보이게 한다.
          const k = Math.min(1, Math.abs(b.y - b.startY) / Math.max(1, Math.abs(b.endY - b.startY)));
          const r = 11 * (1 + 0.7 * Math.sin(Math.PI * k));
          ctx.fillStyle = 'rgba(48,53,62,0.25)';
          ctx.beginPath();
          ctx.arc(b.x + 8, b.y + 10, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#4E6B3A';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#C9CDD2';
          ctx.fillRect(b.x - r * 0.3, b.y - r - 5, r * 0.6, 6);
          continue;
        }
        if (b.weapon === 'crossbow') {
          // 석궁 화살: 가는 나무 살 + 은색 촉 + 깃
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.strokeStyle = '#8A5A2B';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(12, 0); ctx.stroke();
          ctx.fillStyle = '#C9CDD2';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(10, -5); ctx.lineTo(10, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#D9443A';
          ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-26, -6); ctx.lineTo(-14, 0); ctx.lineTo(-26, 6); ctx.closePath(); ctx.fill();
          ctx.restore();
          continue;
        }
        if (b.weapon === 'shotgun') {
          // 샷건 산탄: 작고 둥근 알갱이
          ctx.fillStyle = '#FFD45E';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          continue;
        }
        if (b.weapon === 'laser') {
          // R-10 레이저 탄환: 붉게 빛나는 짧은 빛줄기
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(255,40,40,0.35)';
          ctx.lineWidth = 14;
          ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(16, 0); ctx.stroke();
          ctx.strokeStyle = '#FF2A2A';
          ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(14, 0); ctx.stroke();
          ctx.strokeStyle = '#FFE3E3';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(12, 0); ctx.stroke();
          ctx.restore();
          continue;
        }
        if (b.weapon === 'turret' || b.weapon === 'tank' || b.weapon === 'ship') {
          // 복도 포탑 포탄: 검은 쇳덩이 + 노란 불꽃 꼬리
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.fillStyle = '#FFB23F';
          ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(-28 - (reducedMotion ? 0 : Math.random() * 8), 0); ctx.lineTo(-10, 6); ctx.fill();
          ctx.fillStyle = '#2A2E35';
          ctx.strokeStyle = '#FFD45E';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.restore();
          continue;
        }
        if (b.weapon === 'flak') {
          // 데스스타 산탄: 주황 포탄
          ctx.fillStyle = '#FF8A3D';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          continue;
        }
        if (b.weapon === 'dualrpg') {
          // 윌슨 요원의 작은 로켓: 지나간 길에 연기를 남긴다(연기는 효과로 따로 그림)
          if (!paused && !reducedMotion) puffSmoke(b);
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.fillStyle = '#FFB23F';
          ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(-24 - (reducedMotion ? 0 : Math.random() * 8), 0); ctx.lineTo(-14, 4); ctx.fill();
          ctx.drawImage(assets.rocket.img, -17, -8.5, 34, 17);
          ctx.restore();
          continue;
        }
        const rocket = b.weapon === 'rpg' || b.weapon === 'missile' || b.weapon === 'dsmissile';
        const { img } = assets[rocket ? 'rocket' : 'bullet'];
        const sniper = b.weapon === 'sniper';
        const smg = b.weapon === 'smg';
        const w = rocket ? 44 : sniper ? 48 : smg ? 24 : 32, h = rocket ? 22 : sniper ? 14 : smg ? 12 : 16;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();
      }

      if (match.jet?.kind === 'tank') drawTank(match.jet, time, reducedMotion);
      else if (match.jet?.kind === 'ship') drawShip(match.jet, time, reducedMotion);
      else if (match.jet) drawJet(match.jet);
      if (cut?.kind === 'parachute') drawParachuteCutscene(match, cut, time, reducedMotion);
      else if (cut?.kind === 'wilson') {
        // 윌슨 요원 엔딩: 비틀거리던 윌슨 요원이 탄 차가 미끄러지며 빙글 돌아 뒤로 처지고, 갓길에 부딪혀 터진다
        const { car } = cut;
        const boss = match.players.find((p) => p.id === cut.bossId);
        if (boss && car.alpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = car.alpha;
          ctx.translate(car.x, car.y);
          ctx.rotate(car.angle);
          ctx.translate(-car.x, -car.y);
          drawCar(car.x, car.y, 'isb', time, reducedMotion);
          drawPlayer({ ...boss, alive: true, hp: 0, x: car.x, y: car.y, aim: Math.PI / 2, hurt: 0.2 }, { moveAxis: 0, aiming: false }, time, reducedMotion);
          ctx.restore();
        }
      }
      else if (cut?.kind === 'johnson') {
        // 존슨 요원 엔딩: 얼어붙은 다리에서 빙글 돌며 미끄러져 난간 너머 강으로 떨어진다(작아지며 흐려짐)
        const j = cut.johnson;
        const boss = match.players.find((p) => p.id === cut.bossId);
        if (boss && j.alpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = j.alpha;
          ctx.translate(j.x, j.y);
          ctx.rotate(j.angle);
          ctx.translate(-j.x, -j.y);
          drawPlayer({ ...boss, alive: true, hp: 0, x: j.x, y: j.y, scale: j.scale, aim: Math.PI / 2, hurt: 0.2, weapon: 'pistol' },
            { moveAxis: 0, aiming: false }, time, reducedMotion);
          ctx.restore();
        }
      }
      else if (cut?.kind === 'r10') drawR10Cutscene(match, cut, time, reducedMotion);
      else if (cut?.kind === 'smith') drawCutsceneActors(match, cut, time, reducedMotion);
      else if (cut?.kind === 'lightning' && !cut.switched) drawLightningCutscene(match, cut, inputs, time, reducedMotion);
      else if (cut?.kind === 'deathstar') {
        const c = cut;
        drawDeathstar(c.ds.x, c.ds.y + DS_DRAW_DY, DS_DRAW_SCALE * c.ds.scale, time, reducedMotion, c.ds.alpha, c.ds.angle);
        // 승리의 롤: 옆으로 한 바퀴(가로 폭이 cos로 줄었다 늘어남)
        ctx.save();
        ctx.translate(c.hero.x, c.hero.y);
        ctx.scale(Math.cos(c.hero.roll) || 0.05, 1);
        drawLightning(0, 0, 0, 1.05, time, reducedMotion);
        ctx.restore();
      }
      if (match.story) {
        drawStoryCraft(match.story, time, reducedMotion);
        for (const p of match.players) if (p.entering) drawEntering(p, inputs[p.id], time, reducedMotion);
      }

      if (!paused) for (const fx of effects) fx.age += dt;
      effects = effects.filter((fx) => fx.age < (fx.kind === 'smoke' ? SMOKE_TIME : EFFECT_TIME));
      for (const fx of effects) {
        if (fx.kind === 'smoke') {
          // 회색 연기: 커지며 옅어지고 바람에 조금 뒤로 밀린다
          const k = fx.age / SMOKE_TIME;
          ctx.fillStyle = `rgba(${150 + fx.seed * 6},${150 + fx.seed * 6},${158 + fx.seed * 6},${0.55 * (1 - k)})`;
          ctx.beginPath();
          ctx.arc(fx.x - (reducedMotion ? 0 : fx.age * 60), fx.y - (reducedMotion ? 0 : fx.age * 10), 9 + 22 * k, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        if (fx.kind === 'megalaser') {
          if (fx.age < MEGA_TIME) drawMegaLaser(fx);
          continue;
        }
        if (fx.kind === 'laser') {
          if (fx.age >= LASER_TIME) continue;
          // 붉은 레이저: 넓고 옅은 빛 + 가운데 밝은 심
          ctx.globalAlpha = 1 - fx.age / LASER_TIME * 0.6;
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(255,40,40,0.35)';
          ctx.lineWidth = 16;
          ctx.beginPath(); ctx.moveTo(fx.x1, fx.y1); ctx.lineTo(fx.x2, fx.y2); ctx.stroke();
          ctx.strokeStyle = '#FF2A2A';
          ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(fx.x1, fx.y1); ctx.lineTo(fx.x2, fx.y2); ctx.stroke();
          ctx.strokeStyle = '#FFD0D0';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(fx.x1, fx.y1); ctx.lineTo(fx.x2, fx.y2); ctx.stroke();
          ctx.lineCap = 'butt';
          ctx.globalAlpha = 1;
          continue;
        }
        if (fx.kind === 'splash' || fx.kind === 'snow') {
          // 풍덩(강물 물기둥과 퍼지는 물결) · 눈더미에 부딪힌 눈보라
          const k = fx.age / EFFECT_TIME;
          const water = fx.kind === 'splash';
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = water ? '#BFE3FF' : '#FFFFFF';
          ctx.lineWidth = 5;
          for (const r of water ? [40, 80, 120] : [30, 60]) {
            ctx.beginPath(); ctx.ellipse(fx.x, fx.y, r * (0.4 + k), r * 0.5 * (0.4 + k), 0, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = water ? 'rgba(220,240,255,0.9)' : 'rgba(255,255,255,0.95)';
          for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i - 4.5) * 0.28;
            const d = (reducedMotion ? 0.5 : k) * (water ? 160 : 90);
            ctx.beginPath(); ctx.arc(fx.x + Math.cos(a) * d, fx.y + Math.sin(a) * d * (water ? 1.4 : 0.8), water ? 10 : 7, 0, Math.PI * 2); ctx.fill();
          }
          floatText(water ? '풍덩!!' : '퍽!', fx.x + 70, fx.y - 50, water ? '#2F6FD6' : '#6B7380');
          ctx.globalAlpha = 1;
          continue;
        }
        if (fx.kind === 'bump') {
          ctx.globalAlpha = 1 - fx.age / EFFECT_TIME;
          floatText('덜컹!', fx.x - 70, fx.y - (reducedMotion ? 0 : fx.age * 50), '#D9443A');
          ctx.globalAlpha = 1;
          continue;
        }
        if (fx.kind === 'miss') {
          ctx.globalAlpha = 1 - fx.age / EFFECT_TIME;
          floatText('MISS', fx.x + 60, fx.y - 40 - (reducedMotion ? 0 : fx.age * 60), '#9A9EA5');
          ctx.globalAlpha = 1;
          continue;
        }
        if (fx.kind === 'kick') {
          const size = 150 * (reducedMotion ? 1 : 0.6 + fx.age * 1.5);
          ctx.globalAlpha = 1 - fx.age / EFFECT_TIME;
          ctx.drawImage(assets['hit-spark'].img, fx.x - size / 2, fx.y - size / 2, size, size);
          ctx.font = 'bold 72px system-ui, sans-serif';
          ctx.lineWidth = 10;
          ctx.strokeStyle = '#fff';
          ctx.fillStyle = '#D9443A';
          ctx.textAlign = 'center';
          ctx.strokeText('퍽!', fx.x + 90, fx.y - 30);
          ctx.fillText('퍽!', fx.x + 90, fx.y - 30);
          ctx.globalAlpha = 1;
          continue;
        }
        if (fx.kind === 'debris') {
          if (fx.age < DEBRIS_TIME) drawDebris(fx, reducedMotion);
          continue;
        }
        if (fx.kind === 'explode') {
          if (fx.age >= EXPLODE_TIME) continue;
          const k = fx.age / EXPLODE_TIME;
          const r = (fx.radius ?? WEAPONS.rpg.splash.radius) * (reducedMotion ? 1 : 0.4 + 0.6 * k);
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = '#FF9D3F';
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFD45E';
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, r * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          continue;
        }
        if (fx.age < SPARK_TIME) {
          const size = fx.kind === 'block' ? 40 : 72;
          ctx.drawImage(assets['hit-spark'].img, fx.x - size / 2, fx.y - size / 2, size, size);
        }
        if (fx.kind === 'hit') {
          const rise = reducedMotion ? 0 : fx.age * 60;
          floatText(`-${fx.damage}`, fx.x + 50, fx.y - 30 - rise, '#D9443A');
        }
      }

      if (killcam) drawKillcamWorld(match, killcam, time, reducedMotion);
      ctx.restore(); // 카메라 끝: 아래는 화면에 고정된 안내

      if (killcam) {
        drawKillcamOverlay(killcam, time, reducedMotion);
      } else if (cut) {
        // 계단 컷씬: 스테이지가 바뀌는 동안 화면이 어두워졌다 밝아진다
        if (['stairs', 'lightning', 'parachute', 'drive'].includes(cut.kind) && cut.fade > 0) {
          ctx.fillStyle = `rgba(0,0,0,${cut.fade})`;
          ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
        }
        // 라이트닝 이륙: 하얗게 번쩍이며 하늘로
        if (cut.kind === 'lightning' && cut.flash > 0) {
          ctx.fillStyle = `rgba(255,255,255,${cut.flash})`;
          ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
        }
        drawLetterbox(cut);
      } else {
        drawTeam('isb', match.players);
        drawTeam('earth', match.players);
        if (match.story) drawStoryHud(match.story);
      }

      if (match.phase === 'countdown') {
        ctx.font = 'bold 200px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#fff';
        ctx.fillStyle = INK;
        const n = String(Math.ceil(match.countdown));
        ctx.strokeText(n, ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
        ctx.fillText(n, ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
      }
    },
  };
}

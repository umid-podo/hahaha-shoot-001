import * as THREE from '../vendor/three.module.min.js';
import {
  ARENA_WIDTH, ARENA_HEIGHT, RAIL_Y, TEAM_COLOR, CHARACTERS, JET, TANK, SHIP, TURRETS, WEAPONS, MUZZLE_OFFSET, EVADE, RANKED, ADS_ZOOM, SCOPE_ZOOM,
} from '../game/config.js';
const EVADE_TIME = EVADE.time;
import {
  ELEVATOR, CEILING_X, ROOF_STAIRS, CORRIDOR_STAIRS, DRIVE_ROAD, DRIVE_Y, CARRIER_Y,
} from '../game/story.js';
import * as M from './models.js';
import { prefab, fuse, hasCharacter, SOLID } from './assets3d.js';
import { itemGeometry } from './props.js';
import { heldItem } from '../game/hub.js';
import { makeFigure } from './figures.js';
import { isCitizen } from './citizens.js';
import { surface, tiledBox, tiledFloor } from './surfaces.js';
import { SKIES, paintSky, skyEnvironment } from './sky.js';
import { createViewmodel, makeBullet, makeArrow, sharedShotGeometries, getFlashTexture, getSmokeTexture, vmFov, makeHeldGun, poseHeldGun, hasHeldGun, makeSpear, makeKnifeShot } from './guns.js';
import { segmentRectTime } from '../game/collision.js';
import { structureHit, groundAt } from '../game/terrain.js';
import { modStore } from '../game/mods.js';
import { viewRects } from './views.js';
import { STAGE_BUILDERS, STAGE_SKIES } from './stages.js';
import { buildCity, buildLobby, HUB_SKIES } from './hubstage.js';
import { PLAN_STAGES, PLAN_SKIES } from './planstages.js';
Object.assign(SKIES, STAGE_SKIES, HUB_SKIES, PLAN_SKIES);
Object.assign(STAGE_BUILDERS, { city: buildCity, lobby: buildLobby, ...PLAN_STAGES });

/**
 * 1인칭 3D 화면(three.js). 게임 상태(경기장 위에서 본 2D 좌표)를 그대로 읽어 3D로 그린다.
 * 경기장의 (x, y)는 3D의 (X, Z), 높이는 Y. 1단위 = 경기장 1px(몸 반지름 30 ≈ 40cm, 눈높이 EYE).
 * 사람 플레이어마다 그 사람의 눈으로 본 화면(1인칭)을 그리고, 둘이면 화면을 좌우로 나눈다(P1 왼쪽, P2 오른쪽).
 * 컷씬·처치 컷씬(킬캠)·대교 가는 길(운전)은 장면에 맞춘 카메라 하나로 화면 전체에 그린다.
 * 캐릭터는 뼈대가 달린 3D 모델(figures.js), 탈것·장치·건축물은 models.js의 모델로 그린다(Blender로 만든 assets/models).
 * HUD(조준점·체력·이름표·피해 숫자)는 hud.js가 2D 캔버스에 그리고, 여기서는 그 위치(화면 좌표)를 계산해 넘긴다.
 */

export const EYE = 128;          // 눈높이
const GUN_Y = 84;                 // 탄이 날아가는 높이
const PLANE_Y = 70;               // 하늘(공중전): 비행기가 나는 높이(이 높이를 기준면으로 본다)
const CAR_ROOF = 58;              // 도로: 차 지붕 높이(그 위에 선다)
const HELI_ALT = 330;             // 헬리콥터·건쉽이 떠 있는 높이
const JET_ALT = 360;              // 전투기 높이
const COVER_H = 84;               // 엄폐물 높이(눈높이 아래라 넘어 보인다)
const FOV = 74;
/** 화면 칸별 회피 시야 넓힘 정도(0~1) */
const evadeKick = new Map();
/** 화면 칸별 지금 스코프 확대 배율(1이면 그대로) */
const scopeZoom = new Map();
/** 이 사람이 지금 들여다보는 배율: 조준키를 누르고 있으면(p.ads) 그 무기의 zoom, 아니면 1 */
export function scopedZoom(p, cinematic = null) {
  if (!p?.alive || cinematic || p.flier || p.plane || p.reload) return 1;
  const w = WEAPONS[p.weapon];
  return w && p.ads ? w.zoom ?? ADS_ZOOM : 1;
}
const DS_SCALE = 1.6;             // 데스스타 모델 크기(거대 비행선)
const GUNSHIP_LIFT = 80;          // 강습 건쉽 모델을 발 높이(z)에서 띄우는 높이(캐논이 탄 높이에 오게)

const UP = new THREE.Vector3(0, 1, 0);
const toV = (x, h, y) => new THREE.Vector3(x, h, y);
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const ease = (k) => { const q = clamp01(k); return q * q * (3 - 2 * q); };

/** 2D 캔버스에 그린 그림을 텍스처로 */
function canvasTexture(w, h, draw, { repeat = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

export function createWorld3D(canvas, wrap, assets) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setScissorTest(true);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  // 거대한 경기장(가로 1만 5천 넘음) 끝까지 보이게 멀리까지 그린다
  const cameras = Array.from({ length: 4 }, () => new THREE.PerspectiveCamera(FOV, 1.6, 4, 40000)); // 화면 나누기 최대 4칸
  const cine = new THREE.PerspectiveCamera(58, 1.6, 4, 40000);
  const camState = { pos: new THREE.Vector3(800, 400, 1300), look: new THREE.Vector3(800, 60, 500), ready: false };
  let cssW = 1600, cssH = 1000;

  function resize() {
    const scale = Math.min(wrap.clientWidth / ARENA_WIDTH, wrap.clientHeight / ARENA_HEIGHT);
    cssW = Math.max(1, Math.round(ARENA_WIDTH * scale));
    cssH = Math.max(1, Math.round(ARENA_HEIGHT * scale));
    renderer.setSize(cssW, cssH, false);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  }
  new ResizeObserver(resize).observe(wrap);
  resize();

  // ── 화질 자동 조절: 한동안 느리면(평균 초당 38장 미만) 해상도 → 그림자 선명도 → 그림자 순서로 한 단계씩 낮춘다 ──
  const pace = { last: 0, sum: 0, count: 0, level: 0 };
  function watchPace() {
    const now = performance.now(), gap = now - pace.last;
    pace.last = now;
    if (gap > 250) return; // 탭 전환·멈춤·불러오기
    pace.sum += gap; pace.count++;
    if (pace.count < 120) return;
    const slow = pace.sum / pace.count > 26;
    pace.sum = pace.count = 0;
    if (!slow || pace.level >= 4) return;
    pace.level++;
    if (pace.level === 1) renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.25));
    else if (pace.level === 2) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    else if (pace.level === 3) renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), 0.85));
    else sun.castShadow = false;
    resize();
  }

  // ── 조명(무대마다 하늘·빛의 색과 방향을 바꾼다: sky.js의 SKIES) ──
  const hemi = new THREE.HemisphereLight('#AFC6FF', '#3A3A44', 1);
  const sun = new THREE.DirectionalLight('#FFFFFF', 2);
  const sunDir = new THREE.Vector3(0.5, 0.8, 0.4);
  const SHADOW_RANGE = 1500; // 카메라 둘레에서 그림자를 그리는 반지름
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 2.5;
  sun.shadow.intensity = 0.85;
  Object.assign(sun.shadow.camera, { left: -SHADOW_RANGE, right: SHADOW_RANGE, top: SHADOW_RANGE, bottom: -SHADOW_RANGE, near: 100, far: 9000 });
  scene.add(hemi, sun, sun.target);
  const skies = new Map();
  /** 무대의 하늘·조명을 켠다. 한 번 그린 하늘은 다시 쓴다 */
  function setSky(name) {
    const look = SKIES[name];
    if (!skies.has(name)) { const sky = paintSky(look.sky); skies.set(name, { sky, env: skyEnvironment(renderer, sky).texture }); }
    const { sky, env: light } = skies.get(name);
    scene.background = look.flat ? new THREE.Color(look.flat) : sky;
    scene.environment = light;
    scene.environmentIntensity = look.env;
    hemi.color.set(look.hemi[0]); hemi.groundColor.set(look.hemi[1]); hemi.intensity = look.hemi[2];
    sun.color.set(look.sun.color); sun.intensity = look.sun.intensity;
    sunDir.fromArray(look.sun.dir).normalize();
    fogColor = look.fog;
  }
  /** 도시의 밤낮: 해(달)·하늘빛·안개 색을 지금 시각에 맞춘다 */
  function light(k) {
    sun.color.set(k.sun); sun.intensity = k.power; sunDir.fromArray(k.dir).normalize();
    hemi.color.set(k.up); hemi.groundColor.set(k.down); hemi.intensity = k.hemi;
    scene.environmentIntensity = k.env;
    fogColor = k.fog; scene.fog?.color.set(k.fog);
  }
  let fogColor = '#000000';
  function setFog(near, far) { scene.fog = new THREE.Fog(fogColor, near, far); }
  /** 그림자 영역을 카메라 앞쪽으로 옮긴다. 그림자가 떨리지 않게 그림자 맵 한 칸 단위로만 움직인다 */
  const sunRight = new THREE.Vector3(), sunUp = new THREE.Vector3(), focus = new THREE.Vector3();
  function followShadow(cam) {
    cam.getWorldDirection(focus);
    focus.y = 0;
    focus.normalize().multiplyScalar(SHADOW_RANGE * 0.72).add(cam.position);
    focus.y = Math.max(-200, cam.position.y - 200);
    sunRight.crossVectors(THREE.Object3D.DEFAULT_UP, sunDir).normalize();
    sunUp.crossVectors(sunDir, sunRight);
    const texel = (SHADOW_RANGE * 2) / sun.shadow.mapSize.x;
    const snap = (axis) => { const d = focus.dot(axis); focus.addScaledVector(axis, Math.round(d / texel) * texel - d); };
    snap(sunRight); snap(sunUp);
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(sunDir, 4500);
    sun.target.updateMatrixWorld();
  }

  // ── 무대(경기장 환경). key가 바뀔 때만 새로 만든다 ──
  let env = { key: null, group: null, update: () => {} };
  function setEnv(key, match) {
    if (env.key === key) return;
    if (env.group) scene.remove(env.group);
    const group = new THREE.Group();
    scene.add(group);
    const builders = { cloud: buildCloud, field: buildField, fortress: buildFortress, arena: buildRooftop, rooftop: buildRooftop, corridor: buildCorridor, sky: buildSky, road: buildRoad, bridge: buildBridge, drive: buildDrive };
    const SKY_OF = { arena: 'rooftop', field: 'rooftop', fortress: 'rooftop' };
    setSky(SKY_OF[key] ?? key);
    const tools = { setFog, makeRain, cloudMaterials, cityBuilding, canvasTexture, put, light };
    env = { key, group, update: () => {}, ...(STAGE_BUILDERS[key] ?? builders[key] ?? buildRooftop)(group, match, tools) };
    fuse(group, { keep: env.moving ?? [], cell: 2400 });
  }

  function floorPlane(texture, w = ARENA_WIDTH, h = ARENA_HEIGHT, cx = ARENA_WIDTH / 2, cz = ARENA_HEIGHT / 2, y = 0, color = '#FFFFFF') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture, color, roughness: 0.9 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, y, cz);
    return m;
  }
  /** 밤 도시 건물 하나(벽 무늬·옥상 턱·가끔 옥상 장식). 밑면이 y, seed에 따라 불 켜진 창이 달라진다 */
  function cityBuilding(w, h, d, seed) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(tiledBox('tower', w, h, d, { faces: 'sides', shift: seed }), surface('tower'));
    body.position.y = h / 2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 24, 26, d + 24), M.mat('#3A404C', { rough: 0.9 }));
    roof.position.y = h + 6;
    b.add(body, roof);
    if (seed % 3 === 0) {
      const top = new THREE.Mesh(tiledBox('tower', w * 0.6, 240, d * 0.6, { faces: 'sides', shift: seed + 5 }), surface('tower')), lid = roof.clone();
      top.position.y = h + 130; lid.scale.set(0.62, 1, 0.62); lid.position.y = h + 256;
      b.add(top, lid);
    } else if (seed % 3 === 1) {
      const mast = prefab('antenna');
      mast.position.set(w * 0.2, h + 18, 0); mast.scale.setScalar(2);
      b.add(mast);
    }
    return b;
  }
  /** 경기장 둘레를 감싸는 큰 건물들(base 높이부터 위로) */
  function skyline(group, { base = -1600, minH = 900, maxH = 2400, ring = 900, count = 34, seed = 7, size = 1 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = ring + ((i * 977) % 700);
      const w = (460 + ((i * 131) % 300)) * size, d = (460 + ((i * 71) % 260)) * size;
      const b = cityBuilding(w, minH + ((i * 389) % (maxH - minH)), d, seed + i);
      b.position.set(ARENA_WIDTH / 2 + Math.cos(a) * (ARENA_WIDTH / 2 + r), base, ARENA_HEIGHT / 2 + Math.sin(a) * (ARENA_HEIGHT / 2 + r));
      group.add(b);
    }
  }
  /** 뭉게구름 한 장을 그린 재질(늘 카메라를 보는 그림). light·shade: 위쪽 밝은 색과 아래쪽 그늘 색 */
  function cloudMaterials(light, shade, opacity) {
    return [3, 11, 27].map((seed) => new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity, map: canvasTexture(512, 256, (g) => {
      const rnd = (i) => { const v = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return v - Math.floor(v); };
      const puffs = Array.from({ length: 46 }, (_, i) => {
        const x = 256 + (rnd(i) - 0.5) * 380, k = 1 - Math.abs(x - 256) / 240;
        return [x, 178 - rnd(i + 91) * 100 * k, 26 + rnd(i + 173) * 44 * k];
      });
      for (const [color, dy, scale, a] of [[shade, 14, 1.05, 0.55], [light, -4, 0.92, 0.5]]) for (const [x, y, q] of puffs) {
        const R = q * scale, h = g.createRadialGradient(x, y + dy, R * 0.15, x, y + dy, R);
        h.addColorStop(0, color); h.addColorStop(1, `${color}00`);
        g.globalAlpha = a; g.fillStyle = h; g.fillRect(x - R, y + dy - R, R * 2, R * 2);
      }
    }) }));
  }
  /** 모델 하나를 무대에 놓는다 */
  function put(group, name, x, y, z, turn = 0, k = 1) {
    const m = prefab(name);
    m.position.set(x, y, z); m.rotation.y = turn; m.scale.setScalar(k);
    group.add(m);
    return m;
  }
  /** 헬기장 표시(바닥 위 칠): 가운데 (x, z), 반지름 r */
  function helipad(group, x, z, r) {
    const paint = canvasTexture(512, 512, (g) => {
      g.strokeStyle = '#F2C23A'; g.lineWidth = 20; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke();
      g.strokeStyle = '#F4F4EE'; g.lineWidth = 7; g.beginPath(); g.arc(256, 256, 206, 0, 7); g.stroke();
      g.fillStyle = '#F4F4EE'; g.fillRect(158, 136, 44, 240); g.fillRect(310, 136, 44, 240); g.fillRect(200, 234, 112, 44);
      // 닳은 자국
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 700; i++) { g.globalAlpha = 0.15 + ((i * 13) % 50) / 100; g.beginPath(); g.arc((i * 197.3) % 512, (i * 91.7) % 512, 1 + ((i * 7) % 30) / 8, 0, 7); g.fill(); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshStandardMaterial({ map: paint, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.5, z);
    m.userData.floor = true;
    group.add(m);
  }
  /** 옥상 난간: 콘크리트 턱 위 철 난간(가로대 둘, 기둥). 가운데 (x, z), 크기 w×d */
  function parapet(group, x, z, w, d) {
    const conc = new THREE.Mesh(tiledBox('concrete', w, 60, d), surface('concrete')), steel = M.mat('#7E8896', { metal: 0.8, rough: 0.35 });
    conc.position.set(x, 30, z);
    group.add(conc);
    const along = w > d, L = Math.max(w, d);
    for (const y of [78, 96]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, L, 8), steel);
      if (along) r.rotation.z = Math.PI / 2; else r.rotation.x = Math.PI / 2;
      r.position.set(x, y, z);
      group.add(r);
    }
    const n = Math.round(L / 160);
    for (let i = 0; i <= n; i++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 40, 8), steel), k = -L / 2 + (i * L) / n;
      p.position.set(x + (along ? k : 0), 78, z + (along ? 0 : k));
      group.add(p);
    }
  }
  /** 계단실(계단 컷씬의 문). 문은 경첩을 축으로 열린다 */
  function stairHouse(group) {
    put(group, 'stair-house', ROOF_STAIRS.x, 0, ROOF_STAIRS.y - 60);
    const hinge = new THREE.Group(), door = prefab('stair-door');
    door.position.set(35, 0, 0);
    hinge.add(door);
    hinge.position.set(ROOF_STAIRS.x - 35, 0, ROOF_STAIRS.y + 6);
    group.add(hinge);
    return { moving: [hinge], open(cut) { hinge.rotation.y = cut?.kind === 'stairs' && !cut.switched ? -cut.door * 1.5 : 0; } };
  }

  /** 옥상(1스테이지·2인 대결): 타일 바닥(기존 경기장 그림), 난간, 계단실, 둘레의 밤 도시 */
  function buildRooftop(group) {
    setFog(3200, 9000);
    const cx = ARENA_WIDTH / 2, cz = ARENA_HEIGHT / 2, W = ARENA_WIDTH + 400, D = ARENA_HEIGHT + 400;
    group.add(tiledFloor('roof', W, D, [cx, 0, cz]));
    helipad(group, cx, cz, 190);
    const slab = new THREE.Mesh(tiledBox('tower', W, 1680, D, { faces: 'sides' }), surface('tower'));
    slab.position.set(cx, -841, cz);
    group.add(slab);
    for (const [x, z, w, d] of [[cx, -190, W, 20], [cx, ARENA_HEIGHT + 190, W, 20], [-190, cz, 20, D], [ARENA_WIDTH + 190, cz, 20, D]]) parapet(group, x, z, w, d);
    const stair = stairHouse(group);
    // 물탱크·실외기·환풍기·안테나(움직이는 범위 밖)
    put(group, 'water-tank', 1450, 0, -90); put(group, 'water-tank', 120, 0, -90, 1);
    put(group, 'ac-unit', 420, 0, -100); put(group, 'ac-unit', 1160, 0, ARENA_HEIGHT + 100, Math.PI); put(group, 'vent', 640, 0, -110); put(group, 'vent', 300, 0, ARENA_HEIGHT + 110);
    put(group, 'antenna', ARENA_WIDTH + 110, 0, 60); put(group, 'solar', 700, 0, ARENA_HEIGHT + 110);
    skyline(group);
    return { moving: stair.moving, update(match) { stair.open(match.cutscene); } };
  }

  /**
   * 넓은 맵(2인 대결·자유 대전): 가운데에 원래 옥상 경기장 바닥을 두고, 둘레를 타일 바닥으로 크게 넓힌 거대한 옥상.
   * 가장자리 난간·경고등, 물탱크·환풍기·안테나·태양광 판·헬기장 같은 장식(움직임을 막지 않는 바깥쪽), 더 먼 둘레의 밤 도시.
   */
  function buildField(group, match) {
    const B = match.bounds;
    const W = B.maxX - B.minX, D = B.maxY - B.minY, cx = (B.minX + B.maxX) / 2, cz = (B.minY + B.maxY) / 2;
    setFog(Math.max(4500, Math.max(W, D) * 0.35), Math.max(14000, Math.max(W, D) * 1.7));
    group.add(tiledFloor('roof', W + 400, D + 400, [cx, 0, cz]));
    helipad(group, ARENA_WIDTH / 2, ARENA_HEIGHT / 2, 190);
    // 길 안내 줄(가운데에서 사방으로 노란 점선)
    const lineMat = M.mat('#E8C24A', { rough: 0.8 });
    const dashX = new THREE.BoxGeometry(70, 1, 10), dashZ = new THREE.BoxGeometry(10, 1, 70);
    const dash = (geo, x, z) => { const d = new THREE.Mesh(geo, lineMat); d.position.set(x, 0.6, z); group.add(d); };
    for (let x = B.minX + 100; x < B.maxX - 100; x += 140) if (x < -40 || x > ARENA_WIDTH + 40) dash(dashX, x, 500);
    for (let z = B.minY + 100; z < B.maxY - 100; z += 140) if (z < -40 || z > ARENA_HEIGHT + 40) dash(dashZ, 800, z);
    // 건물 몸통(옥상 아래)과 난간
    const slab = new THREE.Mesh(tiledBox('tower', W + 400, 1680, D + 400, { faces: 'sides' }), surface('tower'));
    slab.position.set(cx, -841, cz);
    group.add(slab);
    const m = 140;
    for (const [x, z, w, d] of [[cx, B.minY - m, W + 2 * m, 20], [cx, B.maxY + m, W + 2 * m, 20], [B.minX - m, cz, 20, D + 2 * m], [B.maxX + m, cz, 20, D + 2 * m]]) {
      parapet(group, x, z, w, d);
      const lamp = M.mat('#FF3B30', { emissive: '#FF2A1A' }), n = Math.floor(Math.max(w, d) / 480);
      for (let i = 0; i <= n; i++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(6, 10, 8), lamp);
        if (w > d) l.position.set(x - w / 2 + (i * w) / n, 104, z); else l.position.set(x, 104, z - d / 2 + (i * d) / n);
        group.add(l);
      }
    }
    // 바깥 둘레 장식: 물탱크·실외기·태양광 판·안테나·환풍기(움직이는 범위 밖, 난간 근처)
    const around = [];
    for (let x = B.minX + 200; x < B.maxX; x += 700) around.push([x, B.minY - 70, 0], [x + 350, B.maxY + 70, Math.PI]);
    for (let z = B.minY + 200; z < B.maxY; z += 700) around.push([B.minX - 70, z, Math.PI / 2], [B.maxX + 70, z + 350, -Math.PI / 2]);
    around.forEach(([x, z, turn], i) => put(group, ['water-tank', 'ac-unit', 'solar', 'antenna', 'vent'][i % 5], x, 0, z, turn, 0.9));
    skyline(group, { ring: Math.max(W, D) * (W > 8000 ? 0.62 : 0.45), count: W > 8000 ? 96 : 48, minH: 1100, maxH: W > 8000 ? 4600 : 3200, size: W > 8000 ? 1.8 : 1 });
    return {};
  }

  /**
   * 고공 요새(스토리 1스테이지 옥상·2인 대결에서 고름): 넓은 옥상 바닥·난간·둘레 장식 위에 계단실(계단 컷씬 문)과 점프 패드.
   * 매우 높은 고지대·다리·오르막길은 고지대(placeHighs)로 그린다.
   */
  function buildFortress(group, match) {
    buildField(group, match);
    const stair = stairHouse(group); // 스토리 옥상 → 복도 계단 컷씬의 문
    // 고지대 위 탐조등 빛(밤하늘을 가르는 빛기둥)
    for (const g of (match.highs ?? []).filter((h) => h.kind === 'fortress')) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(6, 70, 1400, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: '#BFE6FF', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(g.x, g.height + 700, g.y);
      beam.rotation.z = 0.25;
      group.add(beam);
    }
    return { moving: stair.moving, update(m) { stair.open(m.cutscene); } };
  }

  /** a에서 b까지 이어지는 굵기 r의 줄(검은 케이블 등) */
  function rope(group, a, b, r, material) {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6, 1, true), material);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(m);
    return m;
  }

  /**
   * 구름 위 하얀 섬(2인 대결·연속 플레이): 맑은 낮 하늘 아래 구름 바다 위에 떠 있는 하얀 타일 섬.
   * 섬 바닥·아래로 좁아지는 섬 몸통, 가장자리 하늘색 빛 띠, 섬 아래·멀리 떠 있는 뭉게구름, 높은 탑 꼭대기끼리·땅으로 이어진 검은 케이블.
   * 하얀 블록 탑·아치·공중 다리·계단은 고지대(placeHighs)로 그린다.
   */
  function buildCloud(group, match) {
    const B = match.bounds;
    const W = B.maxX - B.minX, D = B.maxY - B.minY, cx = (B.minX + B.maxX) / 2, cz = (B.minY + B.maxY) / 2;
    const R = Math.max(W, D);
    setFog(R * 0.4, R * 1.9);
    group.add(tiledFloor('white', W + 400, D + 400, [cx, -0.5, cz]));
    // 섬 몸통: 아래로 갈수록 좁아지는 하얀 층 세 겹
    const rockMat = M.mat('#DDE3EC', { rough: 0.9 });
    [[1, 500], [0.82, 700], [0.55, 900]].reduce((top, [k, h]) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry((W + 400) * k, h, (D + 400) * k), rockMat);
      slab.position.set(cx, top - h / 2, cz);
      group.add(slab);
      return top - h;
    }, -1);
    // 가장자리 하늘색 빛 띠(이동 범위 끝)
    const glow = M.mat('#7FE7FF', { emissive: '#2AB8E0' });
    for (const [x, z, w, d] of [[cx, B.minY - 60, W + 120, 10], [cx, B.maxY + 60, W + 120, 10], [B.minX - 60, cz, 10, D + 120], [B.maxX + 60, cz, 10, D + 120]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), glow);
      l.position.set(x, 3, z);
      group.add(l);
    }
    // 뭉게구름: 섬 아래 구름 바다와 멀리 솟은 구름 기둥
    const looks = cloudMaterials('#FFFFFF', '#C3D3E8', 0.95);
    const clouds = [];
    const cloud = (x, y, z, size, tall = 1) => {
      const c = new THREE.Sprite(looks[clouds.length % looks.length]);
      c.scale.set(size * 3.4, size * 1.7 * tall, 1);
      c.position.set(x, y, z);
      group.add(c);
      clouds.push(c);
    };
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + (i % 3) * 0.3;
      const r = R * (0.25 + (((i * 389) % 100) / 100) * 0.95);
      cloud(cx + Math.cos(a) * r, -1300 - ((i * 211) % 900), cz + Math.sin(a) * r, 700 + ((i * 97) % 600));
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.2;
      const r = R * (1.05 + ((i * 131) % 60) / 100);
      cloud(cx + Math.cos(a) * r, -600 + ((i * 173) % 1400), cz + Math.sin(a) * r, 1400 + ((i * 59) % 900), 1.6);
    }
    // 검은 케이블: 높은 탑 꼭대기끼리(가까운 것 하나씩), 그리고 탑에서 땅으로 비스듬히
    const cable = M.mat('#15171C', { rough: 0.6 });
    const tall = (match.highs ?? []).filter((g) => !g.bridge && !g.ramp && !g.hill && g.height >= 620);
    let n = 0;
    for (const g of tall) {
      if (n > 70) break;
      let best = null, bd = Infinity;
      for (const q of tall) {
        if (q === g) continue;
        const d = Math.hypot(q.x - g.x, q.y - g.y);
        if (d < bd && d < 3600 && (q.x > g.x || (q.x === g.x && q.y > g.y))) { bd = d; best = q; }
      }
      const top = new THREE.Vector3(g.x + g.w / 2 - 10, g.height, g.y - g.h / 2 + 10);
      if (best) { rope(group, top, new THREE.Vector3(best.x - best.w / 2 + 10, best.height, best.y + best.h / 2 - 10), 4, cable); n++; }
      if (n % 2 === 0) {
        const a = Math.atan2(g.y - cz, g.x - cx);
        rope(group, new THREE.Vector3(g.x - g.w / 2 + 10, g.height, g.y + g.h / 2 - 10), new THREE.Vector3(g.x + Math.cos(a) * (g.w + 700), 0, g.y + Math.sin(a) * (g.h + 700)), 4, cable);
        n++;
      }
    }
    return {
      moving: clouds,
      update(m, time, reducedMotion, dt) {
        if (reducedMotion) return;
        for (const [i, c] of clouds.entries()) c.position.x += Math.sin(i) * 12 * dt;
      },
    };
  }

  /**
   * 복도(2스테이지): 본부의 거대한 홀. 가운데에 원래 복도 그림 바닥, 둘레는 철판 바닥, 사방 벽·높은 천장 조명,
   * 엘리베이터(엘리베이터 탑), 벽 포탑(기둥), 계단 문(계단실), 천장 구멍(R-10)
   */
  function buildCorridor(group, match) {
    const B = match?.bounds ?? { minX: 0, maxX: ARENA_WIDTH, minY: 0, maxY: ARENA_HEIGHT };
    const W = B.maxX - B.minX, D = B.maxY - B.minY, cx = (B.minX + B.maxX) / 2, cz = (B.minY + B.maxY) / 2;
    setFog(2600, 9000);
    group.add(tiledFloor('plate', W + 40, D + 40, [cx, 0, cz]));
    const H = match?.ceiling ?? 300;
    for (const [x, z, w, d] of [[cx, B.minY - 40, W + 120, 20], [cx, B.maxY + 40, W + 120, 20],
      [B.minX - 40, cz, 20, D + 120], [B.maxX + 40, cz, 20, D + 120]]) {
      const wall = new THREE.Mesh(tiledBox('wall', w, H, d, { faces: 'sides' }), surface('wall'));
      wall.position.set(x, H / 2, z);
      group.add(wall);
    }
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W + 200, D + 200), M.mat('#6A707C', { rough: 1, emissive: '#2A2E36' }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(cx, H, cz);
    group.add(ceiling);
    // 천장 조명(줄지어 빛나는 판)과 천장 철골 보
    const lamp = M.mat('#FFF4D6', { emissive: '#FFF0C8' });
    const beam = M.mat('#3A3F48', { metal: 0.6, rough: 0.5 });
    for (let x = B.minX + 300; x < B.maxX; x += 600) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(30, 40, D), beam);
      b.position.set(x - 300, H - 20, cz);
      group.add(b);
      for (let z = B.minY + 300; z < B.maxY; z += 600) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(220, 8, 40), lamp);
        l.position.set(x, H - 4, z);
        group.add(l);
      }
    }
    const point = new THREE.PointLight('#FFF0D0', 1.2, 2400, 1.2);
    point.position.set(ARENA_WIDTH / 2, Math.min(H - 30, 600), ARENA_HEIGHT / 2);
    group.add(point);
    // ISB 간판(위쪽 벽)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(220, 90), new THREE.MeshBasicMaterial({
      map: canvasTexture(220, 90, (g, w, h) => {
        g.fillStyle = '#D56A26'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#FFFFFF'; g.font = 'bold 60px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('ISB', w / 2, h / 2 + 2);
      }),
    }));
    sign.position.set(ELEVATOR.x + 240, 210, -9);
    group.add(sign);
    // 엘리베이터: 문 두 짝이 옆으로 열린다
    const frame = new THREE.Mesh(new THREE.BoxGeometry(ELEVATOR.w + 40, 220, 10), M.mat('#9AA3B1', { metal: 0.7, rough: 0.3 }));
    frame.position.set(ELEVATOR.x, 110, 2);
    group.add(frame);
    const inside = new THREE.Mesh(new THREE.BoxGeometry(ELEVATOR.w, 190, 4), M.mat('#FFF4D6', { emissive: '#7A6A40' }));
    inside.position.set(ELEVATOR.x, 95, 4);
    group.add(inside);
    const doors = [-1, 1].map((s) => {
      const d = new THREE.Mesh(new THREE.BoxGeometry(ELEVATOR.w / 2, 190, 6), M.mat('#C9D0DA', { metal: 0.8, rough: 0.25 }));
      d.position.set(ELEVATOR.x + (s * ELEVATOR.w) / 4, 95, 8);
      group.add(d);
      return { mesh: d, s };
    });
    // 벽 포탑
    const turrets = TURRETS.map((t) => {
      const m = M.makeTurret();
      m.position.set(t.x - t.dir * 30, 150, t.y);
      group.add(m);
      return m;
    });
    // 계단 문(왼쪽 벽)
    const stairDoor = new THREE.Mesh(new THREE.BoxGeometry(6, 150, CORRIDOR_STAIRS.h), M.mat('#8A5A2B'));
    stairDoor.position.set(CORRIDOR_STAIRS.x - 20, 75, CORRIDOR_STAIRS.y);
    group.add(stairDoor);
    // 천장 구멍(R-10이 부수고 내려온 자리)
    const hole = new THREE.Mesh(new THREE.CircleGeometry(110, 10), M.mat('#050608', { basic: true, side: THREE.DoubleSide }));
    hole.rotation.x = Math.PI / 2;
    hole.position.set(CEILING_X, H - 2, RAIL_Y.isb);
    hole.visible = false;
    group.add(hole);
    return {
      moving: [ceiling, hole, stairDoor, ...turrets, ...doors.map((d) => d.mesh)],
      update(match, time, reducedMotion) {
        const story = match.story;
        const open = story?.elevator?.open ?? 0;
        for (const d of doors) d.mesh.position.x = ELEVATOR.x + d.s * (ELEVATOR.w / 4 + open * (ELEVATOR.w / 2 - 6));
        turrets.forEach((m, i) => {
          const t = story?.turrets?.[i];
          m.visible = !!t;
          if (t) m.userData.head[0].rotation.y = -(t.aim - (TURRETS[i].dir > 0 ? 0 : Math.PI));
          if (t) m.rotation.y = TURRETS[i].dir > 0 ? 0 : Math.PI;
        });
        // 천장이 흔들리다 부서지면 구멍
        if (story?.ceiling) ceiling.position.y = H + (reducedMotion ? 0 : Math.sin(time * 60) * 2);
        hole.visible = !story?.ceiling && !!story && (story.wave >= 7 || match.players.some((p) => p.characterId === 'r10'));
        const cut = match.cutscene;
        stairDoor.rotation.y = cut?.kind === 'stairs' && cut.switched ? cut.door * 1.3 : 0;
      },
    };
  }

  /** 하늘(3스테이지): 비 내리는 밤, 아래 멀리 도시가 뒤로 흘러가고 구름이 스쳐 간다(앞은 ISB 쪽 = -Z) */
  function buildSky(group, match) {
    const B = match?.bounds ?? { minX: 0, maxX: ARENA_WIDTH, minY: 0, maxY: ARENA_HEIGHT };
    setFog(1500, 6000);
    const city = canvasTexture(512, 512, (g, w, h) => {
      g.fillStyle = '#0B0F1A'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) {
        g.fillStyle = '#161B27'; g.fillRect(0, y, w, 10);
        for (let x = 0; x < w; x += 24) { g.fillStyle = 'rgba(255,214,110,0.6)'; g.fillRect(x, y + 4, 10, 2); }
        for (let x = 0; x < w; x += 40 + ((x * 7) % 30)) {
          g.fillStyle = `rgb(${30 + (x % 20)},${34 + (x % 20)},${50 + (x % 20)})`;
          g.fillRect(x + 4, y + 16, 30, 40);
          for (let k = 0; k < 6; k++) { if ((x + k * 13 + y) % 3) continue; g.fillStyle = '#FFD678'; g.fillRect(x + 8 + (k % 3) * 8, y + 20 + Math.floor(k / 3) * 14, 4, 5); }
        }
      }
    }, { repeat: [12, 12] });
    const ground = floorPlane(city, 30000, 30000, ARENA_WIDTH / 2, ARENA_HEIGHT / 2, -2600);
    ground.material.emissive = new THREE.Color('#FFFFFF');
    ground.material.emissiveMap = city;
    ground.material.emissiveIntensity = 0.7;
    group.add(ground);
    const clouds = [];
    const looks = cloudMaterials('#5F6E9C', '#232C4C', 0.75);
    const spanX = B.maxX - B.minX + 3200, spanZ = B.maxY - B.minY + 5000;
    for (let i = 0; i < 40; i++) {
      const c = new THREE.Sprite(looks[i % looks.length]), size = 1000 + ((i * 197) % 900);
      c.scale.set(size, size * 0.45, 1);
      c.position.set(B.minX - 1600 + ((i * 613) % spanX), i % 3 === 0 ? 420 + (i % 5) * 60 : -500 - (i % 4) * 200, B.minY - 2500 + ((i * 389) % spanZ));
      group.add(c);
      clouds.push(c);
    }
    const rain = makeRain(group, 900);
    return {
      moving: [ground, ...clouds],
      update(match, time, reducedMotion, dt) {
        const t = reducedMotion ? 0 : time;
        city.offset.y = (t * 0.02) % 1;
        for (const c of clouds) {
          if (!reducedMotion) c.position.z += dt * 700;
          if (c.position.z > B.maxY + 2500) c.position.z -= spanZ;
        }
        rain.update(time, reducedMotion, dt);
      },
    };
  }

  /** 비: 카메라 둘레 상자 안에서 떨어지는 선들 */
  function makeRain(group, count = 700, { color = '#AAC3FF', speed = 1400, len = 40, area = 2400, top = 900, snow = false } = {}) {
    const pos = new Float32Array(count * 6);
    const seeds = Array.from({ length: count }, (_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 1000) / 1000, ((i * 1299709) % 1000) / 1000]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const lines = snow
      ? new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 3.5, transparent: true, opacity: 0.85 }))
      : new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45 }));
    lines.frustumCulled = false;
    group.add(lines);
    return {
      update(time, reducedMotion) {
        const t = reducedMotion ? 0 : time;
        const cx = camState.center?.x ?? ARENA_WIDTH / 2, cz = camState.center?.z ?? ARENA_HEIGHT / 2;
        for (let i = 0; i < count; i++) {
          const [a, b, c] = seeds[i];
          const y = top - (((c * top * 2) + t * speed * (0.8 + a * 0.4)) % (top * 1.6));
          const x = cx + (a - 0.5) * area + (snow ? Math.sin(t * 1.3 + i) * 30 : -y * 0.15);
          const z = cz + (b - 0.5) * area;
          const o = i * 6;
          pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
          pos[o + 3] = x + (snow ? 0 : 6); pos[o + 4] = y + (snow ? 0 : len); pos[o + 5] = z;
        }
        geo.attributes.position.needsUpdate = true;
      },
    };
  }

  /** 도로(4스테이지): 비 내리는 밤, 넓은 도로가 뒤(-X)로 흐르고(모두 +X로 달림) 양쪽 갓길 너머 건물·가로등 */
  function buildRoad(group, match) {
    const B = match?.bounds ?? { minX: 0, maxX: ARENA_WIDTH, minY: 0, maxY: ARENA_HEIGHT };
    const L = B.maxX - B.minX + 6000, D = B.maxY - B.minY + 200, cx = (B.minX + B.maxX) / 2, cz = (B.minY + B.maxY) / 2;
    setFog(1400, 5200);
    const roadTex = canvasTexture(512, 512, (g, w, h) => {
      g.fillStyle = '#343A48'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${0.02 + (i % 5) * 0.01})`; g.fillRect((i * 97) % w, (i * 61) % h, 3, 3); }
      // 차선(경기장 Y 180·320·440·560·680·820 = 이 그림의 세로 위치)
      for (const [i, y] of [180, 320, 440, 560, 680, 820].entries()) {
        g.fillStyle = i === 2 || i === 3 ? 'rgba(255,214,110,0.8)' : 'rgba(235,240,250,0.75)';
        for (let x = 0; x < w; x += 160) g.fillRect(x, (y / 1000) * h - 3, 90, 6);
      }
    }, { repeat: [L / 512, D / 1000] });
    // 넓은 도로: 차선 무늬가 1000마다 되풀이되는 여러 차선
    const road = floorPlane(roadTex, L, D, cx, cz);
    road.material.roughness = 0.35;
    road.material.metalness = 0.2;
    group.add(road);
    const side = M.mat('#2A2E38', { rough: 1 });
    for (const z of [B.minY - 360, B.maxY + 360]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(L, 20, 500), side);
      s.position.set(cx, -10, z);
      group.add(s);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 30, 8), M.mat('#8A93A3', { metal: 0.6 }));
      rail.position.set(cx, 30, z < cz ? B.minY - 110 : B.maxY + 110);
      group.add(rail);
    }
    const loopFrom = B.minX - 2400, loopSpan = B.maxX - B.minX + 4800;
    // 흐르는 가로등·건물
    const movers = [];
    for (let i = 0; i < Math.ceil(loopSpan / 400); i++) {
      for (const z of [B.minY - 140, B.maxY + 140]) {
        const pole = prefab('street-lamp'); // 등은 모델의 -Y(게임 +Z) 쪽으로 뻗는다
        pole.rotation.y = z < cz ? 0 : Math.PI;
        pole.position.set(loopFrom + i * 400, 0, z);
        group.add(pole);
        movers.push({ obj: pole, speed: 1 });
      }
    }
    for (let i = 0; i < Math.ceil(loopSpan / 330); i++) {
      for (const z of [B.minY - 800, B.maxY + 800]) {
        const w = 300 + ((i * 131) % 200), h = 720 + ((i * 389) % 1400);
        const b = fuse(cityBuilding(w, h, 400, 100 + i + (z > 0 ? 50 : 0)));
        b.position.set(loopFrom + i * 330, -20, z < cz ? z - 500 : z + 500);
        group.add(b);
        movers.push({ obj: b, speed: 0.97 });
      }
    }
    const rain = makeRain(group, 900);
    return {
      moving: movers.map((m) => m.obj),
      update(match, time, reducedMotion, dt) {
        const speed = reducedMotion ? 0 : 900;
        roadTex.offset.x = ((time * speed) / 512) % 1;
        for (const m of movers) {
          m.obj.position.x -= speed * m.speed * dt;
          if (m.obj.position.x < loopFrom) m.obj.position.x += loopSpan;
        }
        rain.update(time, reducedMotion, dt);
      },
    };
  }

  /** 대교(5스테이지): 눈 내리는 밤, 강을 가로지르는 넓은 다리(앞뒤 = Z). 가운데가 들어 올려지며 벌어지면 그 아래로 배가 지나간다 */
  function buildBridge(group, match) {
    const B = match?.bounds ?? { minX: 56, maxX: ARENA_WIDTH - 56, minY: 0, maxY: ARENA_HEIGHT };
    setFog(1500, 5200);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), M.mat('#0E1A2B', { metal: 0.6, rough: 0.3 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(ARENA_WIDTH / 2, -260, ARENA_HEIGHT / 2);
    group.add(water);
    // 거대한 대교: 상판은 경기장 이동 범위보다 조금 넓다
    const left = Math.min(56, B.minX - 60), right = Math.max(ARENA_WIDTH - 56, B.maxX + 60), gap = 250, mid = SHIP.y;
    const z0 = B.minY - 1600, z1 = B.maxY + 1600, zLen = z1 - z0, zMid = (z0 + z1) / 2;
    const steelMat = M.mat('#59616D', { metal: 0.6, rough: 0.5 }), snowy = { tint: '#EAF1FB', bump: 0.7 };
    const slabOf = (len) => {
      const g = new THREE.Group(), d = new THREE.Mesh(new THREE.BoxGeometry(right - left, 30, len), steelMat);
      d.position.y = -15.5;
      g.add(d, tiledFloor('roof', right - left, len, [0, 0, 0], snowy));
      return g;
    };
    const deck = (z0, z1) => {
      const d = slabOf(z1 - z0);
      d.position.set((left + right) / 2, 0, (z0 + z1) / 2);
      group.add(d);
    };
    deck(z0, mid - gap / 2);
    deck(mid + gap / 2, z1);
    // 들어 올리는 상판 두 쪽(경첩은 틈의 양 끝)
    const leaves = [-1, 1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set((left + right) / 2, 0, mid + s * (gap / 2));
      const leaf = slabOf(gap / 2);
      leaf.position.set(0, 0, -s * (gap / 4));
      pivot.add(leaf);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(right - left, 32, 14), M.mat('#FFC93C', { emissive: '#4A3A00' }));
      stripe.position.set(0, -15, -s * (gap / 2 - 7));
      pivot.add(stripe);
      group.add(pivot);
      return { pivot, s };
    });
    // 난간(눈 덮임)과 탑·줄
    for (const x of [left, right]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(16, 60, zLen), M.mat('#5E6672', { metal: 0.4 }));
      r.position.set(x, 30, zMid);
      group.add(r);
      const snowTop = new THREE.Mesh(new THREE.BoxGeometry(18, 8, zLen), M.mat('#F4F7FB'));
      snowTop.position.set(x, 62, zMid);
      group.add(snowTop);
      for (const z of [B.minY - 600, B.maxY + 600]) {
        const tower = new THREE.Mesh(tiledBox('pylon', 160, 1800, 160), surface('pylon'));
        tower.position.set(x, 900, z);
        group.add(tower);
      }
    }
    const cable = new THREE.LineBasicMaterial({ color: '#46505F' });
    for (const x of [left, right]) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const z = B.minY - 600 + (i / 40) * (B.maxY - B.minY + 1200);
        const k = (i / 40) * 2 - 1;
        pts.push(new THREE.Vector3(x, 120 + 1680 * k * k, z));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cable));
    }
    for (let z = B.minY - 600; z < B.maxY + 600; z += 300) for (const x of [left + 20, right - 20]) put(group, 'street-lamp', x, 0, z, x < right - 20 ? Math.PI / 2 : -Math.PI / 2, 0.85);
    const snow = makeRain(group, 1200, { color: '#FFFFFF', speed: 140, snow: true, top: 800 });
    return {
      moving: leaves.map((l) => l.pivot),
      update(match, time, reducedMotion, dt) {
        const open = match.story?.bridge?.open ?? 0;
        for (const l of leaves) l.pivot.rotation.x = l.s * open * 1.35;
        snow.update(time, reducedMotion, dt);
      },
    };
  }

  /** 대교 가는 길(운전): 눈 내리는 길(앞 = -Z)이 차 쪽으로 다가오고, 구멍·눈더미·가로등, 끝에 대교 입구 */
  function buildDrive(group) {
    setFog(1200, 4200);
    const roadTex = canvasTexture(1024, 512, (g, w, h) => {
      g.fillStyle = '#5A6472'; g.fillRect(0, 0, w, h);
      // 길가로 갈수록 두꺼운 눈과 군데군데 남은 눈, 바퀴 자국
      for (let i = 0; i < 900; i++) {
        const rnd = (k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
        const a = rnd(1), edge = Math.pow(rnd(2), 0.45), x = (i % 2 ? edge * 0.5 : 1 - edge * 0.5), q = 1 - Math.abs(x - 0.5) * 2;
        const X = (i % 2 ? 0.5 - x : 1.5 - x) * w, R = 14 + rnd(3) * 44;
        for (const dy of [-h, 0, h]) {
          const c = g.createRadialGradient(X, a * h + dy, 0, X, a * h + dy, R);
          c.addColorStop(0, `rgba(236,242,250,${0.4 - q * 0.22})`); c.addColorStop(1, 'rgba(236,242,250,0)');
          g.fillStyle = c; g.fillRect(X - R, a * h + dy - R, R * 2, R * 2);
        }
      }
      g.fillStyle = 'rgba(50,58,70,0.35)';
      for (const x of [0.2, 0.3, 0.7, 0.8]) g.fillRect(w * x - 14, 0, 28, h);
      g.fillStyle = 'rgba(255,206,74,0.95)'; g.fillRect(w / 2 - 9, 0, 18, h / 2);
    }, { repeat: [1, 30] });
    const { left, right } = DRIVE_ROAD;
    const road = floorPlane(roadTex, right - left, 30 * 256, (left + right) / 2, DRIVE_Y - 3000);
    group.add(road);
    const snowField = floorPlane(null, 12000, 12000, ARENA_WIDTH / 2, DRIVE_Y - 3000, -2, '#DCE4EE');
    group.add(snowField);
    const lamps = [];
    for (let i = 0; i < 10; i++) {
      for (const x of [left - 40, right + 40]) {
        const p = new THREE.Group();
        put(p, 'street-lamp', 0, 0, 0, x < left ? Math.PI / 2 : -Math.PI / 2, 0.8);
        put(p, 'snow-pile', x < left ? -90 : 90, 0, 60, i);
        fuse(p);
        p.position.set(x, 0, 0);
        p.userData.base = i * 400;
        group.add(p);
        lamps.push(p);
      }
    }
    const obstacles = new Map();
    const holeMat = M.mat('#1A1F28', { rough: 1 });
    const driftMat = M.mat('#F4F7FB', { rough: 1 });
    // 대교 입구: 탑 두 개와 늘어진 줄
    const gate = new THREE.Group();
    for (const x of [left - 40, right + 40]) {
      const t = new THREE.Mesh(tiledBox('pylon', 70, 520, 70), surface('pylon'));
      t.position.set(x, 260, 0);
      gate.add(t);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(right - left + 150, 40, 40), M.mat('#7A3A2A'));
    beam.position.set((left + right) / 2, 500, 0);
    gate.add(beam);
    group.add(gate);
    const snow = makeRain(group, 1000, { color: '#FFFFFF', speed: 160, snow: true, top: 700 });
    return {
      moving: [...lamps, gate],
      update(match, time, reducedMotion, dt) {
        const c = match.cutscene;
        if (!c || c.kind !== 'drive') return;
        const scroll = c.dist;
        roadTex.offset.y = (scroll / 256) % 1;
        for (const p of lamps) p.position.z = DRIVE_Y + 600 - ((p.userData.base + scroll) % 4000);
        for (const o of c.obstacles) {
          const z = DRIVE_Y - (o.d - scroll);
          let m = obstacles.get(o);
          if (z < -3500 || z > DRIVE_Y + 900) { if (m) m.visible = false; continue; }
          if (!m) {
            if (o.kind === 'hole') {
              m = new THREE.Mesh(new THREE.CircleGeometry(o.r, 16), holeMat);
              m.rotation.x = -Math.PI / 2;
              m.position.y = 2;
            } else {
              m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), driftMat);
              m.scale.set(o.rx, 34, o.ry);
            }
            group.add(m);
            obstacles.set(o, m);
          }
          m.visible = true;
          m.position.x = o.x;
          m.position.z = z;
        }
        gate.position.z = DRIVE_Y - (c.length - scroll);
        snow.update(time, reducedMotion, dt);
      },
    };
  }

  // ── 배우(플레이어): 3D 캐릭터 또는 탈것 모델 ──
  const actors = new Map();
  let frameTime = 0, frameDt = 0; // 이번 프레임의 시각과 지난 시간(멈춤이면 0)
  function actorOf(p) {
    let a = actors.get(p.id);
    if (!a) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(38, 50, 32), new THREE.MeshBasicMaterial({ color: '#D9443A', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      scene.add(ring);
      a = { figure: null, ring, model: null, modelKind: null, car: null, chute: null, held: null, kick: 0 };
      actors.set(p.id, a);
    }
    return a;
  }
  function setModel(a, kind) {
    if (a.modelKind === kind) return a.model;
    if (a.model) scene.remove(a.model);
    a.model = kind === 'lightning' ? M.makeLightning() : kind === 'gunship' ? M.makeIsbGunship()
      : kind === 'assault' ? M.makeAssaultGunship()
      : kind === 'deathstar' ? M.makeDeathstar() : null;
    if (kind === 'deathstar') a.model.scale.setScalar(DS_SCALE);
    a.modelKind = kind;
    if (a.model) scene.add(a.model);
    return a.model;
  }
  function setCar(a, on, team) {
    if (!on) { if (a.car) a.car.visible = false; return null; }
    if (!a.car || a.car.userData.team !== team) {
      if (a.car) scene.remove(a.car);
      a.car = M.makeCar(team);
      a.car.userData.team = team;
      scene.add(a.car);
    }
    a.car.visible = true;
    return a.car;
  }
  function setChute(a, on) {
    if (!on) { if (a.chute) a.chute.visible = false; return null; }
    if (!a.chute) { a.chute = M.makeChute(); scene.add(a.chute); }
    a.chute.visible = true;
    return a.chute;
  }

  /** 캐릭터 하나 놓기. pose는 figures.js의 Figure.update에 넘기는 자세 + characterId */
  function placeFigure(a, pose) {
    if (!hasCharacter(pose.characterId) && pose.characterId !== 'r10' && !isCitizen(pose.characterId)) { hideFigure(a); return; }
    if (a.figure?.id !== pose.characterId) {
      a.figure?.dispose(scene);
      a.figure = makeFigure(pose.characterId, scene);
    }
    a.figure.update(pose, frameTime, frameDt);
  }
  const hideFigure = (a) => { if (a.figure) a.figure.visible = false; if (a.held) a.held.visible = false; };
  /** 돌아가는 부품 묶음을 모두 같은 각도로 */
  const spin = (parts, axis, angle) => { for (const o of parts ?? []) o.rotation[axis] = angle; };

  /** 지금 장면에서 그릴 플레이어들(경기 중·킬캠): 탈것·낙하산·밧줄 높이까지 */
  function placePlayers(match, time, reducedMotion, hidden = new Set()) {
    const stage = match.story?.stage;
    const seen = new Set();
    for (const p of match.players) {
      if (hidden.has(p.id)) continue;
      const e = p.entering;
      if (e && e.t < 0) continue;
      const a = actorOf(p);
      seen.add(p.id);
      const character = CHARACTERS.find((c) => c.id === p.characterId);
      const aircraft = p.plane ? 'lightning' : p.flier ? 'assault' : character?.aircraft ? p.characterId : null;
      let h = 0;
      if (e) {
        const k = clamp01(e.t / e.duration);
        if (e.kind === 'rope') h = HELI_ALT * 0.8 * (1 - k);
        if (e.kind === 'fall') h = ((match.ceiling ?? 300) - 40) * (1 - k * k);
        if (e.kind === 'chute') h = 700 * (1 - (1 - (1 - k) ** 2) * 1);
      }
      const onCar = stage === 'road' && !aircraft;
      if (onCar) h += CAR_ROOF;
      if (p.drone) h += 30 + (reducedMotion ? 0 : Math.sin(time * 5 + p.x * 0.01) * 6);
      if (p.jetpack && p.alive) h += 14 + (reducedMotion ? 0 : Math.sin(time * 4 + p.x * 0.01) * 4);
      if (!aircraft) h += p.z ?? 0; // 점프·고지대 높이
      if (p.rising > 0) h -= p.rising * 220;
      // 2인 대결 승리 포즈: 이긴 사람이 신나게 깡충깡충 뛰며 총을 하늘로 치켜든다
      const winner = match.victory?.id === p.id && p.alive;
      a.victoryRaise = winner ? Math.min(1, match.victory.t / 0.5) : 0;
      if (winner && !reducedMotion) h += Math.abs(Math.sin((Math.PI * Math.max(0, match.victory.t - 0.4)) / 0.55)) * 70;
      // 감전·마비: 몸이 푸르게 깜빡이고 전기 불꽃이 튄다
      const stunned = p.alive && ((p.shock ?? 0) > 0 || (p.freeze ?? 0) > 0);
      if (stunned && !reducedMotion && Math.random() < 0.35) {
        addEffect('spark', { x: p.x + (Math.random() - 0.5) * 50, y: p.y + (Math.random() - 0.5) * 50, h: h + 30 + Math.random() * 120, color: '#7FF4FF', size: 36 });
      }
      // 탈것 모델
      const model = setModel(a, aircraft);
      if (model && aircraft === 'assault') {
        // 강습 건쉽: 떠 있는 높이(z)에서 바라보는 쪽으로, 위아래 시선만큼 기수를 들고 숙이며 옆으로 움직이면 기운다. 팬이 돈다
        hideFigure(a);
        model.visible = true;
        const road = stage === 'road' ? CAR_ROOF : 0;
        const dx = p.x - (p.previousX ?? p.x), dy = p.y - (p.previousY ?? p.y);
        const side = -Math.sin(p.aim) * dx + Math.cos(p.aim) * dy;
        a.bank = (a.bank ?? 0) + ((reducedMotion ? 0 : Math.max(-0.35, Math.min(0.35, side * 0.03))) - (a.bank ?? 0)) * 0.15;
        const bob = reducedMotion || !p.alive ? 0 : Math.sin(time * 2.2 + p.x * 0.01) * 5;
        model.position.set(p.x, (p.z ?? 0) + road + GUNSHIP_LIFT + bob, p.y);
        model.rotation.set(0, 0, 0);
        model.rotateY(-p.aim);
        model.rotateX(p.alive ? a.bank : 0.5);
        model.rotateZ(p.alive ? (p.pitch ?? 0) * 0.35 : -0.4);
        spin(model.userData.fans, 'x', p.alive ? time * 40 : 0);
        // 날개 끝 개틀링건 총열이 돈다(미사일을 쏘는 동안 더 빨리)
        // 게틀링(아이템)을 쏘는 동안은 아주 빠르게
        spin(model.userData.gatlings, 'x', p.alive && !reducedMotion ? time * (p.gatlingSpin > 0 ? 70 : p.autoBurst > 0 ? 40 : 8) : 0);
        model.userData.lights.forEach((l, i) => { l.visible = reducedMotion || Math.floor(time * 2 + i) % 2 === 0; });
        a.ring.visible = false;
        setCar(a, false);
        if (!p.alive && !reducedMotion && Math.random() < 0.4) addEffect('smoke', { x: p.x, y: p.y, h: (p.z ?? 0) + 150, dense: true });
        continue;
      }
      if (model) {
        hideFigure(a);
        if (aircraft === 'gunship' && !p.alive) { model.visible = false; continue; }
        model.visible = true;
        const lift = aircraft === 'deathstar' ? 260 : PLANE_Y;
        const behind = aircraft === 'deathstar' ? -260 : 0; // 거대해서 화면 위쪽 뒤에 떠 있게
        // 공중전 고도(z)만큼 오르내린다
        model.position.set(p.x, lift + (p.z ?? 0) + (p.alive ? 0 : -60) + (reducedMotion ? 0 : Math.sin(time * 2 + p.x) * 4), p.y + behind);
        // 데스스타는 옆모습(긴 선체가 가로)으로, 비행기·건쉽은 바라보는 쪽으로
        model.rotation.set(0, aircraft === 'deathstar' ? 0 : -p.aim, p.alive ? 0 : 0.6);
        // 원반 포격정의 반응로 고리와 고리 엔진 날개살, 라이트닝의 프로펠러가 돈다
        spin(model.userData.reactor, 'y', reducedMotion ? 0 : time * 2);
        spin(model.userData.fans, 'x', reducedMotion ? 0 : time * 30);
        spin(model.userData.props, 'x', time * 40);
        for (const b of model.userData.boost ?? []) b.visible = p.boost > 0;
        a.ring.visible = false;
        setCar(a, false);
        continue;
      }
      // 도로의 차·대교의 세워 둔 차
      const car = setCar(a, onCar || (stage === 'bridge' && p.carX !== undefined && !e), p.team);
      if (car) {
        if (onCar) {
          car.position.set(p.x, 0, p.y);
          car.rotation.set(0, 0, 0);
          spin(car.userData.wheels, 'z', reducedMotion ? 0 : -time * 20);
        } else {
          car.position.set(p.carX, 0, RAIL_Y[p.team] + (p.team === 'earth' ? 90 : -90));
          car.rotation.set(0, p.team === 'earth' ? -Math.PI / 2 : Math.PI / 2, 0);
        }
      }
      const chute = setChute(a, e?.kind === 'chute');
      if (chute) chute.position.set(p.x, h, p.y);
      a.kick = Math.max(0, a.kick - frameDt * 7);
      placeHeld(a, p);
      placeFigure(a, {
        characterId: p.characterId, scale: p.scale, x: p.x, y: p.y, h, aim: p.aim, pitch: p.pitch ?? 0,
        alpha: e?.kind === 'walk' ? Math.min(1, 0.3 + clamp01(e.t / e.duration) * 2) : 1,
        lying: !p.alive, sliding: !!p.evade, victory: a.victoryRaise, held: a.held, kick: a.kick,
        airborne: !!p.jetpack || Math.abs(p.vz ?? 0) > 1 || ['fall', 'chute', 'rope'].includes(e?.kind),
        // 좀비는 땅에서 일어나 할퀴고, 도시의 AI 플레이어는 앉거나 손을 흔든다
        swipe: p.swipe > 0 ? Math.sin((p.swipe / 0.32) * Math.PI) : 0, sit: !!p.sit, wave: p.wave > 0, carry: !!p.carry,
        hurt: p.hurt > 0, shocked: stunned && (reducedMotion || Math.floor(time * 14) % 2 === 0),
      });
      if (a.held && !a.figure?.visible) a.held.visible = false;
      a.ring.visible = p.boss && p.alive;
      if (a.ring.visible) {
        a.ring.position.set(p.x, h + 2, p.y);
        const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 5) * 0.08;
        a.ring.scale.setScalar(pulse * (p.radius / 30));
      }
    }
    return seen;
  }

  /**
   * 다른 사람이 손에 든 총(3인칭): 장착한 무기 모양 그대로, 장전하면 장전 동작을 한다. 놓는 자리와 두 팔은 figures.js가 맞춘다.
   * 사람 플레이어의 총에는 작업실에서 붙인 개조 파츠도 보인다. 쓰러지면 숨긴다.
   */
  function placeHeld(a, p) {
    // 도시에서 손에 든 물건: 다른 사람 눈에는 가슴 앞에 들고 있다
    const thing = p.unarmed && !p.ride ? heldItem(p) : null;
    if (a.thingId !== thing) { if (a.thing) scene.remove(a.thing); a.thing = thing ? new THREE.Mesh(itemGeometry(thing), SOLID) : null; if (a.thing) scene.add(a.thing); a.thingId = thing; }
    if (a.thing) a.thing.visible = true;
    if (a.thing) a.thing.position.set(p.x + Math.cos(p.aim) * 42 - Math.sin(p.aim) * 16, (p.z ?? 0) + 84, p.y + Math.sin(p.aim) * 42 + Math.cos(p.aim) * 16);
    const show = p.alive !== false && !p.zombie && !p.unarmed && !p.drone && p.characterId !== 'r10' && hasHeldGun(p.weapon);
    const key = show ? `${p.weapon}|${p.ai ? '' : modStore().signature(p.weapon)}` : null;
    if (a.heldKey !== key) {
      if (a.held) { scene.remove(a.held); a.held = null; }
      if (key) { a.held = makeHeldGun(p.weapon, p.ai ? {} : modStore().equipped(p.weapon)); scene.add(a.held); }
      a.heldKey = key;
    }
    if (!a.held) return;
    a.held.visible = true;
    if (a.parry && (a.parry.t -= frameDt) <= 0) a.parry = null;
    poseHeldGun(a.held, p, a.parry ? a.parry.side * Math.sin((a.parry.t / 0.18) * Math.PI) : 0);
  }

  // ── 조준선(빨간 레이저): 내 총구에서 바라보는 방향(위아래 포함)으로, 구조물·엄폐물·사람에 닿는 곳까지. 끝에 빨간 점 ──
  // 다른 사람(상대·AI·같은 편)의 조준선은 보이지 않는다: 화면 칸마다 그 화면 주인의 조준선만 켠다
  const laserGeo = new THREE.BoxGeometry(1, 1, 1);
  const laserMat = new THREE.MeshBasicMaterial({ color: '#FF2A2A', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const aimLines = new Map();
  // 강습 건쉽 조준선: 멀리서도(3인칭) 보이게 더 진하게
  const gunshipLaserMat = new THREE.MeshBasicMaterial({ color: '#FF2A2A', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  function aimEnd(match, p, sx, sy, sh, pitch, max = 4000) {
    const flat = Math.cos(pitch);
    const ex = sx + Math.cos(p.aim) * max * flat, ey = sy + Math.sin(p.aim) * max * flat, eh = sh + Math.sin(pitch) * max;
    let t = 1;
    const wall = structureHit(match, sx, sy, sh, ex, ey, eh, { floor: match.story?.stage !== 'sky' });
    if (wall) t = wall.t;
    let hit = !!wall;
    for (const c of match.covers ?? []) {
      if (!(c.hp > 0)) continue;
      const k = segmentRectTime(sx - c.x, sy - c.y, ex - c.x, ey - c.y, c.w / 2, c.h / 2);
      if (k === null || k >= t) continue;
      const base = c.base ?? groundAt(match, c.x, c.y, 0), hAt = sh + (eh - sh) * k;
      if (hAt < base || hAt > base + COVER_H + 40) continue;
      t = k; hit = true;
    }
    const vx = ex - sx, vy = ey - sy, vv = vx * vx + vy * vy;
    for (const q of match.players) {
      if (q === p || !q.alive || q.plane || q.entering) continue;
      // 선분과 원(몸 반지름)이 처음 만나는 곳(그 높이에 몸이 있을 때)
      const fx = sx - q.x, fy = sy - q.y;
      const b = 2 * (fx * vx + fy * vy), c = fx * fx + fy * fy - q.radius * q.radius;
      const disc = b * b - 4 * vv * c;
      if (disc < 0) continue;
      const k = (-b - Math.sqrt(disc)) / (2 * vv);
      const hAt = sh + (eh - sh) * k, foot = (q.z ?? 0) + (match.story?.stage === 'road' ? CAR_ROOF : 0);
      if (k > 0 && k < t && hAt > foot - 10 && hAt < foot + 200) { t = k; hit = true; }
    }
    return { x: sx + vx * t, y: sy + vy * t, h: sh + (eh - sh) * t, hit };
  }
  function placeAimLines(match) {
    const live = new Set();
    const stage = match.story?.stage;
    if (stage !== 'sky' && !match.cutscene && !match.killcam && !match.victory && match.phase !== 'countdown') {
      for (const p of match.players) {
        // AI(요원·동료)의 조준선은 아예 만들지 않는다
        if (p.ai || p.unarmed || !p.alive || p.entering || p.plane || p.scripted || p.dash) continue;
        if (p.flier) { placeGunshipLines(match, p, live); continue; }
        const w = WEAPONS[p.weapon];
        if (!w || w.thrown || w.dash) continue;
        let l = aimLines.get(p.id);
        if (!l) {
          const line = new THREE.Mesh(laserGeo, laserMat);
          const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: getFlashTexture(), color: '#FF3030', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
          scene.add(line, dot);
          l = { line, dot, owner: p.id };
          aimLines.set(p.id, l);
        }
        live.add(p.id);
        const pitch = p.pitch ?? 0, flat = Math.cos(pitch);
        const road = stage === 'road' ? CAR_ROOF : 0;
        const sh = GUN_Y + road + (p.z ?? 0) + Math.sin(pitch) * MUZZLE_OFFSET;
        const sx = p.x + Math.cos(p.aim) * MUZZLE_OFFSET * flat, sy = p.y + Math.sin(p.aim) * MUZZLE_OFFSET * flat;
        const end = aimEnd(match, p, sx, sy, sh - road, pitch);
        end.h += road;
        const len = Math.max(1, Math.hypot(end.x - sx, end.y - sy, end.h - sh));
        l.line.position.set((sx + end.x) / 2, (sh + end.h) / 2, (sy + end.y) / 2);
        l.line.rotation.set(0, -p.aim, pitch, 'YZX');
        l.line.scale.set(len, 1.1, 1.1);
        l.hit = end.hit;
        l.dot.position.set(end.x - Math.cos(p.aim) * 3 * flat, end.h - Math.sin(pitch) * 3, end.y - Math.sin(p.aim) * 3 * flat);
        l.dot.scale.setScalar(13);
      }
    }
    for (const [id, l] of aimLines) {
      l.live = live.has(id);
      l.line.visible = false; l.dot.visible = false;
      if (l.line2) l.line2.visible = false;
    }
  }
  // ── 그래플러 줄과 갈고리, 얼어붙은 사람을 감싼 얼음 ──
  const ropeMat = M.mat('#D9D2BE', { rough: 0.9 }), hookMat = M.mat('#C6CBD3', { metal: 0.9, rough: 0.25 });
  const iceMat = new THREE.MeshPhysicalMaterial({ color: '#BFEAFF', roughness: 0.12, transparent: true, opacity: 0.42, emissive: '#3FA8E0', emissiveIntensity: 0.35, depthWrite: false });
  iceMat.userData.shared = true;
  function placeAbilities(match, time) {
    const road = match.story?.stage === 'road' ? CAR_ROOF : 0;
    for (const p of match.players) {
      if (p.grapple && p.alive) {
        const g = p.grapple, rx = -Math.sin(p.aim), ry = Math.cos(p.aim);
        const a = toV(p.x + Math.cos(p.aim) * 40 + rx * 16, (p.z ?? 0) + road + GUN_Y + 14, p.y + Math.sin(p.aim) * 40 + ry * 16), b = toV(g.x, g.h + road, g.y);
        const rope = prop(`rope:${p.id}`, () => new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1, 6), ropeMat));
        rope.position.copy(a).lerp(b, 0.5);
        rope.scale.y = Math.max(1, a.distanceTo(b));
        rope.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
        const hook = prop(`hook:${p.id}`, () => {
          const h = new THREE.Group();
          for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.TorusGeometry(9, 2, 6, 10, Math.PI), hookMat); m.rotation.y = (k / 3) * Math.PI * 2; h.add(m); }
          return h;
        });
        hook.position.copy(b);
      }
      if (p.alive && (p.freeze ?? 0) > 0 && !p.plane) {
        const ice = prop(`ice:${p.id}`, () => {
          const g = new THREE.Group();
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2, m = new THREE.Mesh(new THREE.ConeGeometry(20, 110 + (i * 37) % 60, 5), iceMat);
            m.position.set(Math.cos(a) * 26, 45 + (i * 13) % 20, Math.sin(a) * 26);
            m.rotation.set(Math.sin(a) * 0.25, a, -Math.cos(a) * 0.25);
            g.add(m);
          }
          return g;
        });
        ice.position.set(p.x, (p.z ?? 0) + road, p.y);
        ice.scale.setScalar(Math.min(1, p.freeze * 4));
        ice.userData.owner = p.id;
      }
      // 느려진 사람: 발밑에 서리
      if (p.alive && (p.slowed ?? 0) > 0 && !(p.freeze > 0)) {
        const f = prop(`frost:${p.id}`, () => { const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: '#BFEFFF', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; });
        f.position.set(p.x, (p.z ?? 0) + road + 3, p.y);
        f.scale.setScalar(46);
      }
    }
  }
  // ── 터렛·박힌 창·연막 ──
  const smokeMat = new THREE.SpriteMaterial({ map: getSmokeTexture(), color: '#C9CED4', transparent: true, depthWrite: false });
  function placeGadgets(match, time) {
    for (const t of match.turrets ?? []) {
      const m = prop(`turret:${t.id}`, () => makeTurretModel(TEAM_COLOR[t.team]));
      const up = t.build > 0 ? 1 - t.build / WEAPONS.turret.turret.build : 1;
      m.position.set(t.x, t.z, t.y);
      m.scale.setScalar(1);
      m.userData.head.position.y = 40 + 46 * up;
      m.userData.head.rotation.set(0, -t.aim, t.pitch * 0.9, 'YXZ');
      m.userData.barrels.position.x = -9 * Math.max(0, t.cooldown / WEAPONS.turret.turret.interval) * (t.build > 0 ? 0 : 1);
      m.userData.legs.forEach((l) => { l.rotation.z = -1.35 + 0.85 * up; });
      m.userData.lamp.material.color.set(t.hp / t.maxHp < 0.35 && Math.sin(time * 14) > 0 ? '#FF3B30' : TEAM_COLOR[t.team]);
      m.userData.bar.scale.x = 64 * Math.max(0.001, t.hp / t.maxHp);
    }
    for (const sp of match.spears ?? []) {
      const m = prop(`spear:${sp.id}`, () => makeSpear());
      m.position.set(sp.x, sp.h, sp.y);
      m.rotation.set(0, -sp.aim, sp.wall ? 0 : -1.05, 'YXZ');
    }
    for (const c of match.smokes ?? []) {
      const g = prop(`smoke:${c.id}`, () => {
        const q = new THREE.Group();
        for (let i = 0; i < 26; i++) {
          const a = i * 2.4, d = Math.sqrt((i + 0.5) / 26), s = new THREE.Sprite(smokeMat.clone());
          s.userData = { a, d, h: 60 + ((i * 53) % 220), k: 0.8 + ((i * 29) % 50) / 100 };
          s.material.rotation = i;
          q.add(s);
        }
        return q;
      });
      const open = Math.min(1, c.t / c.spread), fade = Math.min(1, (c.life - c.t) / 1.5);
      g.position.set(c.x, c.h, c.y);
      for (const s of g.children) {
        const u = s.userData, a = u.a + time * 0.05;
        s.position.set(Math.cos(a) * u.d * c.radius * 0.72 * open, u.h * (0.4 + 0.6 * open), Math.sin(a) * u.d * c.radius * 0.72 * open);
        s.scale.setScalar(c.radius * u.k * (0.35 + 0.65 * open));
        s.material.opacity = 0.93 * fade;
      }
    }
    // 사라진 것은 버린다(번호가 매번 새로 붙어 쌓이지 않게)
    for (const [key, m] of props) if (/^(turret|spear|smoke):/.test(key) && !m.userData.used) { scene.remove(m); if (key.startsWith('smoke:')) for (const s of m.children) s.material.dispose(); props.delete(key); }
  }
  /** 세운 터렛: 세 다리, 돌아가는 머리, 쌍총열, 팀 색 등과 체력 줄 */
  function makeTurretModel(color) {
    const g = new THREE.Group(), steel = M.mat('#4C5662', { metal: 0.5, rough: 0.42 }), dark = M.mat('#1E2126', { metal: 0.4, rough: 0.5 }), amber = M.mat('#FFB020', { metal: 0.1, rough: 0.5 });
    const box = (w, h, d, m, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = true; return q; };
    const cyl = (r1, r2, h, m, x, y, z) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 14), m); q.position.set(x, y, z); q.castShadow = true; return q; };
    g.add(cyl(13, 17, 30, dark, 0, 38, 0), cyl(20, 20, 8, steel, 0, 28, 0));
    const legs = [];
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group(), leg = new THREE.Group();
      pivot.rotation.y = (i / 3) * Math.PI * 2 + 0.5; pivot.position.y = 32;
      leg.add(box(54, 9, 10, steel, 30, 0, 0), box(16, 6, 18, dark, 58, -2, 0)); leg.rotation.z = -0.5;
      pivot.add(leg); g.add(pivot); legs.push(leg);
    }
    const head = new THREE.Group(), barrels = new THREE.Group();
    head.add(box(58, 34, 40, steel, -4, 0, 0), box(20, 22, 30, dark, 30, 0, 0), box(40, 8, 44, amber, -6, 8, 0), box(22, 26, 14, dark, -10, -4, 28), box(24, 14, 26, dark, -8, 24, 0));
    for (const z of [-9, 9]) { const b = cyl(4, 4, 52, dark, 62, 0, z); b.rotation.z = Math.PI / 2; const m = cyl(6, 6, 10, steel, 86, 0, z); m.rotation.z = Math.PI / 2; barrels.add(b, m); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 10), new THREE.MeshBasicMaterial({ color }));
    lamp.position.set(8, 26, 0);
    const bar = new THREE.Sprite(new THREE.SpriteMaterial({ color })); bar.position.y = 150; bar.scale.set(64, 6, 1);
    head.add(barrels, lamp);
    g.add(head, bar);
    Object.assign(g.userData, { head, barrels, legs, lamp, bar });
    return g;
  }
  // ── 폭동 진압 방패: 세운 사람 몸 앞에 투명한 큰 방패(내 화면에서는 내 방패를 숨기고 HUD로 보여 준다) ──
  const shieldGeo = new THREE.BoxGeometry(8, 170, 120);
  const shieldMat = new THREE.MeshPhysicalMaterial({ color: '#B8D2EA', roughness: 0.15, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  const shieldRimGeo = new THREE.BoxGeometry(10, 172, 6);
  const shieldRimMat = M.mat('#15171C', { metal: 0.3, rough: 0.6 });
  const shieldMeshes = new Map();
  function placeShields(match) {
    const stage = match.story?.stage;
    const live = new Set();
    if (!match.cutscene && !match.killcam) {
      for (const p of match.players) {
        if (!p.alive || !p.shield || p.plane) continue;
        live.add(p.id);
        let m = shieldMeshes.get(p.id);
        if (!m) {
          m = new THREE.Group();
          m.add(new THREE.Mesh(shieldGeo, shieldMat));
          for (const z of [-60, 60]) { const r = new THREE.Mesh(shieldRimGeo, shieldRimMat); r.position.z = z; m.add(r); }
          scene.add(m);
          shieldMeshes.set(p.id, m);
        }
        const h = (p.z ?? 0) + (stage === 'road' ? CAR_ROOF : 0);
        m.position.set(p.x + Math.cos(p.aim) * 48, h + 88, p.y + Math.sin(p.aim) * 48);
        m.rotation.set(0, -p.aim, 0);
        m.userData.owner = p.id;
      }
    }
    for (const [id, m] of shieldMeshes) m.visible = live.has(id);
  }

  /**
   * 강습 건쉽의 조준선: 양옆 캐논 끝에서 조준점(조준 방향으로 처음 닿는 적·구조물·바닥, 없으면 4000 앞)까지 빨간 선 두 줄.
   * 탄도 그 조준점에서 모인다. l.end는 화면의 조준점(크로스헤어) 자리.
   */
  function placeGunshipLines(match, p, live) {
    let l = aimLines.get(p.id);
    if (!l || !l.line2) {
      if (l) scene.remove(l.line, l.dot);
      const line = new THREE.Mesh(laserGeo, gunshipLaserMat), line2 = new THREE.Mesh(laserGeo, gunshipLaserMat);
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: getFlashTexture(), color: '#FF3030', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      scene.add(line, line2, dot);
      l = { line, line2, dot, owner: p.id };
      aimLines.set(p.id, l);
    }
    live.add(p.id);
    const road = match.story?.stage === 'road' ? CAR_ROOF : 0;
    const pitch = p.pitch ?? 0, flat = Math.cos(pitch);
    const fx = Math.cos(p.aim), fz = Math.sin(p.aim), rx = -fz, rz = fx;
    const reach = 4000;
    // 조준점: 건쉽 가운데(캐논 높이)에서 조준 방향으로
    const sh = GUN_Y + (p.z ?? 0);
    const end = aimEnd(match, p, p.x + fx * 60 * flat, p.y + fz * 60 * flat, sh, pitch, reach);
    end.h += road;
    l.end = end;
    l.hit = end.hit;
    for (const [m, side] of [[l.line, -1], [l.line2, 1]]) {
      const ox = p.x + fx * 130 * flat + rx * 150 * side, oz = p.y + fz * 130 * flat + rz * 150 * side;
      const oh = sh + road + Math.sin(pitch) * 130;
      const len = Math.max(1, Math.hypot(end.x - ox, end.y - oz, end.h - oh));
      m.position.set((ox + end.x) / 2, (oh + end.h) / 2, (oz + end.y) / 2);
      m.rotation.set(0, -Math.atan2(end.y - oz, end.x - ox), Math.asin(Math.max(-1, Math.min(1, (end.h - oh) / len))), 'YZX');
      m.scale.set(len, 4, 4);
    }
    l.dot.position.set(end.x, end.h, end.y);
    l.dot.scale.setScalar(26);
  }

  /** 화면 칸 하나를 그리기 직전: 그 화면 주인(viewerId)의 조준선만 보이게 한다(장면 카메라면 모두 숨김) */
  function showAimLinesFor(viewerId) {
    for (const l of aimLines.values()) {
      const on = l.live && viewerId !== null && l.owner === viewerId;
      l.line.visible = on;
      if (l.line2) l.line2.visible = on;
      l.dot.visible = on && (l.hit || !!l.line2);
    }
  }

  /** 이번 프레임에 쓰지 않은 배우는 숨긴다(쓰러져 치운 요원 등) */
  function hideUnused(seen) {
    for (const [id, a] of actors) {
      if (seen.has(id)) continue;
      hideFigure(a);
      a.ring.visible = false;
      if (a.thing) a.thing.visible = false;
      if (a.model) a.model.visible = false;
      if (a.car) a.car.visible = false;
      if (a.chute) a.chute.visible = false;
    }
  }

  // ── 컷씬 배우: 플레이어 대신 장면이 정한 자리에 그린다(id는 'cut:…') ──
  function cutActor(key) {
    return actorOf({ id: `cut:${key}` });
  }
  function cutFigure(key, pose, seen) {
    const a = cutActor(key);
    seen.add(`cut:${key}`);
    setModel(a, null);
    setCar(a, false);
    setChute(a, false);
    a.ring.visible = false;
    placeHeld(a, { weapon: pose.weapon, characterId: pose.characterId, ai: true });
    placeFigure(a, { ...pose, held: a.held });
    if (a.held) a.held.visible = (pose.alpha ?? 1) > 0.5 && !!a.figure?.visible;
    return a;
  }
  function cutModel(key, kind, seen) {
    const a = cutActor(key);
    seen.add(`cut:${key}`);
    hideFigure(a);
    a.ring.visible = false;
    setCar(a, false);
    setChute(a, false);
    const m = setModel(a, kind);
    if (m) m.visible = true;
    return m;
  }

  // 컷씬 소품(로켓·총알·헬리콥터 등) 모델: 키별로 하나
  const props = new Map();
  function prop(key, make) {
    let m = props.get(key);
    if (!m) { m = make(); scene.add(m); props.set(key, m); }
    m.visible = true;
    m.userData.used = true;
    return m;
  }
  function hideUnusedProps() {
    for (const m of props.values()) {
      if (!m.userData.used) m.visible = false;
      m.userData.used = false;
    }
  }

  /** 스토리의 연출 탈것: 헬리콥터·건쉽(요원 수송), 격추하러 온 전투기와 미사일 */
  function placeStoryCraft(story, time) {
    const c = story?.carrier;
    if (c) {
      const m = prop(`carrier:${c.kind}`, () => M.makeHelicopter(c.kind));
      const fall = c.state === 'down' ? c.fall ?? 0 : 0;
      m.position.set(c.x, HELI_ALT - fall * 260, RAIL_Y.isb - 40);
      m.rotation.set(0, Math.PI + c.angle, fall * 0.5);
      spin(m.userData.rotor, 'y', time * 32);
    }
    if (story?.jet) {
      const m = prop('strike-jet', () => M.makeJet());
      m.position.set(story.jet.x, HELI_ALT + 40, RAIL_Y.isb - 40);
      m.rotation.set(0, 0, 0);
    }
    if (story?.missile) {
      const m = prop('strike-missile', () => makeRocket('#D9443A'));
      m.position.set(story.missile.x, HELI_ALT + 30, RAIL_Y.isb - 40);
      m.rotation.set(0, 0, 0);
    }
  }

  /** 글자 하나를 빛나는 판(스프라이트)으로: 모함 점령전 마커 A·B·C */
  const letterTex = new Map();
  function letterTexture(text, color) {
    const key = `${text}|${color}`;
    if (!letterTex.has(key)) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = color; g.globalAlpha = 0.35;
      g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1; g.lineWidth = 8; g.strokeStyle = '#FFFFFF';
      g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#FFFFFF'; g.font = 'bold 80px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 64, 70);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      letterTex.set(key, t);
    }
    return letterTex.get(key);
  }
  /** 바닥에 까는 둥근 테(반지름 r): 탱크·마커의 범위 표시 */
  function groundRing(key, x, y, h, r, color, opacity) {
    const m = prop(key, () => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.94, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity * 0.22, side: THREE.DoubleSide, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2;
      const g = new THREE.Group();
      g.add(ring, disc);
      g.userData.mats = [ring.material, disc.material];
      return g;
    });
    m.position.set(x, h + 3, y);
    m.scale.set(r, 1, r);
    m.userData.mats[0].color.set(color); m.userData.mats[1].color.set(color);
    m.userData.mats[0].opacity = opacity; m.userData.mats[1].opacity = opacity * 0.22;
    return m;
  }
  /**
   * 랭크전 물체: 탱크 쟁탈전의 거대한 탱크(둘레 범위 테, 움직이면 밝게)·숨겨진 폭탄(빨간 불빛 깜빡)·가운데 대포(넣은 폭탄 수만큼 불),
   * 모함 점령전의 마커 A·B·C(기둥 위 빛나는 글자판 + 바닥 범위 테 + 둘레 게이지 칸, 점령당하면 파랑 → 빨강).
   */
  function placeRanked(match, time, reducedMotion) {
    const r = match.ranked;
    if (!r) return;
    const blink = reducedMotion ? 1 : 0.5 + 0.5 * Math.sin(time * 6);
    if (r.kind === 'tank') {
      const t = r.tank;
      if (t.hp > 0) {
        const m = prop('rk-tank', () => { const g = M.makeTank(); g.scale.setScalar(1.25); return g; });
        m.position.set(t.x, 0, t.y);
        m.rotation.set(0, 0, 0);
        // 포탑은 가장 가까운 공격팀 쪽으로 돈다
        const foe = match.players.filter((p) => p.alive && p.team === r.attack).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
        if (foe) m.userData.turret[0].rotation.y = -Math.atan2(foe.y - t.y, foe.x - t.x) + Math.PI / 2;
        groundRing('rk-tank-ring', t.x, t.y, 0, RANKED.tank.radius, TEAM_COLOR[r.defense], r.moving ? 0.9 : 0.45);
      }
      for (const b of r.bombs) {
        const m = prop(`rk-bomb:${b.id}`, () => prefab('bomb'));
        m.position.set(b.x, groundAt(match, b.x, b.y, 4000), b.y);
        m.userData.light[0].visible = blink > 0.4;
      }
      const c = r.cannon;
      const cannon = prop('rk-cannon', () => {
        const g = prefab('cannon');
        // 넣은 폭탄 수만큼 불이 켜지는 구슬은 색을 따로 바꾼다
        g.userData.lamps = g.userData.slots.slice(0, RANKED.tank.needed).map((slot) => {
          const material = new THREE.MeshBasicMaterial({ color: '#555' });
          slot.traverse((o) => { if (o.isMesh) o.material = material; });
          return material;
        });
        return g;
      });
      cannon.position.set(c.x, groundAt(match, c.x, c.y, 0), c.y);
      // 포신은 탱크 쪽을 겨눈다
      if (t.hp > 0) cannon.userData.holder[0].rotation.y = -Math.atan2(t.y - c.y, t.x - c.x);
      cannon.userData.lamps.forEach((l, i) => l.color.set(i < c.bombs ? '#FF7A1A' : '#555555'));
      groundRing('rk-cannon-ring', c.x, c.y, 0, RANKED.tank.deposit, '#FFB020', 0.5);
    }
    if (r.kind === 'capture') {
      for (const mk of r.markers) {
        const color = mk.captured ? '#E0312B' : '#2F7BFF';
        const m = prop(`rk-marker:${mk.id}`, () => {
          const g = prefab('marker');
          const sign = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
          sign.scale.set(150, 150, 1);
          sign.position.y = 310;
          const segs = [];
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2;
            const sg = new THREE.Mesh(new THREE.BoxGeometry(18, 6, 30), new THREE.MeshBasicMaterial({ color: '#333' }));
            sg.position.set(Math.cos(a) * 110, 6, Math.sin(a) * 110);
            sg.rotation.y = -a;
            g.add(sg);
            segs.push(sg);
          }
          g.add(sign);
          g.userData = { sign, segs };
          return g;
        });
        const h = groundAt(match, mk.x, mk.y, 4000);
        m.position.set(mk.x, h, mk.y);
        m.userData.sign.material.map = letterTexture(mk.id, color);
        m.userData.sign.material.needsUpdate = true;
        m.userData.sign.position.y = 310 + (reducedMotion ? 0 : Math.sin(time * 2 + mk.x) * 10);
        const lit = Math.round(mk.gauge * m.userData.segs.length);
        m.userData.segs.forEach((sg, i) => sg.material.color.set(i < lit ? (mk.captured ? '#E0312B' : mk.contested ? '#FFFFFF' : '#FF8A2A') : '#333333'));
        groundRing(`rk-marker-ring:${mk.id}`, mk.x, mk.y, h, RANKED.capture.radius, color, mk.captured ? 0.35 : 0.7);
      }
    }
  }

  /** 전투기·탱크·배(경기 중 가로지르는 것) */
  function placeJet(jet, time, reducedMotion) {
    if (!jet) return;
    if (jet.kind === 'tank') {
      const m = prop('tank', () => M.makeTank());
      m.position.set(jet.x, 0, jet.y);
      m.rotation.set(0, jet.dir > 0 ? 0 : Math.PI, 0);
      return;
    }
    if (jet.kind === 'ship') {
      const m = prop('ship', () => M.makeShip());
      m.position.set(jet.x, -200, jet.y);
      m.rotation.set(0, jet.dir > 0 ? 0 : Math.PI, reducedMotion ? 0 : Math.sin(time * 1.5) * 0.02);
      return;
    }
    const m = prop('jet', () => M.makeJet());
    m.position.set(jet.x, JET_ALT, jet.y);
    m.rotation.set(0, jet.dir > 0 ? 0 : Math.PI, 0);
  }

  // ── 탄 ──
  const shots = new Map();
  const bulletGeo = new THREE.BoxGeometry(30, 3, 3);
  const bulletColor = (b) => (b.weapon === 'laser' ? '#FF2A2A' : b.weapon === 'jsniper' ? '#FF3B30'
    : b.weapon === 'lightning' ? '#9FE0FF' : b.team === 'earth' ? '#6FB8FF' : '#FFA040');
  // 탄·효과 도형은 한 번만 만들어 함께 쓴다(탄마다 새로 만들면 GPU 메모리가 샌다)
  const GEO = {
    rocketBody: new THREE.CylinderGeometry(5, 5, 34, 10),
    rocketNose: new THREE.ConeGeometry(5, 14, 10),
    rocketFlame: new THREE.ConeGeometry(6, 26, 10),
    grenade: new THREE.SphereGeometry(9, 10, 8),
    unitSphere: new THREE.SphereGeometry(1, 12, 8),
    flameCone: new THREE.ConeGeometry(14, 30, 8),
    debris: new THREE.BoxGeometry(14, 14, 14),
    ring: new THREE.RingGeometry(0.8, 1, 32),
    // 에너지 볼트: 흰 속심 + 푸른 빛 껍질(X축 방향) + 뒤로 옅게 남는 꼬리
    boltCore: new THREE.CapsuleGeometry(1.1, 22, 4, 8).rotateZ(Math.PI / 2),
    boltGlow: new THREE.CapsuleGeometry(2.6, 28, 4, 10).rotateZ(Math.PI / 2),
    boltTrail: new THREE.CylinderGeometry(2.0, 0.2, 70, 8, 1, true).rotateZ(Math.PI / 2).translate(-48, 0, 0),
  };
  const BOLT = {
    core: M.mat('#F2FFFF', { basic: true }),
    glow: new THREE.MeshBasicMaterial({ color: '#3FE6FF', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    trail: new THREE.MeshBasicMaterial({ color: '#3FC8FF', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  for (const m of Object.values(BOLT)) m.userData.shared = true;
  // 빛의 무기(백야·섬광성신) 볼트: 흰 심에 노란 빛
  const LIGHT_BOLT = {
    core: M.mat('#FFFFFF', { basic: true }),
    glow: new THREE.MeshBasicMaterial({ color: '#FFD21F', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
    trail: new THREE.MeshBasicMaterial({ color: '#FFC400', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  for (const m of Object.values(LIGHT_BOLT)) m.userData.shared = true;
  function makeBolt(mats = BOLT) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(GEO.boltCore, mats.core), new THREE.Mesh(GEO.boltGlow, mats.glow), new THREE.Mesh(GEO.boltTrail, mats.trail));
    return g;
  }
  /** 화염방사기 불꽃 한 덩어리: 날아가며 커지고 노랑 → 주황 → 검붉게 식어 사라진다(재질은 덩어리마다, 지울 때 버린다) */
  const FLAME_COLORS = [new THREE.Color('#FFF2A0'), new THREE.Color('#FF9A2A'), new THREE.Color('#C8321A'), new THREE.Color('#3A2A26')];
  function makeFlame() {
    const m = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({
      color: '#FFD060', transparent: true, opacity: 0.8, depthWrite: false,
    }));
    m.userData.ownMaterial = true;
    return m;
  }
  /** 불꽃: 총구 바로 앞은 작고 옅게(1인칭 화면을 가리지 않게) 날아가며 커지고 식는다 */
  function updateFlame(m, b) {
    const k = clamp01(1 - b.life / (b.maxLife || 0.45));
    const out = clamp01((Math.hypot(b.x - (b.startX ?? b.x), b.y - (b.startY ?? b.y)) - 20) / 90);
    m.scale.setScalar(3 + 30 * k + (b.id % 5) * 1.2);
    const t = k * (FLAME_COLORS.length - 1), i = Math.min(FLAME_COLORS.length - 2, Math.floor(t));
    m.material.color.copy(FLAME_COLORS[i]).lerp(FLAME_COLORS[i + 1], t - i);
    m.material.opacity = 0.75 * (1 - k * k) * out;
  }
  function makeRocket(color = '#4E6B3A') {
    const g = new THREE.Group();
    const body = new THREE.Mesh(GEO.rocketBody, M.mat(color, { metal: 0.3 }));
    body.rotation.z = Math.PI / 2;
    g.add(body);
    const nose = new THREE.Mesh(GEO.rocketNose, M.mat('#2A2E35'));
    nose.rotation.z = -Math.PI / 2;
    nose.position.x = 24;
    g.add(nose);
    const flame = new THREE.Mesh(GEO.rocketFlame, M.mat('#FFB23F', { basic: true, transparent: true, opacity: 0.9 }));
    flame.rotation.z = Math.PI / 2;
    flame.position.x = -30;
    g.add(flame);
    return g;
  }
  /** 날아가는 투척용 단검: 은빛 칼날과 손잡이가 빙글빙글 돈다(userData.spinner) */
  function makeThrownKnife() {
    const g = new THREE.Group();
    const spinner = new THREE.Group();
    spinner.add(makeKnifeShot());
    g.add(spinner);
    g.userData.spinner = spinner;
    return g;
  }
  /**
   * 쌍 카타나 검기: 앞으로 볼록한 초승달(가로로 누운 반달 고리). 흰 속날 + 푸르스름한 빛무리.
   * 폭이 명중 판정(wave.radius)만큼 넓다. 앞(+X) 끝이 탄 위치에 오고 조금씩 커지며 흐려진다(userData.wave)
   */
  const WAVE = {
    core: new THREE.MeshBasicMaterial({ color: '#F4FBFF', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ color: '#7FD8FF', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  };
  const crescentCache = new Map(); // 검기마다 새로 만들지 않게(지울 때 버리지 않는 공용 모양)
  function crescentGeo(radius, tube, arc) {
    const key = `${radius}|${tube}|${arc}`;
    if (crescentCache.has(key)) return crescentCache.get(key);
    const geo = new THREE.TorusGeometry(radius, tube, 6, 28, arc);
    geo.rotateZ(-arc / 2); // 고리 가운데가 +X(앞)
    geo.rotateX(Math.PI / 2); // 가로로 눕힌다(XZ 평면)
    geo.translate(-radius, 0, 0); // 앞 끝이 원점(탄 위치)
    crescentCache.set(key, geo);
    return geo;
  }
  function makeCrescent(b) {
    const half = b.hitRadius ?? 60;
    const arc = 2.2; // 초승달이 벌어진 각도(라디안)
    const radius = half / Math.sin(arc / 2);
    const g = new THREE.Group();
    const wave = new THREE.Group();
    const core = new THREE.Mesh(crescentGeo(radius, 2.2, arc), WAVE.core);
    core.scale.y = 3; // 위아래로 납작하지 않게 조금 키운다
    const glow = new THREE.Mesh(crescentGeo(radius, 7, arc), WAVE.glow);
    glow.scale.y = 1.6;
    const tail = new THREE.Mesh(crescentGeo(radius * 0.9, 4, arc * 0.85), WAVE.glow);
    tail.position.x = -16;
    wave.add(core, glow, tail);
    g.add(wave);
    g.userData.wave = wave;
    return g;
  }
  /** 날아가는 화염폭탄: 초록 병과 불붙은 심지 */
  function makeFirebombShot() {
    const g = new THREE.Group();
    const bottle = new THREE.Mesh(GEO.grenade, M.mat('#4E8A3A', { metal: 0.2, rough: 0.2 }));
    bottle.scale.set(1.4, 0.8, 0.8);
    g.add(bottle);
    const flame = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({ color: '#FFB040', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.scale.setScalar(8);
    flame.position.x = 14;
    g.add(flame);
    return g;
  }
  /** 날아가는 섬광탄: 하얗게 빛나는 불덩이 + 붉은 빛무리 */
  function makeFlareShot() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(GEO.unitSphere, BOLT.core);
    core.scale.setScalar(6);
    const glow = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({ color: '#FF8A4A', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(18);
    g.add(core, glow);
    return g;
  }
  /** 전기충격기(던져 날아가는 탄): 노란 몸통에 푸른 전극 두 개 */
  function makeStunDart() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(GEO.rocketBody, M.mat('#F2C230', { metal: 0.3, rough: 0.4 }));
    body.rotation.z = Math.PI / 2;
    body.scale.set(1.3, 0.6, 1.3);
    g.add(body);
    for (const z of [-4, 4]) {
      const prong = new THREE.Mesh(GEO.unitSphere, BOLT.core);
      prong.scale.setScalar(3);
      prong.position.set(14, 0, z);
      g.add(prong);
    }
    const glow = new THREE.Mesh(GEO.unitSphere, BOLT.glow);
    glow.scale.setScalar(14);
    glow.position.x = 14;
    g.add(glow);
    return g;
  }
  function makeShot(b) {
    if (b.weapon === 'stunlauncher') return makeStunDart();
    if (b.weapon === 'firebomb') return makeFirebombShot();
    if (b.weapon === 'spearthrow') return makeSpear();
    if (b.weapon === 'throwknives' || b.weapon === 'rknife') return makeThrownKnife();
    if (b.weapon === 'twinkatana') return makeCrescent(b);
    if (b.weapon === 'smokebomb') { const m = makeHeldGun('smokebomb'); m.scale.setScalar(1.6); return m; }
    if (b.weapon === 'flaregun') return makeFlareShot();
    if (b.weapon === 'warpstone') {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(9, 0), new THREE.MeshBasicMaterial({ color: '#C9A8FF' }));
      m.scale.set(1, 1.5, 1);
      return m;
    }
    if (b.thrown) {
      return new THREE.Mesh(GEO.grenade, M.mat('#4E6B3A'));
    }
    if (b.weapon === 'grenadelauncher') {
      const m = new THREE.Mesh(GEO.grenade, M.mat('#3E4A2E', { metal: 0.4, rough: 0.5 }));
      m.scale.set(1.2, 0.8, 0.8);
      return m;
    }
    const rockets = { rpg: '#4E6B3A', missile: '#C9CED6', gsmissile3: '#D56A26', gsmissile: '#B8BEC8', gsrockets: '#8E96A2', dsmissile: '#3FAE4A', dualrpg: '#7A4A2A', jet: '#D9443A', tank: '#2A2E35', ship: '#2A2E35', turret: '#2A2E35' };
    if (rockets[b.weapon]) return makeRocket(rockets[b.weapon]);
    // 레이저는 빛 덩어리, 석궁은 화살, 나머지는 진짜 총알 모양(구리 탄두·놋쇠 몸통, 뒤로 옅은 빛줄기)
    if (b.weapon === 'laser') {
      const m = new THREE.Mesh(bulletGeo, M.mat(bulletColor(b), { basic: true }));
      m.scale.set(1.6, 2.4, 2.4);
      return m;
    }
    if (b.weapon === 'crossbow') return makeArrow();
    if (b.flame) return makeFlame();
    if (WEAPONS[b.weapon]?.energy) return makeBolt();
    if (WEAPONS[b.weapon]?.light) return makeBolt(LIGHT_BOLT);
    const trail = bulletColor(b);
    if (b.weapon === 'shotgun' || b.weapon === 'flak' || b.weapon === 'pumpshotgun') return makeBullet({ kind: 'pellet', trail, trailLen: 40 });
    if (b.weapon === 'sniper' || b.weapon === 'jsniper') return makeBullet({ trail, scale: 1.25, trailLen: 120 });
    if (b.weapon === 'lightning' || b.weapon === 'gunship') return makeBullet({ trail, scale: 1.5, trailLen: 90 });
    return makeBullet({ trail });
  }
  /** 탄의 높이: 보통은 총 높이, 던진 수류탄은 포물선, 전투기·포탑 폭탄은 쏜 높이에서 목표 바닥으로 */
  function shotHeight(b, stage) {
    const base = stage === 'sky' ? PLANE_Y : GUN_Y;
    const sx = b.startX ?? b.x, sy = b.startY ?? b.y;
    const k = b.range ? clamp01(Math.hypot(b.x - sx, b.y - sy) / b.range) : 0;
    if (b.thrown) return base + (b.z ?? 0) * (1 - k) + Math.sin(Math.PI * k) * 170;
    const from = { jet: JET_ALT, tank: 80, ship: -120, turret: 150 }[b.weapon];
    if (from !== undefined) return from + (16 - from) * k;
    return base + (b.z ?? 0); // 쏜 사람 발 높이만큼(고지대·점프 중)
  }
  const smokeFrom = new Map();
  /** 짙은 연기를 남기는 미사일(강습 건쉽 미사일 5연발·유도미사일): 날아가는 길과 터진 자리 둘레에 짙은 연기 */
  const HEAVY_SMOKE = new Set(['gsrockets', 'gsmissile']);
  function placeShots(match, reducedMotion) {
    const stage = match.story?.stage;
    const live = new Set();
    for (const b of match.projectiles) {
      if (b.hitscan) continue; // 탄속 무한(히트스캔)은 탄 대신 빛줄기(tracer 이벤트)로 그린다
      live.add(b.id);
      let m = shots.get(b.id);
      if (!m) { m = makeShot(b); scene.add(m); shots.set(b.id, m); }
      const h = shotHeight(b, stage);
      m.position.set(b.x, h, b.y);
      // 공중에 멈춘 미사일(강습 건쉽 유도미사일 조준 중)은 마지막 방향을 그대로 두고 조금 떤다
      const still = !b.vx && !b.vy;
      const yaw = still ? m.userData.yaw ?? 0 : Math.atan2(b.vy, b.vx);
      m.userData.yaw = yaw;
      const prev = m.userData.h ?? h;
      if (still) m.rotation.set(0, -yaw + (reducedMotion ? 0 : (Math.random() - 0.5) * 0.08), 0);
      else m.rotation.set(0, -yaw, Math.atan2(h - prev, Math.hypot(b.vx, b.vy) / 60) * 0.5);
      m.userData.h = h;
      if (b.flame) updateFlame(m, b);
      // 검기: 날아갈수록 조금 넓어지고, 위아래로 살짝 일렁인다
      if (m.userData.wave) {
        const age = clamp01(1 - b.life / (WEAPONS[b.weapon]?.life ?? 1));
        m.userData.wave.scale.set(1, 1 + (reducedMotion ? 0 : Math.sin(age * 30) * 0.08), 1 + age * 0.25);
      }
      if (m.userData.spinner) m.userData.spinner.rotation.z = reducedMotion ? 0 : performance.now() / 1000 * 40;
      // 로켓 연기(윌슨 요원의 쌍 RPG는 진하게, 강습 건쉽 미사일은 아주 짙고 오래 남게)
      if (!reducedMotion && (b.splash && !b.thrown)) {
        const last = smokeFrom.get(b.id);
        const heavy = HEAVY_SMOKE.has(b.weapon);
        const step = heavy ? 18 : b.weapon === 'dualrpg' ? 26 : b.pattern ? 30 : 50; // 원을 그리는 미사일은 촘촘히(나선 연기)
        if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= step) {
          smokeFrom.set(b.id, { x: b.x, y: b.y });
          addEffect('smoke', { x: b.x - Math.cos(yaw) * 20, y: b.y - Math.sin(yaw) * 20, h, dense: b.weapon === 'dualrpg', heavy });
        }
      }
    }
    for (const [id, m] of shots) {
      if (live.has(id)) continue;
      scene.remove(m);
      if (m.userData.ownMaterial) m.material.dispose();
      shots.delete(id);
      smokeFrom.delete(id);
    }
  }

  // ── 엄폐물 ──
  const covers = new Map();
  // ── 고지대 ──
  const highs = new Map();
  function placeHighs(match) {
    const live = new Set();
    for (const g of match.highs ?? []) {
      if (g.hidden) continue; // 보이지 않는 벽(모습은 무대가 그린다)
      // 같은 id라도 모양이 다르면(다른 맵) 새로 만든다
      const key = `${g.id}|${g.x}|${g.y}|${g.w}|${g.h}|${g.height}`;
      live.add(key);
      let m = highs.get(key);
      if (!m) { m = M.makeHigh(g); m.position.set(g.x, 0, g.y); scene.add(m); highs.set(key, m); }
      m.visible = true;
    }
    for (const [key, m] of highs) {
      if (live.has(key)) continue;
      scene.remove(m);
      highs.delete(key);
    }
  }
  // ── 점프 패드(빛나는 고리·위쪽 화살표가 둥실둥실): 바닥 또는 패드가 놓인 높이(h) ──
  const padModels = new Map();
  function placePads(match, time, reducedMotion) {
    const live = new Set();
    for (const [i, pad] of (match.pads ?? []).entries()) {
      const key = `${pad.id ?? i}|${pad.x}|${pad.y}`;
      live.add(key);
      let m = padModels.get(key);
      if (!m) { m = M.makeJumpPad(pad.r); m.position.set(pad.x, pad.h ?? 0, pad.y); scene.add(m); padModels.set(key, m); }
      m.visible = true;
      const k = reducedMotion ? 0.5 : (Math.sin(time * 4 + i) + 1) / 2;
      m.userData.glow.color.setHSL(0.52, 1, 0.55 + 0.2 * k);
      m.userData.arrows.forEach((a, j) => { a.position.y = 30 + j * 40 + (reducedMotion ? 0 : ((time * 60) % 40)); });
    }
    for (const [key, m] of padModels) {
      if (live.has(key)) continue;
      scene.remove(m);
      padModels.delete(key);
    }
  }
  function placeCovers(match, time) {
    const road = match.story?.stage === 'road';
    const live = new Set();
    for (const c of match.covers ?? []) {
      if (c.tank) continue; // 랭크전 탱크는 placeRanked가 탱크 모양으로 그린다
      const key = `${c.id}|${road}|${match.map === 'cloud'}`;
      live.add(key);
      let g = covers.get(key);
      if (!g && c.kind === 'balloon') {
        // 하늘의 방공 기구(떠 있는 엄폐물)
        g = M.makeBalloon(c);
        g.userData.balloon = true;
        g.position.set(c.x, 0, c.y);
        scene.add(g);
        covers.set(key, g);
      }
      if (!g) {
        g = M.makeCover(c, c.team ? TEAM_COLOR[c.team] : null, COVER_H, match.map === 'cloud');
        if (road) {
          const truck = M.makeTruck(c.w + 40, Math.max(c.h + 40, 88));
          truck.position.y = -46;
          g.add(truck);
          g.userData.lift = 46;
        }
        // 고지대 위에 놓인 엄폐물은 그 높이에
        g.position.set(c.x, (g.userData.lift ?? 0) + (c.base ?? groundAt(match, c.x, c.y, 0)), c.y);
        scene.add(g);
        covers.set(key, g);
      }
      g.visible = c.hp > 0;
      // 깎일수록 어둡게
      if (g.userData.balloon) {
        g.position.y = (time ? Math.sin(time * 1.2 + c.x * 0.01) * 8 : 0);
      } else if (!c.steel && Number.isFinite(c.hp)) M.wearCover(g, c.hp / 200);
    }
    for (const [key, g] of covers) {
      if (live.has(key)) continue;
      scene.remove(g);
      covers.delete(key);
    }
  }

  // ── 효과(폭발·불꽃·연기·파편·레이저) ──
  let effects = [];
  const sparkTex = (() => { const t = new THREE.Texture(assets['hit-spark'].img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })();
  // 총구 불꽃용 점광원: 늘 장면에 두고 세기만 바꾼다(빛 개수가 바뀌면 재질을 다시 컴파일해 끊긴다)
  const muzzleLights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#FFB050', 0, 320, 1.6); scene.add(l); return l; });
  let muzzleLightNext = 0;
  /** 폭발·불길·섬광의 빛: 위의 점광원을 빌려 쓴다. 돌려주는 함수에 세기(0~1)를 넣는다. 다른 효과가 그 빛을 가져가면 손을 뗀다 */
  function borrowLight(x, h, y, color, distance, peak, decay = 1.6) {
    const light = muzzleLights[muzzleLightNext++ % muzzleLights.length], token = {};
    light.userData.token = token;
    light.position.set(x, h, y);
    light.color.set(color);
    light.distance = distance; light.decay = decay;
    return (k) => { if (light.userData.token === token) light.intensity = peak * Math.max(0, k); };
  }
  /**
   * 효과에 쓰는 재질 종류를 아주 작은 조각으로 장면에 늘 하나씩 둔다. 효과가 끝나 재질을 버려도 셰이더가 남아 있어,
   * 수류탄이 터질 때 셰이더를 다시 만드느라 멈칫하지 않는다.
   */
  {
    const keep = new THREE.Group(), tiny = GEO.unitSphere, add = THREE.AdditiveBlending;
    for (const m of [
      new THREE.MeshBasicMaterial({ transparent: true }), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: add, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: add }),
      new THREE.MeshStandardMaterial({ transparent: true, roughness: 1, depthWrite: false }),
    ]) keep.add(new THREE.Mesh(tiny, m));
    for (const map of [sparkTex, getFlashTexture(), getSmokeTexture()]) keep.add(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })));
    keep.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ transparent: true, blending: add, depthWrite: false })));
    for (const o of keep.children) { o.scale.setScalar(1e-4); o.frustumCulled = false; o.material.opacity = 0.01; }
    keep.position.y = -400;
    scene.add(keep);
  }
  const viewmodel = createViewmodel();
  let damageSide = 0; // 피해 숫자가 겹치지 않게 옆으로 비키는 차례
  const DAMAGE_LABEL_TIME = 0.7;
  const labels = []; // 화면에 띄울 글자(피해 숫자·MISS·퍽!): { text, x, y, h, color, age, life, rise }
  function addEffect(kind, e) {
    const stageH = currentStage === 'sky' ? PLANE_Y : 0;
    if (kind === 'explode') {
      const r = e.radius ?? 120;
      const ball = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({ color: e.energy ? '#3FC8FF' : '#FFB040', transparent: true, opacity: 0.9 }));
      const core = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({ color: e.energy ? '#E8FFFF' : '#FFE070', transparent: true, opacity: 1 }));
      const glow = borrowLight(e.x, (e.h ?? stageH) + 60, e.y, e.energy ? '#5FEFFF' : '#FF9A40', Math.min(2400, r * 5), 9000 + r * 60);
      if (e.energy) addEffect('field', { x: e.x, y: e.y, h: e.h, radius: r, spread: 0.3, life: 0.7 });
      const g = new THREE.Group();
      g.add(ball, core);
      g.position.set(e.x, (e.h ?? stageH) + 30, e.y);
      scene.add(g);
      effects.push({ obj: g, age: 0, life: 0.55, update(k) {
        const s = r * (0.35 + 0.65 * k);
        ball.scale.setScalar(s); core.scale.setScalar(s * 0.55);
        ball.material.opacity = 0.9 * (1 - k); core.material.opacity = 1 - k;
        glow(1 - k);
      } });
      for (let i = 0; i < 5; i++) addEffect('smoke', { x: e.x + (i - 2) * r * 0.2, y: e.y + ((i * 37) % 5 - 2) * r * 0.15, h: (e.h ?? stageH) + 30, big: true });
      // 강습 건쉽 미사일: 터진 자리 둘레로 짙은 연기가 퍼져 나가며 오래 남는다(가운데 덩어리 + 둘레 고리)
      if (e.heavy) {
        const base = (e.h ?? stageH) + 30;
        for (let i = 0; i < 3; i++) addEffect('smoke', { x: e.x + (Math.random() - 0.5) * r * 0.3, y: e.y + (Math.random() - 0.5) * r * 0.3, h: base + i * 18, big: true, heavy: true });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4, d = r * (0.5 + Math.random() * 0.5);
          addEffect('smoke', { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, h: base + (Math.random() - 0.3) * 40, big: true, heavy: true, drift: { x: Math.cos(a) * 40, y: Math.sin(a) * 40 } });
        }
      }
      return;
    }
    if (kind === 'field') {
      // 전기 장판: 바닥에서 원형으로 퍼지는 푸른 전기(빛나는 고리 + 지지직 번개 갈래)
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#3FC8FF', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      disc.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: '#BFF8FF', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1;
      g.add(disc, ring);
      const bolts = [];
      const boltMat = new THREE.MeshBasicMaterial({ color: '#E8FFFF', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let i = 0; i < 10; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 3), boltMat);
        g.add(b);
        bolts.push(b);
      }
      g.position.set(e.x, (e.h ?? stageH) + 3, e.y);
      scene.add(g);
      const R = e.radius ?? 200;
      effects.push({ obj: g, age: 0, life: e.life ?? 1.6, update(k) {
        const r = R * Math.min(1, (k * (e.life ?? 1.6)) / Math.max(0.01, e.spread ?? 0.45));
        disc.scale.setScalar(Math.max(1, r));
        ring.scale.setScalar(Math.max(1, r));
        const fade = k > 0.8 ? (1 - k) / 0.2 : 1;
        disc.material.opacity = 0.25 * fade;
        ring.material.opacity = 0.9 * fade;
        for (const [i, b] of bolts.entries()) {
          const a = Math.random() * Math.PI * 2, d = Math.random() * r;
          b.position.set(Math.cos(a) * d, 4 + Math.random() * 24, Math.sin(a) * d);
          b.scale.x = 20 + Math.random() * 40;
          b.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 1.2);
          b.visible = Math.random() < 0.8 && i < 4 + r / 30;
        }
        boltMat.opacity = 0.9 * fade;
      } });
      return;
    }
    if (kind === 'firework') {
      // 승리 포즈: 하늘에서 터지는 색색의 불꽃
      const g = new THREE.Group();
      const color = e.color ?? '#FFD45E';
      const parts = Array.from({ length: 18 }, (_, i) => {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        const a = (i / 18) * Math.PI * 2, up = Math.sin(i * 1.7);
        m.userData.v = new THREE.Vector3(Math.cos(a) * 220, up * 160, Math.sin(a) * 220);
        m.scale.setScalar(26);
        g.add(m);
        return m;
      });
      g.position.set(e.x, e.h, e.y);
      scene.add(g);
      effects.push({ obj: g, age: 0, life: 1.2, update(k, dt) {
        for (const m of parts) {
          m.userData.v.y -= 160 * dt;
          m.position.addScaledVector(m.userData.v, dt);
          m.material.opacity = 1 - k;
        }
      } });
      return;
    }
    if (kind === 'smoke') {
      // heavy: 강습 건쉽 미사일의 짙은 연기(어둡고 크고 오래 남음), drift: 초당 옆으로 퍼지는 빠르기
      const m = new THREE.Mesh(GEO.unitSphere, new THREE.MeshStandardMaterial({ color: e.heavy ? '#4E525A' : e.dense ? '#9A9EA8' : '#7A7E88', transparent: true, opacity: 0.5, roughness: 1, depthWrite: false }));
      m.position.set(e.x, e.h ?? stageH + GUN_Y, e.y);
      scene.add(m);
      const size = e.heavy ? (e.big ? 56 : 18) : e.big ? 50 : e.dense ? 16 : 12;
      const peak = e.heavy ? 0.75 : e.dense ? 0.6 : 0.45;
      effects.push({ obj: m, age: 0, life: e.heavy ? (e.big ? 2.4 : 1.6) : e.big ? 1.4 : 1.1, update(k, dt) {
        m.scale.setScalar(size * (0.6 + k * (e.heavy ? 2.2 : 1.8)));
        m.material.opacity = peak * (1 - k) ** (e.heavy ? 0.7 : 1);
        m.position.y += dt * (e.heavy ? 14 : 20);
        if (e.drift) { m.position.x += e.drift.x * dt * (1 - k); m.position.z += e.drift.y * dt * (1 - k); }
      } });
      return;
    }
    if (kind === 'muzzle') {
      // 다른 사람이 쏠 때 총구 불꽃: 잠깐 번쩍이는 빛과 주변을 밝히는 점광원(미리 만든 빛을 돌려 쓴다)
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: getFlashTexture(), color: e.color ?? '#FFFFFF', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(e.x, e.h, e.y);
      s.material.rotation = Math.random() * Math.PI * 2;
      scene.add(s);
      const glow = borrowLight(e.x, e.h + 10, e.y, e.color ?? '#FFB050', 320, 2600);
      const size = e.size ?? 46;
      effects.push({ obj: s, owner: e.owner, age: 0, life: 0.07, update(k) {
        s.scale.setScalar(size * (1 - k * 0.4));
        s.material.opacity = 1 - k;
        glow(1 - k);
      } });
      return;
    }
    if (kind === 'gunsmoke') {
      // 총구 연기: 옅은 연기가 피어올라 퍼지며 사라진다
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: getSmokeTexture(), color: '#D8DADF', transparent: true, depthWrite: false, opacity: 0.6 }));
      s.position.set(e.x, e.h, e.y);
      s.material.rotation = Math.random() * Math.PI * 2;
      scene.add(s);
      const s0 = e.size ?? 8, vx = (e.vx ?? 0), vz = (e.vz ?? 0);
      effects.push({ obj: s, owner: null, age: 0, life: e.life ?? 1.1, update(k, dt) {
        s.scale.setScalar(s0 * (0.5 + k * 2.4));
        s.material.opacity = (e.opacity ?? 0.5) * (1 - k) * Math.min(1, k * 8 + 0.3);
        s.position.x += vx * dt * (1 - k);
        s.position.z += vz * dt * (1 - k);
        s.position.y += dt * (e.rise ?? 16);
      } });
      return;
    }
    if (kind === 'fire') {
      // 화염폭탄의 불길: 바닥의 주황 원 + 일렁이는 불꽃 기둥 여러 개 + 따뜻한 빛, life초 동안 타다 꺼진다
      const g = new THREE.Group();
      const R = e.radius ?? 200;
      // 밝은 바닥(하얀 섬·눈)에서도 보이게 더하기 섞기 대신 진한 주황으로
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshBasicMaterial({ color: '#E8501A', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
      disc.rotation.x = -Math.PI / 2;
      g.add(disc);
      const flameMat = new THREE.MeshBasicMaterial({ color: '#FF7A1A', transparent: true, opacity: 0.8, depthWrite: false });
      const flames = [];
      // 넓은 불길(화염폭탄 반경 2200)도 듬성듬성하지 않게 넓이에 맞춰 불꽃 기둥 수를 늘린다(최대 90)
      const n = Math.min(90, Math.max(16, Math.round((16 * R) / 220)));
      for (let i = 0; i < n; i++) {
        const f = new THREE.Mesh(GEO.flameCone, flameMat);
        const a = (i / n) * Math.PI * 2 + i, d = R * (0.08 + ((i * 37) % 90) / 100);
        f.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
        g.add(f);
        flames.push(f);
      }
      const glow = borrowLight(e.x, (e.h ?? 0) + 60, e.y, '#FF8A3A', Math.min(2400, R * 4), 9000);
      g.position.set(e.x, (e.h ?? 0) + 2, e.y);
      scene.add(g);
      effects.push({ obj: g, age: 0, life: e.life ?? 5, update(k) {
        const fade = k > 0.85 ? (1 - k) / 0.15 : Math.min(1, k * 12);
        disc.material.opacity = 0.35 * fade;
        flameMat.opacity = 0.8 * fade;
        glow(k >= 1 ? 0 : fade);
        const t = performance.now() / 1000;
        flames.forEach((f, i) => { const h = 40 + 50 * Math.abs(Math.sin(t * 7 + i * 1.7)); f.scale.set(1, h / 30, 1); f.position.y = h / 2; });
      } });
      return;
    }
    if (kind === 'magic-circle') {
      // 빛의 무기 착탄: 바닥에 노란 마법진(두 겹 고리 + 육망성 + 바깥 룬 점)이 돌며 빛나다가 하늘 레이저가 내리꽂히면 사라진다
      const g = new THREE.Group();
      const R = e.radius ?? 70;
      const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 48), glow('#FFD21F', 0.22));
      const outer = new THREE.Mesh(new THREE.RingGeometry(R * 0.92, R, 64), glow('#FFE45E', 0.95));
      const inner = new THREE.Mesh(new THREE.RingGeometry(R * 0.6, R * 0.66, 48), glow('#FFF6B0', 0.9));
      const star = new THREE.Group();
      const lineMat = new THREE.LineBasicMaterial({ color: '#FFF3A0', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      for (const off of [0, Math.PI / 3]) {
        const pts = [0, 1, 2, 3].map((i) => new THREE.Vector3(Math.cos(off + (i * Math.PI * 2) / 3) * R * 0.9, 0, Math.sin(off + (i * Math.PI * 2) / 3) * R * 0.9));
        star.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      }
      for (let i = 0; i < 12; i++) {
        const dot = new THREE.Mesh(GEO.unitSphere, glow('#FFFFFF', 0.9));
        const a = (i / 12) * Math.PI * 2;
        dot.position.set(Math.cos(a) * R * 0.79, 0, Math.sin(a) * R * 0.79);
        dot.scale.setScalar(R * 0.035);
        star.add(dot);
      }
      for (const m of [disc, outer, inner]) { m.rotation.x = -Math.PI / 2; g.add(m); }
      g.add(star);
      const lamp = borrowLight(e.x, (e.h ?? 0) + 30, e.y, '#FFD84A', R * 5, 2600);
      g.position.set(e.x, (e.h ?? 0) + 3 + (currentStage === 'road' ? CAR_ROOF : 0), e.y);
      scene.add(g);
      const life = (e.time ?? 0.2) + 0.15;
      effects.push({ obj: g, age: 0, life, update(k, dt) {
        const grow = Math.min(1, k * 4);
        g.scale.setScalar(0.3 + 0.7 * grow);
        star.rotation.y += dt * 4; inner.rotation.z -= dt * 3;
        const fade = k > 0.85 ? (1 - k) / 0.15 : 1;
        disc.material.opacity = 0.22 * fade; outer.material.opacity = 0.95 * fade; inner.material.opacity = 0.9 * fade;
        lineMat.opacity = 0.95 * fade; lamp(k >= 1 ? 0 : fade);
      } });
      return;
    }
    if (kind === 'sky-laser') {
      // 하늘에서 마법진으로 내리꽂히는 노란 레이저: 흰 심 + 노란 빛 기둥 + 바닥 섬광·고리
      const g = new THREE.Group();
      const R = e.radius ?? 70;
      const top = 2600;
      const mk = (r, color, opacity) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, top, 16, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const core = mk(R * 0.22, '#FFFFFF', 1), beam = mk(R * 0.55, '#FFD21F', 0.75), halo = mk(R * 0.95, '#FFB800', 0.25);
      for (const m of [core, beam, halo]) { m.position.y = top / 2; g.add(m); }
      const burst = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({ color: '#FFF4A8', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(burst);
      const glow = borrowLight(e.x, (e.h ?? 0) + 60, e.y, '#FFE070', R * 10, 9000);
      g.position.set(e.x, (e.h ?? 0) + (currentStage === 'road' ? CAR_ROOF : 0), e.y);
      scene.add(g);
      effects.push({ obj: g, age: 0, life: 0.5, update(k) {
        const w = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
        for (const m of [core, beam, halo]) m.scale.set(Math.max(0.05, w), 1, Math.max(0.05, w));
        core.material.opacity = w; beam.material.opacity = 0.75 * w; halo.material.opacity = 0.25 * w;
        burst.scale.setScalar(R * (0.4 + 1.2 * k)); burst.material.opacity = 0.9 * (1 - k);
        glow(k >= 1 ? 0 : w);
      } });
      addEffect('ring', { x: e.x, y: e.y, h: e.h ?? 0, color: '#FFE45E' });
      for (let i = 0; i < 6; i++) addEffect('spark', { x: e.x + (Math.random() - 0.5) * R, y: e.y + (Math.random() - 0.5) * R, h: (e.h ?? 0) + 20 + Math.random() * 60, color: '#FFE45E', size: 40 });
      return;
    }
    if (kind === 'flashbang') {
      // 섬광: 눈부신 흰 빛 덩어리가 확 커졌다 사라지고 강한 빛
      const g = new THREE.Group();
      const ball = new THREE.Mesh(GEO.unitSphere, new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
      const glow = borrowLight(e.x, (e.h ?? 40) + 40, e.y, '#FFFFFF', Math.min(4000, (e.radius ?? 400) * 2), 60000);
      g.add(ball);
      g.position.set(e.x, e.h ?? 40, e.y);
      scene.add(g);
      const R = e.radius ?? 400;
      effects.push({ obj: g, age: 0, life: 0.6, update(k) {
        ball.scale.setScalar(20 + Math.min(900, R * 0.6) * Math.sqrt(k));
        ball.material.opacity = 1 - k;
        glow((1 - k) ** 2);
      } });
      return;
    }
    if (kind === 'slash') {
      // 카타나 베기: 몸 앞을 가로지르는 흰 반달 궤적(부채꼴 테두리)
      const R = e.range ?? 280, arc = ((e.arc ?? 150) * Math.PI) / 180;
      const m = new THREE.Mesh(new THREE.RingGeometry(R * 0.55, R, 32, 1, -arc / 2, arc), new THREE.MeshBasicMaterial({ color: '#E8F6FF', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.set(-Math.PI / 2, 0, -(e.aim ?? 0));
      m.position.set(e.x, (e.h ?? 0) + 95, e.y);
      scene.add(m);
      effects.push({ obj: m, age: 0, life: 0.3, update(k) { m.material.opacity = 0.8 * (1 - k); m.scale.setScalar(0.85 + 0.2 * k); } });
      return;
    }
    if (kind === 'spark') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, ...(e.color ? { color: e.color } : {}) }));
      s.position.set(e.x, e.h ?? stageH + GUN_Y, e.y);
      const size = e.size ?? 60;
      scene.add(s);
      effects.push({ obj: s, age: 0, life: 0.18, update(k) { s.scale.setScalar(size * (0.6 + k)); s.material.opacity = 1 - k; } });
      return;
    }
    if (kind === 'debris') {
      const g = new THREE.Group();
      const parts = Array.from({ length: 10 }, (_, i) => {
        const m = new THREE.Mesh(GEO.debris, M.mat('#8F8A80'));
        const a = (i / 10) * Math.PI * 2;
        m.userData.v = new THREE.Vector3(Math.cos(a) * (120 + (i % 3) * 60), 260 + (i % 4) * 60, Math.sin(a) * (120 + (i % 2) * 80));
        g.add(m);
        return m;
      });
      g.position.set(e.x, (e.h ?? stageH) + 50, e.y);
      scene.add(g);
      effects.push({ obj: g, age: 0, life: 0.9, update(k, dt) {
        for (const m of parts) {
          m.userData.v.y -= 900 * dt;
          m.position.addScaledVector(m.userData.v, dt);
          m.rotation.x += dt * 8; m.rotation.y += dt * 6;
        }
      } });
      return;
    }
    if (kind === 'beam') {
      const a = toV(e.x1, e.h1 ?? stageH + GUN_Y, e.y1), b = toV(e.x2, e.h2 ?? stageH + GUN_Y, e.y2);
      const len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(e.width ?? 5, e.width ?? 5, len, 8, 1, true), new THREE.MeshBasicMaterial({ color: e.color ?? '#FF2A2A', transparent: true, opacity: 0.9, depthWrite: false }));
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      scene.add(m);
      effects.push({ obj: m, age: 0, life: e.life ?? 0.12, update(k) { m.material.opacity = 0.9 * (1 - k); } });
      return;
    }
    if (kind === 'ring') {
      const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: e.color ?? '#E6EBF5', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(e.x, (e.h ?? stageH) + 4, e.y);
      scene.add(m);
      effects.push({ obj: m, age: 0, life: 0.5, update(k) { m.scale.setScalar(30 + 140 * k); m.material.opacity = 0.7 * (1 - k); } });
      return;
    }
    if (kind === 'splash') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(30, 70, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#CFE6FF', transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      m.position.set(e.x, -240, e.y);
      scene.add(m);
      effects.push({ obj: m, age: 0, life: 1, update(k) { m.scale.y = 260 * Math.sin(Math.PI * k); m.position.y = -240 + m.scale.y / 2; m.material.opacity = 0.8 * (1 - k); } });
    }
  }
  function label(text, x, y, h, color, life = 0.7, size = 30, dx = 0) {
    labels.push({ text, x, y, h, color, age: 0, life, size, dx });
  }
  function updateEffects(dt) {
    effects = effects.filter((fx) => {
      fx.age += dt;
      const k = Math.min(1, fx.age / fx.life);
      fx.update(k, dt);
      if (fx.age < fx.life) return true;
      scene.remove(fx.obj);
      // 효과마다 따로 만든 것(공용 도형·재질이 아닌 것)만 버린다
      const shared = new Set([...Object.values(GEO), ...sharedShotGeometries()]);
      fx.obj.traverse?.((o) => {
        if (o.geometry && !o.isSprite && !shared.has(o.geometry) && o.geometry !== bulletGeo) o.geometry.dispose(); // 판(Sprite) 도형은 three.js가 함께 쓴다
        if (o.material && !o.material.userData.shared) o.material.dispose();
      });
      return false;
    });
    for (let i = labels.length - 1; i >= 0; i--) {
      labels[i].age += dt;
      if (labels[i].age >= labels[i].life) labels.splice(i, 1);
    }
  }

  // ── 카메라 ──
  const viewKick = {};
  /**
   * 3인칭 카메라(강습 건쉽): 바라보는 방향(위아래 포함) 뒤에서 조금 위로, 건쉽 너머로 조준점이 가는 곳을 본다.
   * 바닥·고지대 아래로는 내려가지 않는다. 쓰러지면 떨어지는 건쉽을 내려다본다.
   */
  function thirdPerson(cam, p, match) {
    const road = match.story?.stage === 'road' ? CAR_ROOF : 0;
    const cy = (p.z ?? 0) + road + GUNSHIP_LIFT + 70;
    const pitch = p.alive ? p.pitch ?? 0 : -0.6;
    const fx = Math.cos(p.aim) * Math.cos(pitch), fz = Math.sin(p.aim) * Math.cos(pitch), fy = Math.sin(pitch);
    const back = 640, up = 260;
    let x = p.x - fx * back, y = cy - fy * back + up, z = p.y - fz * back;
    y = Math.max(y, groundAt(match, x, z, y) + road + 30);
    if (Number.isFinite(match.ceiling)) y = Math.min(y, match.ceiling - 30);
    cam.position.set(x, y, z);
    // 건쉽이 화면 아래쪽에 오고 조준점(화면 가운데)은 건쉽 위로 트인 곳을 보게
    cam.lookAt(p.x + fx * 1400, cy + fy * 1400 + up * 0.6, p.y + fz * 1400);
  }

  const rideF = new THREE.Vector3(), rideU = new THREE.Vector3(), rideS = new THREE.Vector3(), rideLook = new THREE.Vector3();
  /** 1인칭 카메라: 플레이어 p의 눈. 쓰러졌으면 몸 위에서 내려다본다. */
  function firstPerson(cam, p, match, time, reducedMotion, dt) {
    if (p.flier) { thirdPerson(cam, p, match); return; }
    if (p.view) { // 놀이기구: 탈것이 기운 대로 함께 기운다
      const { f, u, yaw, pitch } = p.view, F = rideF.set(f[0], f[2], f[1]), U = rideU.set(u[0], u[2], u[1]), S = rideS.crossVectors(F, U), look = rideLook.copy(F).multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(S, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(U, Math.sin(pitch));
      cam.position.set(p.x, p.z, p.y).addScaledVector(U, EYE - 44);
      cam.up.copy(U); cam.lookAt(look.add(cam.position)); cam.up.set(0, 1, 0);
      return;
    }
    if (p.ride) { // 자동차: 뒤쪽 위에서 따라간다(고개를 돌리면 그쪽을 본다)
      const c = p.ride, pitch = p.pitch ?? 0, far = ({ boat: 820, kart: 420 }[c.kind] ?? 700) + Math.min(260, Math.abs(c.v) * 0.09), x = c.x - Math.cos(p.aim) * far, z = c.y - Math.sin(p.aim) * far;
      const y = Math.max(60, (c.kind === 'kart' ? 210 : 300) - pitch * 420);
      cam.position.set(x, y, z);
      cam.lookAt(c.x + Math.cos(p.aim) * 260, 120 + pitch * 200, c.y + Math.sin(p.aim) * 260);
      return;
    }
    const stage = match.story?.stage;
    let h = p.plane ? PLANE_Y + 26 : EYE;
    if (stage === 'road' && !p.plane) h += CAR_ROOF;
    if (p.sit) h -= 44; // 의자·침대에 앉음
    h += p.z ?? 0; // 점프·고지대 높이(라이트닝은 공중전 고도)
    if (p.drone || p.jetpack) h += 24;
    const moving = Math.hypot(p.x - p.previousX, p.y - (p.previousY ?? p.y)) > 0.5;
    const bob = reducedMotion || p.plane ? 0 : moving ? Math.sin(time * 11) * 3 : 0;
    const kick = viewKick[p.id] ?? 0;
    viewKick[p.id] = Math.max(0, kick - dt * 6);
    const dx = Math.cos(p.aim), dz = Math.sin(p.aim);
    if (!p.alive) {
      cam.position.set(p.x - dx * 160, h + 220, p.y - dz * 160);
      cam.lookAt(p.x, 20, p.y);
      return;
    }
    // 슬라이딩: 시선이 확 낮아졌다가(몸을 낮춤) 끝나면 다시 올라온다
    if (p.evade) h -= 62 * Math.sin(Math.PI * clamp01(1 - p.evade.t / EVADE_TIME));
    cam.position.set(p.x, h + bob, p.y);
    // 위아래 시선(p.pitch, +위): 탄도 이 각도로 날아간다. 쏠 때 살짝 튀어 오르는 반동만 더한다
    // 기관단총 반동(p.recoil)만큼 시선도 위로 튄다(탄도 그만큼 위로 날아간다)
    const pitch = (p.pitch ?? 0) + (p.ai ? 0 : p.recoil ?? 0) + kick * 0.05;
    const flat = Math.cos(pitch);
    cam.lookAt(p.x + dx * 100 * flat, h + bob + Math.sin(pitch) * 100, p.y + dz * 100 * flat);
    if (p.plane && !reducedMotion) cam.rotateZ(-(p.x - p.previousX) * 0.01);
  }

  /** 장면 카메라: 바라볼 곳(look)을 정하고, from 쪽에서 dist만큼 떨어진 높이 h에서 본다. 부드럽게 따라간다. */
  function cinematic(target, dt, reducedMotion, snap = false) {
    // 복도는 벽·천장 안쪽에서만 찍는다
    if (env.key === 'corridor') {
      target.pos.x = Math.max(40, Math.min(ARENA_WIDTH - 40, target.pos.x));
      target.pos.z = Math.max(30, Math.min(ARENA_HEIGHT - 30, target.pos.z));
      target.pos.y = Math.min(280, target.pos.y);
    }
    const k = snap || reducedMotion || !camState.ready ? 1 : 1 - Math.exp(-dt * 4);
    camState.pos.lerp(target.pos, k);
    camState.look.lerp(target.look, k);
    camState.ready = true;
    cine.position.copy(camState.pos);
    cine.lookAt(camState.look);
  }
  /** a에서 b를 보는 옆모습 장면: 두 점 가운데를 바라보고, 두 점을 잇는 선 옆(side)에서 본다 */
  function sideShot(a, b, { dist = 520, h = 210, lookH = 90 } = {}) {
    const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
    let dx = b.x - a.x, dz = b.y - a.y;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const spread = Math.max(dist, len * 0.9);
    // 두 옆 중 경기장 가운데에 가까운 쪽(벽 밖으로 나가지 않게)
    const at = (side) => [mx - dz * side * spread - dx * 120, mz + dx * side * spread - dz * 120];
    const [x1, z1] = at(1), [x2, z2] = at(-1);
    const far = (x, z) => Math.hypot(x - ARENA_WIDTH / 2, (z - ARENA_HEIGHT / 2) * 1.6);
    const [x, z] = far(x1, z1) <= far(x2, z2) ? [x1, z1] : [x2, z2];
    return { pos: toV(x, h, z), look: toV(mx, lookH, mz) };
  }
  /** 뒤에서 어깨 너머로 보는 장면: from 뒤 높이 h에서 to를 본다 */
  function overShoulder(from, to, { back = 300, h = 220, lookH = 80 } = {}) {
    let dx = to.x - from.x, dz = to.y - from.y;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    return { pos: toV(from.x - dx * back + dz * 60, h, from.y - dz * back - dx * 60), look: toV(to.x, lookH, to.y) };
  }

  /** 컷씬마다 배우·소품을 놓고 카메라 목표를 돌려준다 */
  function stageCutscene(match, cut, time, reducedMotion, seen) {
    const playerOf = (id) => match.players.find((p) => p.id === id);
    const heroPose = (hero, extra = {}) => {
      const p = playerOf(cut.heroId);
      return { characterId: p?.characterId ?? 'earth-arrow', weapon: hero.weapon ?? p?.weapon, scale: p?.scale, x: hero.x, y: hero.y, aim: hero.aim ?? -Math.PI / 2, ...extra };
    };
    switch (cut.kind) {
      case 'smith': {
        const s = cut.smith;
        cutFigure('hero', heroPose(cut.hero, { h: cut.hero.lunge * 30 }), seen);
        const fallH = s.scale < cut.bossScale - 1e-3 ? -(1 - s.scale / cut.bossScale) * 1100 : 0;
        const flyH = cut.kicked && fallH === 0 ? Math.min(160, Math.max(0, cut.kickFrom?.y - s.y) * 0.4) : 0;
        cutFigure('smith', { characterId: 'isb-agent-1', weapon: 'pistol', scale: cut.bossScale, x: s.x, y: s.y, h: flyH + fallH, alpha: s.alpha, spin: s.angle, aim: Math.PI / 2 }, seen);
        cut.bullets.forEach((b, i) => {
          const m = prop(`cut-bullet:${i}`, () => makeBullet({ trail: '#6FB8FF' }));
          m.position.set(b.x, GUN_Y, b.y);
          m.rotation.set(0, -Math.atan2(b.vy, b.vx), 0);
        });
        return sideShot(cut.hero, s.alpha > 0.5 ? s : cut.hero, { dist: 560 });
      }
      case 'stairs': {
        for (const h of cut.heroes) {
          const p = playerOf(h.id);
          if (!p) continue;
          cutFigure(`stairs:${h.id}`, { characterId: p.characterId, weapon: p.weapon, scale: p.scale, x: h.x, y: h.y, h: -(1 - h.scale) * 320, alpha: h.alpha, aim: h.walk < 0 ? Math.PI : 0 }, seen);
        }
        const lead = cut.heroes[0] ?? { x: 800, y: RAIL_Y.earth };
        if (!cut.switched) return overShoulder({ x: lead.x + 80, y: lead.y + 260 }, { x: ROOF_STAIRS.x, y: ROOF_STAIRS.y - 60 }, { back: 380, h: 300 });
        return { pos: toV(170, 220, ARENA_HEIGHT - 40), look: toV(Math.max(500, lead.x + 300), 70, lead.y - 200) };
      }
      case 'r10': {
        cutFigure('hero', heroPose(cut.hero, { weapon: cut.hero.weapon }), seen);
        const r = cut.r10;
        cutFigure('r10', { characterId: 'r10', weapon: 'laser', scale: r.scale, x: r.x, y: r.y, h: 40 + r.rise * 120, alpha: r.alpha, aim: Math.PI / 2 }, seen);
        if (cut.rocket && !cut.rocket.hit) {
          const m = prop('cut-rocket', () => makeRocket());
          m.position.set(cut.rocket.x, GUN_Y + 40, cut.rocket.y);
          m.rotation.set(0, -cut.rocket.angle, 0.3);
        }
        return sideShot(cut.hero, r, { dist: 600, h: 230 });
      }
      case 'lightning': {
        const hero = playerOf(cut.hero.id);
        if (cut.scene === 'corridor') {
          cutFigure('hero', { characterId: hero?.characterId ?? 'earth-arrow', weapon: hero?.weapon, scale: hero?.scale, x: cut.hero.x, y: cut.hero.y, alpha: 1 - cut.fade, aim: -Math.PI / 2 }, seen);
          return { pos: toV(cut.hero.x, 260, cut.hero.y + 420), look: toV(cut.hero.x, 90, cut.hero.y) };
        }
        cutFigure('hero', { characterId: hero?.characterId ?? 'earth-arrow', weapon: hero?.weapon, scale: hero?.scale, x: cut.hero.x, y: cut.hero.y, alpha: cut.hero.alpha, aim: 0 }, seen);
        if (cut.plane.visible) {
          const m = cutModel('plane', 'lightning', seen);
          const lift = (cut.plane.scale - 1.7) * 380;
          m.position.set(cut.plane.x, 160 + lift, cut.plane.y);
          m.rotation.set(0, Math.PI / 2 - cut.plane.angle, 0);
          m.scale.setScalar(1);
          spin(m.userData.props, 'x', time * 40);
        }
        return { pos: toV(cut.hero.x + 520, 240, cut.hero.y + 420), look: toV(cut.hero.x, 140 + (cut.plane.visible ? Math.max(0, (cut.plane.scale - 1.7) * 200) : 0), cut.hero.y - 60) };
      }
      case 'deathstar': {
        const m = cutModel('ds', 'deathstar', seen);
        m.position.set(cut.ds.x, 260 - (1 - cut.ds.scale) * 2400, cut.ds.y - 260);
        m.rotation.set(0, 0, cut.ds.angle);
        m.scale.setScalar(DS_SCALE);
        m.visible = cut.ds.alpha > 0.02;
        const plane = cutModel('hero-plane', 'lightning', seen);
        plane.position.set(cut.hero.x, PLANE_Y + (RAIL_Y.earth - cut.hero.y) * 0.8, cut.hero.y);
        plane.rotation.order = 'YXZ';
        plane.rotation.set(cut.hero.roll, Math.PI / 2, 0);
        spin(plane.userData.props, 'x', time * 40);
        return overShoulder({ x: cut.hero.x, y: cut.hero.y + 200 }, { x: cut.ds.x, y: cut.ds.y }, { back: 420, h: 260, lookH: 120 });
      }
      case 'parachute': {
        for (const h of cut.heroes) {
          const p = playerOf(h.id);
          if (!p) continue;
          if (!cut.switched) {
            if (h.planeAlpha > 0.02) {
              const m = cutModel(`pc-plane:${h.id}`, 'lightning', seen);
              m.position.set(h.planeX, PLANE_Y + (RAIL_Y.earth - h.planeY) * 0.5, h.planeY);
              m.rotation.set(0, Math.PI / 2, 0);
              spin(m.userData.props, 'x', time * 40);
            }
            if (!h.jumped) continue;
            const fall = -(1 - h.scale) * 1600;
            const a = cutFigure(`pc:${h.id}`, { characterId: p.characterId, weapon: p.ground?.primary ?? p.primary, scale: p.ground?.scale ?? p.scale, x: h.x, y: h.y, h: PLANE_Y + fall, aim: -Math.PI / 2 }, seen);
            const chute = setChute(a, h.chute > 0.05);
            if (chute) { chute.position.set(h.x, PLANE_Y + fall, h.y); chute.scale.setScalar(0.3 + 0.7 * h.chute); }
            continue;
          }
          const car = setCar(cutActor(`pc-car:${h.id}`), true, 'earth');
          seen.add(`cut:pc-car:${h.id}`);
          car.position.set(h.toX, 0, RAIL_Y.earth);
          spin(car.userData.wheels, 'z', -time * 20);
          const k = clamp01((h.y + 140) / (RAIL_Y.earth + 140));
          const height = h.landed ? CAR_ROOF : CAR_ROOF + (1 - k) * 900;
          const a = cutFigure(`pc:${h.id}`, { characterId: p.characterId, weapon: p.weapon, scale: p.scale, x: h.x, y: RAIL_Y.earth, h: height, aim: -Math.PI / 2 }, seen);
          const chute = setChute(a, h.chute > 0.05);
          if (chute) {
            chute.position.set(h.x - (h.landed ? (1 - h.chute) * 260 : 0), height, RAIL_Y.earth);
            chute.scale.setScalar(h.landed ? Math.max(0.05, h.chute) : 1);
          }
        }
        const lead = cut.heroes[0];
        if (!cut.switched) {
          const fall = lead?.jumped ? -(1 - lead.scale) * 1600 : 0;
          return { pos: toV((lead?.x ?? 800) + 260, PLANE_Y + fall + 380, (lead?.y ?? 900) + 300), look: toV(lead?.x ?? 800, PLANE_Y + fall - 100, lead?.y ?? 900) };
        }
        return { pos: toV((lead?.toX ?? 800) - 700, 420, RAIL_Y.earth + 700), look: toV(lead?.toX ?? 800, 200, RAIL_Y.earth) };
      }
      case 'wilson': {
        cutFigure('hero', heroPose(cut.hero), seen);
        const boss = playerOf(cut.bossId);
        const carActor = cutActor('wilson-car');
        seen.add('cut:wilson-car');
        const car = setCar(carActor, cut.car.alpha > 0.02, 'isb');
        if (car) {
          car.position.set(cut.car.x, 0, cut.car.y);
          car.rotation.set(0, -cut.car.angle, 0);
        }
        cutFigure('wilson', { characterId: boss?.characterId ?? 'wilson', weapon: boss?.weapon, scale: cut.car.scale, x: cut.car.x, y: cut.car.y, h: CAR_ROOF, alpha: cut.car.alpha, spin: cut.car.angle * 0.3, aim: Math.PI / 2 }, seen);
        return sideShot(cut.hero, cut.car, { dist: 640, h: 300 });
      }
      case 'drive': {
        const humans = cut.cars.filter((c) => !c.ai);
        for (const car of cut.cars) {
          const p = playerOf(car.id);
          if (!p) continue;
          const a = cutActor(`drive:${car.id}`);
          seen.add(`cut:drive:${car.id}`);
          const m = setCar(a, true, 'earth');
          const wob = reducedMotion ? 0 : (car.bump > 0 ? Math.sin(time * 60) * 6 : 0);
          m.position.set(car.x, wob > 0 ? wob : 0, DRIVE_Y);
          m.rotation.set(0, Math.PI / 2 - car.steer * 0.12 + (car.skid > 0 && !reducedMotion ? Math.sin(time * 25) * 0.25 : 0), 0);
          spin(m.userData.wheels, 'z', -time * 25);
          m.visible = !(car.safe > 0 && !reducedMotion && Math.floor(time * 12) % 2);
          hideFigure(a);
        }
        return humans.map((car) => ({
          pos: toV(car.x, 210, DRIVE_Y + 330), look: toV(car.x, 60, DRIVE_Y - 500), id: car.id,
        }));
      }
      case 'johnson': {
        cutFigure('hero', heroPose(cut.hero), seen);
        const j = cut.johnson;
        const boss = playerOf(cut.bossId);
        const fall = j.scale < j.base - 1e-3 ? -(1 - j.scale / j.base) * 600 : 0;
        cutFigure('johnson', { characterId: boss?.characterId ?? 'johnson', weapon: boss?.weapon, scale: j.base, x: j.x, y: j.y, h: fall, alpha: j.alpha, spin: j.angle, aim: Math.PI / 2 }, seen);
        return sideShot(cut.hero, { x: j.x, y: j.y }, { dist: 640, h: 260 });
      }
      default:
        return { pos: toV(800, 500, 1500), look: toV(800, 0, 450) };
    }
  }

  /** 처치 컷씬(킬캠) 카메라: 쓰러진 요원(또는 주인공) 가까이, 확대할수록 가깝게 */
  /**
   * 2인 대결 승리 포즈 장면: 이긴 사람 앞에서 천천히 돌며 비춘다(총을 치켜들고 깡충깡충). 하늘에는 그 팀 색과 금빛 불꽃.
   */
  let nextFirework = 0;
  function victoryShot(match, time, reducedMotion) {
    const v = match.victory;
    const p = match.players.find((q) => q.id === v.id);
    const z = p.z ?? 0;
    const ang = p.aim + (reducedMotion ? 0.3 : 0.3 + v.t * 0.35);
    if (!reducedMotion && v.t >= nextFirework) {
      nextFirework = v.t + 0.45;
      const a = Math.random() * Math.PI * 2;
      addEffect('firework', { x: p.x + Math.cos(a) * 260, y: p.y + Math.sin(a) * 260, h: z + 380 + Math.random() * 160,
        color: Math.random() < 0.5 ? TEAM_COLOR[p.team] : '#FFD45E' });
    }
    if (v.t < 0.05) { nextFirework = 0.2; label('WINNER!', p.x, p.y, z + 270, '#FFD45E', 3.4, 64); }
    return { pos: toV(p.x + Math.cos(ang) * 380, z + 200, p.y + Math.sin(ang) * 380), look: toV(p.x, z + 110, p.y) };
  }

  function killcamShot(match, k) {
    const shot = k.shot;
    const focus = shot.focus ? k[shot.focus] : null;
    if (!focus) return { pos: toV(800, 700, 1500), look: toV(800, 40, 420) };
    const from = shot.focus === 'victim' ? k.hero : { x: focus.x, y: focus.y - 300 };
    let dx = focus.x - from.x, dz = focus.y - from.y;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const dist = 560 / (shot.zoom ?? 1);
    const stageH = match.story?.stage === 'road' ? CAR_ROOF : match.story?.stage === 'sky' ? PLANE_Y : 0;
    return { pos: toV(focus.x - dx * dist + dz * 110, stageH + 190, focus.y - dz * dist - dx * 110), look: toV(focus.x, stageH + 60, focus.y) };
  }

  // ── 이벤트 → 효과 ──
  let currentStage = null;
  function heightOf(match, x, y) {
    if (match.story?.stage === 'road') return CAR_ROOF + 40;
    if (match.story?.stage === 'sky') return PLANE_Y;
    return GUN_Y - 20;
  }
  let lastMatch = null;
  let lastScene = null;
  const NO_FLASH = new Set(['grenade', 'dagger', 'crossbow', 'overcool', 'throwknives', 'twinkatana', 'katana', 'grappler', 'riotshield', 'frostbeam', 'medkit', 'warpstone', 'rknife', 'rdash', 'spear', 'spearthrow', 'turret', 'smokebomb']);
  /** 쏜 사람의 총구(경기장 좌표)에 불꽃·연기. 1인칭으로 보는 내 화면에서는 불꽃을 숨기고(손에 든 총이 따로 번쩍인다) 연기는 보인다 */
  function muzzleFx(match, e) {
    if (!match || NO_FLASH.has(e.weapon) || match.gunkata || match.cutscene) return;
    const p = match.players.find((q) => q.id === e.playerId);
    if (!p || p.plane || p.aircraft || WEAPONS[e.weapon]?.thrown) return;
    if (p.flier) {
      // 강습 건쉽: 양옆 포드 아래 캐논 끝에서 불꽃(3인칭이라 내 화면에서도 보인다)
      const fx = Math.cos(p.aim), fz = Math.sin(p.aim), rx = -fz, rz = fx;
      const h = GUN_Y + (currentStage === 'road' ? CAR_ROOF : 0) + (p.z ?? 0) + Math.sin(p.pitch ?? 0) * 120;
      for (const s of [-1, 1]) addEffect('muzzle', { x: p.x + fx * 130 + rx * 150 * s, y: p.y + fz * 130 + rz * 150 * s, h, color: e.weapon === 'gsmissile' ? '#FFB050' : null, size: 54 });
      return;
    }
    const dx = Math.cos(p.aim), dz = Math.sin(p.aim);
    let x = p.x + dx * MUZZLE_OFFSET, y = p.y + dz * MUZZLE_OFFSET;
    let h = (currentStage === 'sky' ? PLANE_Y : GUN_Y) + (currentStage === 'road' ? CAR_ROOF : 0) + (p.z ?? 0);
    // 손에 든 총이 보이면 진짜 총구 자리에서(두 자루면 번갈아)
    const a = actors.get(p.id), items = a?.held?.visible && a.held.userData.weapon === e.weapon ? a.held.userData.items : null;
    if (items) {
      a.shot = (a.shot ?? 0) + 1;
      const { model, muzzle } = items[a.shot % items.length].userData;
      if (muzzle) { const m = model.localToWorld(tmp.fromArray(muzzle)); x = m.x; y = m.z; h = m.y; }
    }
    const big = ['shotgun', 'pumpshotgun', 'rpg', 'sniper', 'dualrpg', 'jsniper', 'dmr', 'revolver'].includes(e.weapon);
    const color = e.weapon === 'laser' ? '#FF3030' : e.weapon === 'instakill' ? '#FF4FA0'
      : WEAPONS[e.weapon]?.frost ? '#BFEFFF' : WEAPONS[e.weapon]?.energy ? '#5FEFFF' : WEAPONS[e.weapon]?.light ? '#FFD21F' : e.weapon === 'flamethrower' ? '#FF8A2A' : null;
    addEffect('muzzle', { x, y, h, owner: p.id, color, size: big ? 70 : 46 });
    if (p.ai) { // 사람 플레이어의 연기는 손에 든 총구 자리에서 띄운다(ownSmoke)
      addEffect('gunsmoke', { x: x + dx * 6, y: y + dz * 6, h: h + 4, size: big ? 16 : 10, vx: dx * 30, vz: dz * 30 });
    }
  }
  /** 내 화면의 총구 연기: 뷰모델 카메라 기준 자리(cm)를 1인칭 카메라 기준 경기장 좌표로 옮긴다 */
  function ownSmoke(cam, positions, p) {
    const vmScale = Math.tan((cam.fov / 2) * Math.PI / 180) / Math.tan((vmFov(cam.aspect) / 2) * Math.PI / 180);
    for (const v of positions) {
      const local = new THREE.Vector3(v.x * vmScale * 0.75, v.y * vmScale * 0.75, v.z * 0.75);
      const w = cam.localToWorld(local);
      const big = ['shotgun', 'rpg', 'sniper'].includes(p.weapon);
      for (let i = 0; i < (big ? 3 : 2); i++) {
        addEffect('gunsmoke', {
          x: w.x + Math.cos(p.aim) * i * 4, y: w.z + Math.sin(p.aim) * i * 4, h: w.y + 1, size: big ? 6 : 3.6,
          vx: Math.cos(p.aim) * 14, vz: Math.sin(p.aim) * 14, rise: 7, opacity: big ? 0.45 : 0.32, life: big ? 1.3 : 0.9,
        });
      }
    }
  }

  /** 화면 좌표: view의 카메라로 (x, h, y)를 투영해 HUD 좌표(1600×1000 중 그 화면 칸)로. 카메라 뒤면 null */
  const tmp = new THREE.Vector3();
  function project(cam, rect, x, h, y) {
    tmp.set(x, h, y).project(cam);
    if (tmp.z > 1 || tmp.z < -1) return null;
    return { x: rect.x + ((tmp.x + 1) / 2) * rect.w, y: rect.y + ((1 - tmp.y) / 2) * rect.h };
  }

  return {
    addEvents(events, match) {
      lastMatch = match ?? lastMatch;
      for (const e of events) {
        if (e.type === 'fire') {
          const shooter = actors.get(e.playerId);
          if (shooter) shooter.kick = Math.min(1.2, shooter.kick + 0.8);
          viewKick[e.playerId] = Math.min(1, (viewKick[e.playerId] ?? 0) + 0.35);
          viewmodel.fire(e.playerId, e.melee ? 'bayonet-slash' : e.weapon);
          if (!e.melee) muzzleFx(lastMatch, e);
        }
        const h = lastMatch ? heightOf(lastMatch, e.x, e.y) : GUN_Y;
        if (e.type === 'explode') addEffect('explode', { x: e.x, y: e.y, radius: e.radius, energy: e.energy, heavy: HEAVY_SMOKE.has(e.weapon), h: currentStage === 'sky' ? PLANE_Y + (e.z ?? 0) : currentStage === 'road' ? CAR_ROOF : e.z ?? 0 });
        if (e.type === 'field') addEffect(e.kind === 'fire' ? 'fire' : 'field', { x: e.x, y: e.y, radius: e.radius, spread: e.spread, life: e.life, h: e.h ?? 0 });
        // 강습 건쉽 유도미사일이 공중에 멈춰 적을 조준: 붉은 고리가 번쩍
        if (e.type === 'missile-lock') { addEffect('ring', { x: e.x, y: e.y, h: e.h, color: '#FF3B30' }); label('조준!', e.x, e.y, e.h + 60, '#FF5A4A', 0.6, 26); }
        // 터렛·창·연막·와일드캣
        if (e.type === 'turret-shot') addEffect('muzzle', { x: e.x + Math.cos(e.aim) * 92, y: e.y + Math.sin(e.aim) * 92, h: e.h, size: 40 });
        if (e.type === 'turret-up') addEffect('ring', { x: e.x, y: e.y, color: '#FFB020' });
        if (e.type === 'turret-down') { addEffect('explode', { x: e.x, y: e.y, radius: 90, h: e.z ?? 0 }); addEffect('debris', { x: e.x, y: e.y, h: e.z ?? 0 }); }
        if (e.type === 'spear-stick') { for (let i = 0; i < 3; i++) addEffect('spark', { x: e.x + (Math.random() - 0.5) * 30, y: e.y + (Math.random() - 0.5) * 30, h: e.h + Math.random() * 30, size: 46 }); addEffect('gunsmoke', { x: e.x, y: e.y, h: e.h, size: 26, opacity: 0.6 }); }
        if (e.type === 'rage') { const q = lastMatch?.players.find((v) => v.id === e.playerId); if (q) label('공격력 +30%', q.x, q.y, (q.z ?? 0) + 230, '#FF7A1F', 1, 32); }
        if (e.type === 'flash') addEffect('flashbang', { x: e.x, y: e.y, h: e.h, radius: e.radius });
        // 빛의 무기(백야·섬광성신): 노란 마법진 → 하늘 레이저
        if (e.type === 'magic-circle') addEffect('magic-circle', { x: e.x, y: e.y, h: e.h, radius: e.radius, time: e.time });
        if (e.type === 'sky-laser') addEffect('sky-laser', { x: e.x, y: e.y, h: e.h, radius: e.radius });
        // 워프스톤: 떠난 자리와 도착한 자리에 보라 고리·불꽃
        // 탄속 무한(히트스캔): 총구에서 맞은 자리까지 가늘고 짧게 번쩍이는 빛줄기(에너지는 푸르게, 빛의 무기는 노랗게)
        if (e.type === 'tracer') {
          const base = (currentStage === 'sky' ? PLANE_Y : GUN_Y) + (currentStage === 'road' ? CAR_ROOF : 0);
          const w = WEAPONS[e.weapon];
          const color = w?.frost ? '#BFEFFF' : w?.energy ? '#5FEFFF' : w?.light ? '#FFD21F' : e.weapon === 'laser' ? '#FF3030' : e.weapon === 'twinkatana' ? '#E8F4FF' : '#FFE7A0';
          addEffect('beam', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, h1: base + e.z1, h2: base + e.z2,
            width: e.weapon === 'twinkatana' ? 6 : ['sniper', 'jsniper', 'dmr', 'revolver'].includes(e.weapon) ? 3 : 2, color, life: 0.09 });
        }
        // 랭크전: 대포 발사(탱크로 빛줄기)·폭탄 획득·마커 점령·다시 살아나기
        if (e.type === 'cannon-fire') addEffect('beam', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, h1: 160, h2: 80, width: 26, color: '#FFB020', life: 0.8 });
        if (e.type === 'bomb-get') label('💣 폭탄!', e.x, e.y, 200, '#FFB020', 1, 30);
        if (e.type === 'bomb-load') label(`대포 ${e.bombs}/${RANKED.tank.needed}`, e.x, e.y, 260, '#FFB020', 1.2, 34);
        if (e.type === 'marker-captured') { label(`마커 ${e.marker} 점령!`, e.x, e.y, 420, '#FF5A4A', 1.6, 40); addEffect('ring', { x: e.x, y: e.y, color: '#E0312B' }); }
        if (e.type === 'respawn') addEffect('ring', { x: e.x, y: e.y, color: '#FFFFFF' });
        if (e.type === 'warp') {
          for (const [x, y, hh] of [[e.fromX, e.fromY, e.fromH ?? 0], [e.x, e.y, e.h ?? 0]]) {
            addEffect('ring', { x, y, h: hh, color: '#B78CFF' });
            for (let i = 0; i < 5; i++) addEffect('spark', { x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 60, h: hh + 30 + Math.random() * 120, color: '#C9A8FF', size: 40 });
          }
          label('워프!', e.x, e.y, (e.h ?? 0) + 220, '#C9A8FF', 0.8, 30);
        }
        // 구급상자: 붕대 감기 시작 · 다 감으면 회복량
        if (e.type === 'bandage') label('붕대 감는 중…', e.x, e.y, 230, '#FFFFFF', e.time ?? 1.4, 24);
        if (e.type === 'heal' && e.amount > 0) label(`+${e.amount}`, e.x, e.y, 250, '#4CD964', 1, 34);
        if (e.type === 'headshot') label('헤드샷!', e.x, e.y, (e.h ?? h) + 120, '#FFD21F', 0.8, 34);
        if (e.type === 'slash') addEffect('slash', { x: e.x, y: e.y, h: e.h, aim: e.aim, range: e.range, arc: e.arc });
        if (e.type === 'shield-hit') {
          const p = lastMatch?.players.find((q) => q.id === e.playerId);
          if (p) {
            addEffect('spark', { x: p.x + Math.cos(p.aim) * 50, y: p.y + Math.sin(p.aim) * 50, h: (p.z ?? 0) + 100, size: 40, color: '#BFE6FF' });
            label(`방패 -${e.absorbed}`, p.x, p.y, (p.z ?? 0) + 210, '#9FD8FF', 0.8, 26);
          }
        }
        if (e.type === 'shield-break') label('방패 깨짐!', e.x, e.y, 230, '#FFFFFF', 1, 30);
        if (e.type === 'burn' && Math.random() < 0.6) addEffect('spark', { x: e.x + (Math.random() - 0.5) * 40, y: e.y + (Math.random() - 0.5) * 40, h: 40 + Math.random() * 80, color: '#FF8A2A', size: 30 });
        if (e.type === 'stun') {
          const p = lastMatch?.players.find((q) => q.id === e.playerId);
          label(e.kind === 'shock' ? '⚡ 감전!' : '⚡ 마비!', e.x, e.y, (p?.z ?? 0) + 230, '#7FF4FF', 1.1, 34);
        }
        if (e.type === 'pad') addEffect('ring', { x: e.x, y: e.y, color: '#5FEFFF', h: e.h ?? 0 });
        // 피해 숫자: 맞은 사람 머리 위에 0.7초(보통 하얀색, 헤드샷 빨간색). 연달아 맞으면 옆으로 조금씩 비켜 뜬다
        if (e.type === 'hit') {
          const v = lastMatch?.players.find((q) => q.id === e.victimId);
          const foot = (v?.z ?? 0) + (currentStage === 'road' ? CAR_ROOF : 0), top = v?.plane ? PLANE_Y + 90 + (v.z ?? 0) : v?.flier ? foot + 260 : foot + 205 * (v?.tall ?? 1);
          addEffect('spark', { x: e.x, y: e.y, h: v && !v.plane ? foot + (e.headshot ? 150 : 90) : h, color: e.headshot ? '#FF6A5A' : undefined });
          damageSide = (damageSide + 1) % 5;
          label(`${e.damage}`, v?.x ?? e.x, v?.y ?? e.y, top, e.headshot ? '#FF3B30' : '#FFFFFF', DAMAGE_LABEL_TIME, e.headshot ? 42 : 34, (damageSide - 2) * 16);
        }
        // 카타나 반사: 칼에 부딪힌 자리에 불꽃
        if (e.type === 'reflect') {
          viewmodel.parry(e.playerId);
          const a = actors.get(e.playerId); if (a) a.parry = { t: 0.18, side: e.side };
          for (let i = 0; i < 3; i++) addEffect('spark', { x: e.x + (Math.random() - 0.5) * 30, y: e.y + (Math.random() - 0.5) * 30, h: e.h + (Math.random() - 0.5) * 40, size: 46, color: '#FFE9A8' });
          addEffect('ring', { x: e.x, y: e.y, h: e.h, color: '#FFE9A8', size: 0.35 });
        }
        if (e.type === 'frozen') label('❄ 얼어붙음!', e.x, e.y, (lastMatch?.players.find((q) => q.id === e.playerId)?.z ?? 0) + 240, '#9FE4FF', 1.1, 32);
        if (e.type === 'grapple') { addEffect('spark', { x: e.x, y: e.y, h: e.h, size: 60, color: '#FFD27A' }); }
        if (e.type === 'lunge') { const q = lastMatch?.players.find((v) => v.id === e.playerId); addEffect('ring', { x: e.x, y: e.y, h: q?.z ?? 0, color: '#DDE6F2' }); }
        // 막힌 탄: 구조물·바닥·천장에 닿은 높이에서 불꽃(높이가 없으면 총 높이)
        const road = currentStage === 'road' ? CAR_ROOF : 0;
        if (e.type === 'block') addEffect('spark', { x: e.x, y: e.y, h: e.h !== undefined ? e.h + road : h, size: 34 });
        if (e.type === 'bounce') addEffect('spark', { x: e.x, y: e.y, h: e.h !== undefined ? e.h + road : (currentStage === 'sky' ? PLANE_Y : GUN_Y), size: 46, color: '#5FEFFF' });
        if (e.type === 'cover-break' || e.type === 'ceiling-break') addEffect('debris', { x: e.x, y: e.y, h: e.type === 'ceiling-break' ? (lastMatch?.ceiling ?? 280) - 40 : 0 });
        if (e.type === 'laser') addEffect('beam', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, h1: 180, h2: 0 });
        if (e.type === 'megalaser') addEffect('beam', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, width: 22, color: '#FF3B6B', life: 0.6 });
        if (e.type === 'dodge') label('MISS', e.x + 40, e.y, h + 90, '#C9CED6');
        if (e.type === 'kick') { addEffect('spark', { x: e.x, y: e.y, h: 100, size: 160 }); label('퍽!', e.x, e.y, 200, '#D9443A', 0.6, 60); }
        if (e.type === 'land') addEffect('ring', { x: e.x, y: e.y });
        if (e.type === 'splash') addEffect('splash', { x: e.x, y: e.y });
        if (e.type === 'bump') addEffect('ring', { x: e.x, y: DRIVE_Y, color: '#5E6672' });
        if (e.type === 'drift') addEffect('ring', { x: e.x, y: DRIVE_Y, color: '#FFFFFF' });
      }
    },
    reset() {
      viewmodel.reset();
      for (const l of muzzleLights) l.intensity = 0;
      for (const fx of effects) scene.remove(fx.obj);
      effects = [];
      labels.length = 0;
      for (const m of shots.values()) scene.remove(m);
      shots.clear();
      for (const g of covers.values()) scene.remove(g);
      covers.clear();
      camState.ready = false;
    },
    /**
     * 한 프레임 그리기. viewIds: 1인칭으로 볼 사람 플레이어 id(1~2명). 돌려주는 값: 화면 칸마다
     * { id, rect(1600×1000 HUD 좌표), cinematic, tags(이름표: 플레이어·화면 좌표), labels(떠오르는 글자) }.
     */
    draw(match, inputs, dt, time, reducedMotion, viewIds) {
      watchPace();
      lastMatch = match;
      frameTime = time;
      frameDt = match.phase === 'paused' ? 0 : dt;
      const cut = match.cutscene;
      currentStage = match.story?.stage ?? null;
      // 옥상 연출을 쓰는 맵(연속 플레이 옥상류)은 맵 모양대로: 고공 요새·넓은 옥상·구름 위 하얀 섬
      const roofEnv = match.map === 'fortress' ? 'fortress' : match.map === 'cloud' ? 'cloud' : match.map === 'wide' ? 'field' : match.map in STAGE_BUILDERS ? match.map : null;
      const key = !match.story ? (roofEnv ?? (match.wide ? 'field' : 'arena'))
        : cut?.kind === 'drive' && !cut.switched ? 'drive'
        : cut?.kind === 'lightning' && !cut.switched ? (cut.scene === 'roof' ? 'rooftop' : 'corridor')
        // 스토리 1스테이지 옥상은 고공 요새(넓은 맵)
        : match.story.stage === 'rooftop' && roofEnv ? roofEnv
        : match.story.stage;
      setEnv(key, match);
      env.update(match, time, reducedMotion, dt);
      if (match.phase !== 'paused') updateEffects(dt);

      const seen = new Set();
      let views;
      // 장면이 바뀌면(컷씬 종류·킬캠) 카메라를 새 자리로 바로 옮긴다
      const sceneKey = cut ? `${cut.kind}:${cut.switched ?? ''}` : match.killcam ? 'killcam' : match.victory ? 'victory' : 'fps';
      if (sceneKey !== lastScene) { camState.ready = false; lastScene = sceneKey; }
      if (cut) {
        // 컷씬: 플레이어는 숨기고 장면 배우만(대교 가는 길·킬캠은 아래)
        const target = stageCutscene(match, cut, time, reducedMotion, seen);
        if (Array.isArray(target)) {
          views = target.map((t, i) => ({ id: t.id, target: t, rect: target.length > 1 ? { x: i * 800, y: 0, w: 800, h: 1000 } : { x: 0, y: 0, w: 1600, h: 1000 } }));
        } else {
          views = [{ id: null, target, rect: { x: 0, y: 0, w: 1600, h: 1000 } }];
        }
        if (cut.kind === 'stairs' && cut.switched === false) placeStoryCraft(match.story, time);
      } else {
        for (const id of placePlayers(match, time, reducedMotion)) seen.add(id);
        placeStoryCraft(match.story, time);
        placeJet(match.jet, time, reducedMotion);
        placeRanked(match, time, reducedMotion);
        if (match.killcam) {
          views = [{ id: null, target: killcamShot(match, match.killcam), rect: { x: 0, y: 0, w: 1600, h: 1000 } }];
        } else if (match.victory && match.players.some((p) => p.id === match.victory.id)) {
          views = [{ id: null, target: victoryShot(match, time, reducedMotion), rect: { x: 0, y: 0, w: 1600, h: 1000 } }];
        } else {
          const ids = viewIds.length ? viewIds : [match.players[0]?.id];
          const rects = viewRects(ids.length);
          views = ids.map((id, i) => ({ id, rect: rects[i] }));
        }
        // 존슨 요원의 빨간 조준선
        const lines = match.story?.sniper?.lines;
        if (lines) {
          lines.angles.forEach((a, i) => {
            const m = prop(`sniper-line:${i}`, () => new THREE.Mesh(new THREE.BoxGeometry(1, 2, 2), M.mat('#FF2A2A', { basic: true, transparent: true, opacity: 0.8 })));
            m.scale.x = 2400;
            m.position.set(lines.x + Math.cos(a) * 1200, GUN_Y, lines.y + Math.sin(a) * 1200);
            m.rotation.set(0, -a, 0);
            m.material.opacity = reducedMotion ? 0.8 : 0.5 + 0.4 * Math.abs(Math.sin(time * 18));
          });
        }
      }
      if (!cut) placeShots(match, reducedMotion);
      else for (const [id, m] of shots) { scene.remove(m); shots.delete(id); }
      placeAimLines(match);
      placeShields(match);
      if (!cut) { placeAbilities(match, time); placeGadgets(match, time); }
      placeCovers(cut?.kind === 'drive' && !cut.switched ? { covers: [] } : match, time);
      placeHighs(cut?.kind === 'drive' && !cut.switched ? { highs: [] } : match);
      placePads(cut?.kind === 'drive' && !cut.switched ? { pads: [] } : match, time, reducedMotion);
      hideUnused(seen);
      hideUnusedProps();

      const out = [];
      for (const [i, v] of views.entries()) {
        const cam = v.target ? cine : cameras[i] ?? cameras[0];
        const viewer = !v.target ? match.players.find((p) => p.id === v.id) : null;
        if (v.target) {
          if (views.length > 1) {
            cam.position.copy(v.target.pos);
            cam.lookAt(v.target.look);
          } else {
            cinematic(v.target, dt, reducedMotion);
          }
        } else if (viewer) {
          firstPerson(cam, viewer, match, time, reducedMotion, dt);
          camState.ready = false;
        }
        camState.center = { x: cam.position.x, z: cam.position.z };
        const px = (v.rect.x / 1600) * cssW, pw = (v.rect.w / 1600) * cssW, ph = (v.rect.h / 1000) * cssH;
        const py = cssH - (v.rect.y / 1000) * cssH - ph; // WebGL은 아래가 0
        cam.aspect = pw / ph;
        // 회피(돌진) 중에는 시야를 살짝 넓혀 빠르게 튀어 나가는 느낌(동작 줄이기면 생략)
        const kickTo = viewer?.evade && !reducedMotion ? 1 : 0;
        const kick = (evadeKick.get(v.id) ?? 0) + (kickTo - (evadeKick.get(v.id) ?? 0)) * Math.min(1, dt * 20);
        evadeKick.set(v.id, kick);
        // 줌인: 조준키를 누르고 있는 동안 zoom배로 확대(시야각을 좁힘). 저격총 스코프처럼 크게 확대하면 손에 든 총은 숨긴다
        const zoomTo = scopedZoom(viewer, v.target);
        const zoom = (scopeZoom.get(v.id) ?? 1) + (zoomTo - (scopeZoom.get(v.id) ?? 1)) * Math.min(1, dt * (reducedMotion ? 60 : 14));
        scopeZoom.set(v.id, zoom);
        cam.fov = v.target ? 58 : (2 * Math.atan(Math.tan(((FOV + kick * 9) * Math.PI) / 360) / zoom) * 180) / Math.PI;
        cam.updateProjectionMatrix();
        // 내 몸(판·비행기)은 내 화면에서 숨긴다(쓰러지면 내려다보는 내 몸은 보인다)
        // 3인칭(강습 건쉽)이면 내 건쉽은 보인다
        const own = viewer?.alive && !viewer.flier && !viewer.ride && actors.get(viewer.id);
        const ownVisible = own ? [own.figure?.visible, own.model?.visible, own.held?.visible] : null;
        if (own) { hideFigure(own); if (own.model) own.model.visible = false; if (own.thing) own.thing.visible = false; }
        // 카메라 바로 앞의 캐릭터(옆에 붙어 선 동료 등)는 화면을 가리지 않게 흐리게
        const faded = [];
        for (const a of actors.values()) {
          if (v.target || !a.figure?.visible) continue;
          const { root, material } = a.figure;
          const d = Math.hypot(root.position.x - cam.position.x, root.position.z - cam.position.z);
          if (d > 120 || Math.abs(cam.position.y - root.position.y - 100) > 260) continue;
          if (a.figure.kind) { // 좀비·AI 플레이어: 눈앞에 붙으면 몸속이 비치지 않게 통째로 숨긴다
            if (d > 66) continue;
            faded.push([a, material.opacity, material.transparent, a.held?.visible]);
            material.transparent = true; material.opacity = 0;
            continue;
          }
          faded.push([a, material.opacity, material.transparent, a.held?.visible]);
          material.transparent = true;
          material.opacity *= Math.max(0.1, (d - 50) / 70);
          if (a.held) a.held.visible = false;
        }
        // 내가 쏜 총구 불꽃은 내 화면에서 숨긴다(손에 든 3D 총이 번쩍인다)
        const ownFx = viewer ? effects.filter((fx) => fx.owner === viewer.id && fx.obj.visible) : [];
        for (const fx of ownFx) fx.obj.visible = false;
        followShadow(cam);
        renderer.setViewport(px, py, pw, ph);
        renderer.setScissor(px, py, pw, ph);
        showAimLinesFor(v.target ? null : viewer?.id ?? null);
        const ownShield = viewer && !v.target ? shieldMeshes.get(viewer.id) : null;
        const ownShieldOn = ownShield?.visible;
        if (ownShield) ownShield.visible = false;
        const ownIce = viewer && !v.target ? props.get(`ice:${viewer.id}`) : null, ownIceOn = ownIce?.visible;
        if (ownIce) ownIce.visible = false;
        renderer.render(scene, cam);
        if (ownIce) ownIce.visible = ownIceOn;
        if (ownShield) ownShield.visible = ownShieldOn;
        if (own?.thing) own.thing.visible = true;
        for (const fx of ownFx) fx.obj.visible = true;
        // 손에 든 총(3D): 장착한 무기 모양 그대로, 쌍권총·석궁은 양손에 하나씩
        const holding = viewer?.unarmed ? heldItem(viewer) : null; // 도시에서 손에 든 물건
        if (viewer?.alive && !viewer.plane && !viewer.flier && !viewer.ride && (!viewer.unarmed || holding) && !v.target && zoom < SCOPE_ZOOM - 0.6) {
          const smoke = viewmodel.render(renderer, holding ? { ...viewer, weapon: `item:${holding}` } : viewer, pw / ph, {
            time, dt, reducedMotion, paused: match.phase === 'paused',
            moving: Math.hypot(viewer.x - viewer.previousX, viewer.y - (viewer.previousY ?? viewer.y)) > 0.5,
            lights: { hemi, sun },
          });
          if (smoke.length && !reducedMotion) ownSmoke(cam, smoke, viewer);
        }
        if (own) { if (own.figure) own.figure.visible = !!ownVisible[0]; if (own.model) own.model.visible = !!ownVisible[1]; if (own.held) own.held.visible = !!ownVisible[2]; }
        for (const [a, opacity, transparent, held] of faded) { a.figure.material.opacity = opacity; a.figure.material.transparent = transparent; if (a.held) a.held.visible = held; }
        // HUD용 이름표·떠오르는 글자 위치
        const tags = [];
        if (!cut) {
          for (const p of match.players) {
            if (viewer && p.id === viewer.id) continue;
            if (p.zombie && (!p.alive || p.rising > 0)) continue;
            if (p.entering && p.entering.t < 0) continue;
            const a = actors.get(p.id);
            if (!a || !(a.figure?.visible || a.model?.visible)) continue;
            const top = a.model?.visible ? (p.flier ? (p.z ?? 0) + GUNSHIP_LIFT + 160 : p.characterId === 'deathstar' ? 360 : PLANE_Y + 70 + (p.z ?? 0)) : a.figure.top;
            const s = project(cam, v.rect, p.x, top + 16, p.y);
            if (!s) continue;
            const dist = cam.position.distanceTo(tmp.set(p.x, top, p.y));
            tags.push({ player: p, x: s.x, y: s.y, dist });
          }
        }
        const words = [];
        for (const l of labels) {
          const s = project(cam, v.rect, l.x, l.h + (reducedMotion ? 0 : l.age * 60), l.y);
          if (s) words.push({ ...l, sx: s.x + l.dx, sy: s.y });
        }
        // 처치 컷씬의 말풍선(무전·도발): 쓰러진 요원 머리 위
        let bubble = null;
        const k = match.killcam;
        if (k?.shot.bubble && v.target) {
          const stageH = match.story?.stage === 'road' ? CAR_ROOF : 0;
          const s = project(cam, v.rect, k.victim.x, stageH + 70, k.victim.y);
          if (s) bubble = { text: k.shot.bubble, x: s.x, y: s.y };
        }
        // 3인칭(강습 건쉽): 크로스헤어는 화면 가운데가 아니라 캐논 탄이 모이는 조준점 자리
        const gl = viewer?.flier && !v.target ? aimLines.get(viewer.id) : null;
        const crosshair = gl?.live && gl.end ? project(cam, v.rect, gl.end.x, gl.end.h, gl.end.y) : null;
        out.push({ id: v.id, rect: v.rect, cinematic: !!v.target, viewer, tags, labels: words, bubble, cameraYaw: viewer?.aim ?? 0, crosshair });
      }
      return out;
    },
  };
}

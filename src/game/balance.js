import { WEAPONS, CHARACTERS, JET, TANK, SHIP, DRIVE, COVER, RULES, TURRET, SKY, KATA, PRIMARY_IDS, SECONDARY_IDS } from './config.js';

/**
 * 밸런스 메뉴에서 조정하는 수치 목록. 값은 config.js의 객체(WEAPONS·CHARACTERS·JET·COVER·RULES)를 그 자리에서 바꾸므로
 * 게임 로직은 따로 알 필요 없이 다음 경기(또는 다음 발사)부터 새 값을 쓴다.
 * id는 저장·복사용 경로('weapons.rifle.damage'), path는 ROOT에서 값까지의 키 목록이다.
 */
const ROOT = {
  rules: RULES,
  characters: Object.fromEntries(CHARACTERS.map((c) => [c.id, c])),
  weapons: WEAPONS,
  cover: COVER,
  jet: JET,
  tank: TANK,
  ship: SHIP,
  drive: DRIVE,
  turret: TURRET,
  kata: KATA,
  sky: SKY,
};

const SEC = '초';
function param(group, label, path, { min = 0, max, step = 1, unit = '' } = {}) {
  return { id: path.join('.'), group, label, path, min, max, step, unit };
}

const hp = (id, name) => [
  param(name, '체력', ['characters', id, 'maxHp'], { min: 1, max: 20000, step: 10 }),
  ...(CHARACTERS.find((c) => c.id === id).bonusDamage !== undefined
    ? [param(name, '추가 피해(맞힐 때마다)', ['characters', id, 'bonusDamage'], { max: 200 })] : []),
  param(name, '히트 박스 반지름', ['characters', id, 'radius'], { min: 5, max: 150, step: 1 }),
  param(name, '이동 속도(초당)', ['characters', id, 'speed'], { min: 20, max: 8000, step: 10 }),
];
const gun = (id, extra = []) => [
  param(WEAPONS[id].name, WEAPONS[id].dash ? '돌진 피해' : WEAPONS[id].pellets ? '총알 1개 피해' : '한 발 피해',
    ['weapons', id, 'damage'], { max: 1000, step: 1 }),
  param(WEAPONS[id].name, WEAPONS[id].trigger === 'release' ? '쿨타임' : '발사 간격', ['weapons', id, 'interval'],
    { min: 0.02, max: 30, step: 0.01, unit: SEC }),
  ...(WEAPONS[id].speed && !WEAPONS[id].hitscan ? [param(WEAPONS[id].name, '탄속(초당)', ['weapons', id, 'speed'], { min: 50, max: 30000, step: 10 })] : []),
  // 장전: 탄창에 든 총알 수(0이면 무제한)와 탄창을 갈아 끼우는 시간
  ...(WEAPONS[id].mag !== undefined ? [
    param(WEAPONS[id].name, '장탄 수(0이면 무제한)', ['weapons', id, 'mag'], { max: 999, step: 1 }),
    ...(WEAPONS[id].reload !== undefined ? [param(WEAPONS[id].name, '장전 시간', ['weapons', id, 'reload'], { min: 0.1, max: 30, step: 0.1, unit: SEC })] : []),
  ] : []),
  ...(WEAPONS[id].total !== undefined ? [param(WEAPONS[id].name, '한 판 총알 수', ['weapons', id, 'total'], { min: 1, max: 9999, step: 1 })] : []),
  ...extra.map(([label, key, opts]) => param(WEAPONS[id].name, label, ['weapons', id, ...key], opts)),
];

export const SECTIONS = [
  { title: '캐릭터', params: CHARACTERS.flatMap((c) => hp(c.id, c.name)) },
  {
    title: '주무기',
    params: [
      ...gun('rifle'),
      ...gun('pistol'),
      ...gun('dual', [['점사 수', ['burst'], { min: 1, max: 10 }], ['점사 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }]]),
      ...gun('rpg', [
        ['폭발 피해', ['splash', 'damage'], { max: 1000 }],
        ['폭발 반경', ['splash', 'radius'], { max: 800, step: 5 }],
      ]),
      ...gun('sniper', [['스코프 확대 배율', ['zoom'], { min: 1, max: 12, step: 0.5 }]]),
      param('즉사기', '피해(9999면 즉사)', ['weapons', 'instakill', 'damage'], { max: 9999, step: 1 }),
      param('즉사기', '유도 각도(도, 180이면 무조건 명중)', ['weapons', 'instakill', 'homing'], { max: 180, step: 1 }),
      param('즉사기', '사용 가능 시각(전투 시작 후)', ['weapons', 'instakill', 'readyAfter'], { max: 600, step: 1, unit: SEC }),
      param('즉사기', '쿨타임(쏜 뒤 다시 쓸 때까지)', ['weapons', 'instakill', 'interval'], { min: 0.5, max: 600, step: 0.5, unit: SEC }),
      ...gun('crossbow'),
      ...gun('flamethrower', [
        ['불꽃이 날아가는 시간(사거리)', ['flame', 'life'], { min: 0.05, max: 3, step: 0.05, unit: SEC }],
        ['흩어지는 각도(도)', ['flame', 'spread'], { max: 90, step: 1 }],
      ]),
      ...gun('burstrifle', [['점사 수', ['burst'], { min: 1, max: 10 }], ['점사 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }],
        ['가까울 때 피해 배율', ['falloff', 'min'], { max: 5, step: 0.05 }], ['멀 때 피해 배율', ['falloff', 'max'], { max: 10, step: 0.05 }]]),
      ...gun('gatling', [
        ['가득 충전까지(꾹 누르는 시간)', ['charge', 'max'], { min: 0.1, max: 10, step: 0.05, unit: SEC }],
        ['가득 충전하면 쏟아내는 발 수', ['charge', 'rounds'], { min: 1, max: 500 }],
      ]),
      ...gun('ak47'),
      ...gun('throwknives', [
        ['한 번에 던지는 단검 수', ['burst'], { min: 1, max: 10 }],
        ['단검 사이 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }],
        ['날아가는 시간(사거리)', ['life'], { min: 0.1, max: 5, step: 0.05, unit: SEC }],
      ]),
      ...gun('bayonet', [
        ['칼 휘두르는 간격', ['slash', 'interval'], { min: 0.03, max: 5, step: 0.01, unit: SEC }],
        ['돌진 속도(초당)', ['lunge', 'speed'], { min: 200, max: 8000, step: 50 }],
        ['돌진 쿨타임', ['lunge', 'cooldown'], { min: 0.1, max: 30, step: 0.1, unit: SEC }],
      ]),
      param('총검', '베는 거리', ['weapons', 'bayonet', 'slash', 'range'], { min: 30, max: 1000, step: 5 }),
      param('총검', '베는 부채꼴 각도(도)', ['weapons', 'bayonet', 'slash', 'arc'], { min: 10, max: 360, step: 5 }),
      ...gun('pumpshotgun', [
        ['총알 개수', ['pellets'], { min: 1, max: 30 }],
        ['그중 조준점에 맞는 총알', ['exact'], { max: 30, step: 1 }],
        ['부채꼴 각도(도)', ['spread'], { max: 180, step: 1 }],
      ]),
      ...gun('wildcat', [
        ['수동 장전 뒤 피해가 느는 시간', ['rage', 'time'], { max: 30, step: 0.1, unit: SEC }],
        ['수동 장전 뒤 느는 피해(0.3이면 30%)', ['rage', 'bonus'], { max: 5, step: 0.05 }],
      ]),
      ...gun('lmg'),
      ...gun('dmr'),
      ...gun('revolver'),
      ...gun('machinepistol'),
      ...gun('energyrifle', [['튕기는 횟수', ['bounces'], { max: 20, step: 1 }]]),
      ...gun('energydual'),
      ...gun('frostburst', [
        ['점사 수', ['burst'], { min: 1, max: 10 }],
        ['느려지는 배율', ['slow', 'factor'], { min: 0, max: 1, step: 0.05 }],
        ['느려지는 시간', ['slow', 'time'], { max: 10, step: 0.1, unit: SEC }],
        ['얼음광선에 못 움직이는 시간', ['beam', 'freeze'], { max: 10, step: 0.1, unit: SEC }],
        ['얼음광선 쿨타임', ['beam', 'cooldown'], { min: 0.5, max: 60, step: 0.5, unit: SEC }],
      ]),
      ...gun('twinkatana', [
        ['검기 폭(명중 반지름)', ['wave', 'radius'], { min: 5, max: 300, step: 1 }],
        ['한 번에 날리는 검기 수', ['burst'], { min: 1, max: 10 }],
        ['검기 사이 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }],
        ['날아가는 시간(사거리)', ['life'], { min: 0.1, max: 5, step: 0.05, unit: SEC }],
      ]),
      ...['baekya', 'seomgwang'].flatMap((id) => gun(id, [
        ['하늘 레이저 피해', ['lightStrike', 'damage'], { max: 1000 }],
        ['레이저가 내리꽂히기까지', ['lightStrike', 'delay'], { max: 5, step: 0.05, unit: SEC }],
        ['마법진 반경', ['lightStrike', 'radius'], { min: 5, max: 600, step: 5 }],
      ])),
    ],
  },
  {
    title: '드론 무기 · 보조무기 · 아이템',
    params: [
      ...gun('laser', [
        ['점사 수', ['burst'], { min: 1, max: 10 }],
        ['점사 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }],
        ['배터리(발)', ['battery', 'shots'], { min: 1, max: 500 }],
        ['완충 대기', ['battery', 'recharge'], { max: 30, step: 0.1, unit: SEC }],
      ]),
      ...gun('smg', [
        ['한 발마다 위로 튀는 반동(라디안)', ['recoil', 'kick'], { max: 0.2, step: 0.001 }],
        ['최대 반동(라디안)', ['recoil', 'max'], { max: 1.2, step: 0.01 }],
      ]),
      ...gun('uzi'),
      ...gun('spray', [['점사 수', ['burst'], { min: 1, max: 10 }], ['점사 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }]]),
      param('그래플러', '쿨타임', ['weapons', 'grappler', 'interval'], { min: 0.1, max: 60, step: 0.1, unit: SEC }),
      param('그래플러', '줄 길이', ['weapons', 'grappler', 'grapple', 'range'], { min: 200, max: 8000, step: 50 }),
      param('그래플러', '끌려가는 속도(초당)', ['weapons', 'grappler', 'grapple', 'speed'], { min: 500, max: 9000, step: 50 }),
      ...gun('dagger', [['돌진 속도(초당)', ['dash', 'speed'], { min: 200, max: 8000, step: 50 }]]),
      ...gun('shotgun', [
        ['총알 개수', ['pellets'], { min: 1, max: 30 }],
        ['부채꼴 각도(도)', ['spread'], { max: 180, step: 1 }],
      ]),
      ...gun('grenadelauncher', [
        ['한 번에 쏘는 유탄 수', ['burst'], { min: 1, max: 10 }],
        ['유탄 사이 간격', ['burstGap'], { min: 0.02, max: 2, step: 0.01, unit: SEC }],
        ['폭발 피해', ['splash', 'damage'], { max: 1000 }],
        ['폭발 반경', ['splash', 'radius'], { max: 800, step: 5 }],
      ]),
      ...gun('firebomb', [
        ['폭발 피해', ['splash', 'damage'], { max: 1000 }],
        ['폭발 반경', ['splash', 'radius'], { max: 800, step: 5 }],
        ['불길 반경', ['fire', 'radius'], { min: 10, max: 5000, step: 5 }],
        ['불길이 남는 시간', ['fire', 'life'], { min: 0.5, max: 30, step: 0.5, unit: SEC }],
        ['불길 초당 피해', ['fire', 'dps'], { max: 500 }],
        ['날아가는 거리', ['range'], { min: 50, max: 3000, step: 10 }],
      ]),
      ...gun('katana', [
        ['베는 거리', ['slash', 'range'], { min: 30, max: 1000, step: 5 }],
        ['베는 부채꼴 각도(도)', ['slash', 'arc'], { min: 10, max: 360, step: 5 }],
        ['반사 시간', ['reflect', 'time'], { min: 0.1, max: 10, step: 0.1, unit: SEC }],
        ['반사 쿨타임', ['reflect', 'cooldown'], { min: 0.1, max: 60, step: 0.1, unit: SEC }],
      ]),
      param('폭동 진압 방패', '다시 쓰기까지', ['weapons', 'riotshield', 'interval'], { min: 0.05, max: 120, step: 0.5, unit: SEC }),
      param('폭동 진압 방패', '막는 피해', ['weapons', 'riotshield', 'shield', 'hp'], { min: 1, max: 10000, step: 10 }),
      param('폭동 진압 방패', '세워 두는 시간', ['weapons', 'riotshield', 'shield', 'time'], { min: 0.5, max: 60, step: 0.5, unit: SEC }),
      param('폭동 진압 방패', '막는 앞쪽 각도(도)', ['weapons', 'riotshield', 'shield', 'arc'], { min: 10, max: 360, step: 5 }),
      param('섬광탄 권총', '다시 쓰기까지', ['weapons', 'flaregun', 'interval'], { min: 0.05, max: 120, step: 0.5, unit: SEC }),
      param('섬광탄 권총', '날아가는 거리', ['weapons', 'flaregun', 'range'], { min: 50, max: 3000, step: 10 }),
      param('섬광탄 권총', '섬광 반경', ['weapons', 'flaregun', 'flash', 'radius'], { min: 10, max: 6000, step: 5 }),
      param('섬광탄 권총', '최대 눈이 머는 시간', ['weapons', 'flaregun', 'flash', 'blind'], { max: 30, step: 0.1, unit: SEC }),
      param('연막탄', '날아가는 거리', ['weapons', 'smokebomb', 'range'], { min: 50, max: 3000, step: 10 }),
      param('연막탄', '연기 반경', ['weapons', 'smokebomb', 'smoke', 'radius'], { min: 50, max: 3000, step: 10 }),
      param('연막탄', '연기가 남는 시간', ['weapons', 'smokebomb', 'smoke', 'life'], { min: 1, max: 60, step: 0.5, unit: SEC }),
      param('터렛', '체력', ['weapons', 'turret', 'turret', 'hp'], { min: 1, max: 10000, step: 10 }),
      param('터렛', '한 발 피해', ['weapons', 'turretshot', 'damage'], { max: 1000, step: 1 }),
      param('터렛', '사거리', ['weapons', 'turret', 'turret', 'range'], { min: 100, max: 6000, step: 50 }),
      param('터렛', '발사 간격', ['weapons', 'turret', 'turret', 'interval'], { min: 0.03, max: 5, step: 0.01, unit: SEC }),
      param('터렛', '한 판에 세우는 수', ['weapons', 'turret', 'total'], { min: 1, max: 20, step: 1 }),
      ...gun('spear', [
        ['찌르는 횟수', ['burst'], { min: 1, max: 10 }],
        ['찌르는 거리', ['thrust', 'range'], { min: 30, max: 1500, step: 10 }],
      ]),
      param('창', '던진 창 피해', ['weapons', 'spearthrow', 'damage'], { max: 1000, step: 1 }),
      param('창', '던진 창 속도(초당)', ['weapons', 'spearthrow', 'speed'], { min: 50, max: 5000, step: 10 }),
      param('전기충격기 발사기', '다시 쓰기까지', ['weapons', 'stunlauncher', 'interval'], { min: 0.05, max: 120, step: 0.5, unit: SEC }),
      param('전기충격기 발사기', '날아가는 거리', ['weapons', 'stunlauncher', 'range'], { min: 50, max: 3000, step: 10 }),
      param('전기충격기 발사기', '전기가 퍼지는 반경', ['weapons', 'stunlauncher', 'field', 'radius'], { min: 10, max: 3000, step: 5 }),
      param('전기충격기 발사기', '못 움직이는 시간', ['weapons', 'stunlauncher', 'field', 'freeze'], { max: 30, step: 0.5, unit: SEC }),
      param('수류탄', '쿨타임', ['weapons', 'grenade', 'interval'], { min: 0.5, max: 120, step: 0.5, unit: SEC }),
      param('수류탄', '던지는 속도(초당)', ['weapons', 'grenade', 'speed'], { min: 50, max: 3000, step: 10 }),
      param('수류탄', '폭발 피해', ['weapons', 'grenade', 'splash', 'damage'], { max: 1000 }),
      param('수류탄', '폭발 반경', ['weapons', 'grenade', 'splash', 'radius'], { max: 800, step: 5 }),
    ],
  },
  {
    // 스토리 모드 3스테이지 하늘: 라이트닝(우리 편)과 건쉽·데스스타(ISB). 건쉽·데스스타의 체력·히트박스는 스토리 설정의 웨이브 칸에서.
    title: '공중전(스토리 3스테이지 하늘)',
    params: [
      ...gun('lightning', [
        ['나란히 쏘는 발 수', ['arrows'], { min: 1, max: 6 }],
        ['나란한 탄 간격', ['arrowGap'], { max: 120, step: 1 }],
      ]),
      param('과냉각(보조무기)', '켜져 있는 시간', ['weapons', 'overcool', 'boost', 'active'], { min: 0.5, max: 30, step: 0.5, unit: SEC }),
      param('과냉각(보조무기)', '연사 간격 배율(작을수록 빠름)', ['weapons', 'overcool', 'boost', 'rate'], { min: 0.05, max: 1, step: 0.05 }),
      param('과냉각(보조무기)', '켜져 있을 때 주무기 한 발 피해', ['weapons', 'overcool', 'boost', 'damage'], { max: 1000 }),
      param('과냉각(보조무기)', '쿨타임', ['weapons', 'overcool', 'interval'], { min: 0.5, max: 120, step: 0.5, unit: SEC }),
      param('미사일(아이템)', '직격 피해', ['weapons', 'missile', 'damage'], { max: 1000 }),
      param('미사일(아이템)', '쿨타임', ['weapons', 'missile', 'interval'], { min: 0.5, max: 120, step: 0.5, unit: SEC }),
      param('미사일(아이템)', '속도(초당)', ['weapons', 'missile', 'speed'], { min: 50, max: 3000, step: 10 }),
      param('미사일(아이템)', '폭발 피해', ['weapons', 'missile', 'splash', 'damage'], { max: 1000 }),
      param('미사일(아이템)', '폭발 반경', ['weapons', 'missile', 'splash', 'radius'], { max: 800, step: 5 }),
      ...gun('gunship', [['점사 수', ['burst'], { min: 1, max: 10 }], ['점사 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }]]),
      ...gun('flak', [['총알 개수', ['pellets'], { min: 1, max: 20 }], ['부채꼴 각도(도)', ['spread'], { max: 180, step: 1 }]]),
      ...gun('dsmissile', [
        ['한 번에 쏘는 미사일 수', ['volley', 'count'], { min: 1, max: 9 }],
        ['미사일 사이 각도(도)', ['volley', 'spread'], { max: 90, step: 1 }],
        ['폭발 피해', ['splash', 'damage'], { max: 1000 }],
        ['폭발 반경', ['splash', 'radius'], { max: 800, step: 5 }],
      ]),
      param('공중전 공통', '라이트닝 이동 속도 배율', ['sky', 'planeSpeed'], { min: 0.3, max: 4, step: 0.05 }),
      param('공중전 공통', '건쉽이 날아 들어오는 시간', ['sky', 'enemyFlyIn'], { min: 0.2, max: 10, step: 0.1, unit: SEC }),
      param('공중전 공통', '데스스타 첫 미사일까지', ['sky', 'dsFirstVolley'], { max: 30, step: 0.5, unit: SEC }),
    ],
  },
  {
    title: '도로(스토리 4스테이지) · 탱크 · 윌슨 요원',
    params: [
      ...gun('dualrpg', [
        ['점사 수', ['burst'], { min: 1, max: 10 }],
        ['점사 간격', ['burstGap'], { min: 0.02, max: 1, step: 0.01, unit: SEC }],
        ['폭발 피해', ['splash', 'damage'], { max: 1000 }],
        ['폭발 반경', ['splash', 'radius'], { max: 800, step: 5 }],
      ]),
      param('탱크', '달리는 속도(초당)', ['tank', 'speed'], { min: 20, max: 1500, step: 10 }),
      param('탱크', '첫 등장 최소', ['tank', 'firstDelay', 0], { max: 120, step: 0.5, unit: SEC }),
      param('탱크', '첫 등장 최대', ['tank', 'firstDelay', 1], { max: 120, step: 0.5, unit: SEC }),
      param('탱크', '재등장 최소', ['tank', 'delay', 0], { max: 120, step: 0.5, unit: SEC }),
      param('탱크', '재등장 최대', ['tank', 'delay', 1], { max: 120, step: 0.5, unit: SEC }),
      param('탱크', '포탄 간격', ['tank', 'missile', 'interval'], { min: 0.1, max: 10, step: 0.1, unit: SEC }),
      param('탱크', '포탄 피해', ['tank', 'missile', 'damage'], { max: 1000 }),
      param('탱크', '포탄 속도(초당)', ['tank', 'missile', 'speed'], { min: 50, max: 3000, step: 10 }),
      param('탱크', '포탄 폭발 피해', ['tank', 'missile', 'splash', 'damage'], { max: 1000 }),
      param('탱크', '포탄 폭발 반경', ['tank', 'missile', 'splash', 'radius'], { max: 800, step: 5 }),
    ],
  },
  {
    title: '대교(스토리 5스테이지) · 대교 가는 길 · 배 · 존슨 요원',
    params: [
      param('대교 가는 길', '달리는 시간(대교까지)', ['drive', 'time'], { min: 3, max: 120, step: 1, unit: SEC }),
      param('대교 가는 길', '달리는 속도(초당)', ['drive', 'speed'], { min: 100, max: 3000, step: 10 }),
      param('대교 가는 길', '핸들 속도(초당)', ['drive', 'steer'], { min: 50, max: 3000, step: 10 }),
      param('대교 가는 길', '구멍 피해', ['drive', 'damage'], { max: 1000 }),
      param('대교 가는 길', '구멍 수(길 1000마다)', ['drive', 'holes'], { max: 3, step: 0.1 }),
      param('대교 가는 길', '눈더미 수(길 1000마다)', ['drive', 'drifts'], { max: 3, step: 0.1 }),
      param('대교 가는 길', '부딪힌 뒤 무적', ['drive', 'safe'], { max: 5, step: 0.1, unit: SEC }),
      ...gun('jsniper', [
        ['한 번에 쏘는 발 수', ['volley', 'count'], { min: 1, max: 9 }],
        ['체력 절반 아래 발 수', ['volley', 'rage'], { min: 1, max: 15 }],
        ['발 사이 각도(도)', ['volley', 'spread'], { max: 45, step: 1 }],
        ['빨간 조준선이 보이는 시간', ['volley', 'aim'], { min: 0.1, max: 5, step: 0.05, unit: SEC }],
      ]),
      param('배', '지나가는 속도(초당)', ['ship', 'speed'], { min: 20, max: 1500, step: 10 }),
      param('배', '다리가 벌어지는 시간', ['ship', 'openTime'], { min: 0.2, max: 10, step: 0.1, unit: SEC }),
      param('배', '첫 등장 최소', ['ship', 'firstDelay', 0], { max: 120, step: 0.5, unit: SEC }),
      param('배', '첫 등장 최대', ['ship', 'firstDelay', 1], { max: 120, step: 0.5, unit: SEC }),
      param('배', '재등장 최소', ['ship', 'delay', 0], { max: 120, step: 0.5, unit: SEC }),
      param('배', '재등장 최대', ['ship', 'delay', 1], { max: 120, step: 0.5, unit: SEC }),
      param('배', '대포 간격', ['ship', 'missile', 'interval'], { min: 0.1, max: 10, step: 0.1, unit: SEC }),
      param('배', '대포 명중 피해', ['ship', 'missile', 'damage'], { max: 1000 }),
      param('배', '대포알 속도(초당)', ['ship', 'missile', 'speed'], { min: 50, max: 3000, step: 10 }),
      param('배', '대포 폭발 피해', ['ship', 'missile', 'splash', 'damage'], { max: 1000 }),
      param('배', '대포 폭발 반경', ['ship', 'missile', 'splash', 'radius'], { max: 800, step: 5 }),
    ],
  },
  {
    title: '건 카타',
    params: [
      param('건 카타', '버튼 누르는 시간제한', ['kata', 'warn'], { min: 0.1, max: 5, step: 0.05, unit: SEC }),
      param('건 카타', '공격 사이 간격 최소', ['kata', 'gap', 0], { min: 0, max: 10, step: 0.05, unit: SEC }),
      param('건 카타', '공격 사이 간격 최대', ['kata', 'gap', 1], { min: 0, max: 10, step: 0.05, unit: SEC }),
      param('건 카타', '못 막았을 때 깎이는 체력', ['kata', 'damage'], { max: 1000, step: 10 }),
    ],
  },
  {
    title: '엄폐물 · 전투기 · 포탑 · 공통',
    params: [
      param('엄폐물', '내구도', ['cover', 'hp'], { min: 1, max: 5000, step: 10 }),
      param('엄폐물', 'RPG 직격 배수', ['cover', 'rpgMultiplier'], { max: 10, step: 0.1 }),
      param('전투기', '비행 속도(초당)', ['jet', 'speed'], { min: 20, max: 1500, step: 10 }),
      param('전투기', '첫 등장 최소', ['jet', 'firstDelay', 0], { max: 120, step: 0.5, unit: SEC }),
      param('전투기', '첫 등장 최대', ['jet', 'firstDelay', 1], { max: 120, step: 0.5, unit: SEC }),
      param('전투기', '재등장 최소', ['jet', 'delay', 0], { max: 120, step: 0.5, unit: SEC }),
      param('전투기', '재등장 최대', ['jet', 'delay', 1], { max: 120, step: 0.5, unit: SEC }),
      param('전투기', '미사일 간격', ['jet', 'missile', 'interval'], { min: 0.1, max: 10, step: 0.1, unit: SEC }),
      param('전투기', '미사일 피해', ['jet', 'missile', 'damage'], { max: 1000 }),
      param('전투기', '미사일 속도(초당)', ['jet', 'missile', 'speed'], { min: 50, max: 3000, step: 10 }),
      param('전투기', '미사일 폭발 피해', ['jet', 'missile', 'splash', 'damage'], { max: 1000 }),
      param('전투기', '미사일 폭발 반경', ['jet', 'missile', 'splash', 'radius'], { max: 800, step: 5 }),
      param('복도 포탑(스토리)', '쏘는 시간', ['turret', 'burst'], { min: 0.5, max: 60, step: 0.5, unit: SEC }),
      param('복도 포탑(스토리)', '쉬는 시간', ['turret', 'rest'], { max: 120, step: 0.5, unit: SEC }),
      param('복도 포탑(스토리)', '발사 간격', ['turret', 'interval'], { min: 0.1, max: 10, step: 0.1, unit: SEC }),
      param('복도 포탑(스토리)', '포탄 피해', ['turret', 'damage'], { max: 1000 }),
      param('복도 포탑(스토리)', '폭발 범위 피해', ['turret', 'splash', 'damage'], { max: 1000 }),
      param('복도 포탑(스토리)', '폭발 반경', ['turret', 'splash', 'radius'], { max: 800, step: 5 }),
      param('복도 포탑(스토리)', '포탄 속도(초당)', ['turret', 'speed'], { min: 50, max: 3000, step: 10 }),
      param('공통', '무기 전환 후 대기', ['rules', 'swapTime'], { max: 5, step: 0.05, unit: SEC }),
      param('공통', '탄환 수명', ['rules', 'bulletLife'], { min: 0.2, max: 10, step: 0.1, unit: SEC }),
      param('공통', '탄퍼짐 정도(%, 0이면 탄퍼짐 없음)', ['rules', 'spreadScale'], { max: 500, step: 5, unit: '%' }),
      param('공통', '헤드샷 추가 피해(저격총은 즉사)', ['rules', 'headshotBonus'], { max: 1000 }),
    ],
  },
];
// 무기별 탄퍼짐 각도(도): 공통의 탄퍼짐 정도(%)와 곱해진다
SECTIONS.push({
  title: '탄퍼짐(무기별 흩어지는 각도)',
  params: [...PRIMARY_IDS, ...SECONDARY_IDS].filter((id) => WEAPONS[id].bloom !== undefined)
    .map((id) => param(WEAPONS[id].name, '탄퍼짐(도)', ['weapons', id, 'bloom'], { max: 90, step: 0.5 })),
});
export const PARAMS = SECTIONS.flatMap((s) => s.params);
const BY_ID = Object.fromEntries(PARAMS.map((p) => [p.id, p]));

function holder(path) {
  let obj = ROOT;
  for (const key of path.slice(0, -1)) obj = obj[key];
  return obj;
}
export function getValue(p) { return holder(p.path)[p.path.at(-1)]; }

/** 이 모듈을 처음 불러올 때(=config.js 기본값)의 값. '원래 기본값' */
const DEFAULTS = Object.fromEntries(PARAMS.map((p) => [p.id, getValue(p)]));
/** '내 기본값': 밸런스 메뉴에서 '지금 수치를 내 기본값으로 저장'한 값 { id: value }(원래 기본값과 다른 것만). 노란 표시·'모두 기본값으로'의 기준 */
let custom = {};
/** 기준이 되는 기본값: 내 기본값이 있으면 그것, 없으면 원래 기본값 */
export const defaultValue = (p) => custom[p.id] ?? DEFAULTS[p.id];
export const factoryValue = (p) => DEFAULTS[p.id];
export const isChanged = (p) => getValue(p) !== defaultValue(p);
/** 기본값(내 기본값 기준)과 다른 수치 개수 */
export const changedCount = () => PARAMS.filter(isChanged).length;

/** 범위 밖은 자르고, 점사 수처럼 정수 칸(step 1 이상)은 반올림한다. 숫자가 아니면 null. */
export function normalize(p, value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const clamped = Math.min(p.max, Math.max(p.min, n));
  return p.step >= 1 ? Math.round(clamped) : Math.round(clamped * 1000) / 1000;
}

/** 값을 바꾼다. 실제로 반영된 값(잘못된 입력이면 원래 값)을 돌려준다. */
export function setValue(p, value) {
  const v = normalize(p, value);
  if (v === null) return getValue(p);
  holder(p.path)[p.path.at(-1)] = v;
  // 최소·최대 쌍(전투기 등장 대기)은 뒤집히지 않게 맞춘다.
  const pair = holder(p.path);
  if (Array.isArray(pair) && pair.length === 2 && pair[0] > pair[1]) {
    if (p.path.at(-1) === 0) pair[1] = pair[0]; else pair[0] = pair[1];
  }
  return v;
}

/** 모든 수치를 기본값(내 기본값이 있으면 그것)으로 되돌린다. */
export function resetAll() {
  for (const p of PARAMS) holder(p.path)[p.path.at(-1)] = defaultValue(p);
}

/** 원래 기본값으로: 내 기본값을 지우고 모든 수치를 config.js 값으로 되돌린다. */
export function factoryReset() {
  custom = {};
  for (const p of PARAMS) holder(p.path)[p.path.at(-1)] = DEFAULTS[p.id];
}

/** 원래 기본값과 다른 수치만 { id: value } — 저장해 두었다가 다음에 applyOverrides로 되살린다 */
export function overrides() {
  return Object.fromEntries(PARAMS.filter((p) => getValue(p) !== DEFAULTS[p.id]).map((p) => [p.id, getValue(p)]));
}

/** 지금 수치를 내 기본값으로 삼는다. 저장할 { id: value }(원래 기본값과 다른 것만)를 돌려준다. */
export function saveAsDefaults() {
  custom = overrides();
  return { ...custom };
}

/** 저장해 둔 내 기본값 { id: value }를 불러온다. 모르는 id·잘못된 값은 무시한다. */
export function applyCustomDefaults(values) {
  custom = {};
  if (!values || typeof values !== 'object') return;
  for (const [id, value] of Object.entries(values)) {
    const p = BY_ID[id];
    const v = p && normalize(p, value);
    if (v !== null && v !== undefined) custom[id] = v;
  }
}

/** 내 기본값을 저장해 두었는지 */
export const hasCustomDefaults = () => Object.keys(custom).length > 0;

/** 저장해 둔 { id: value }를 적용한다. 모르는 id·잘못된 값은 무시한다. */
export function applyOverrides(values) {
  if (!values || typeof values !== 'object') return;
  for (const [id, value] of Object.entries(values)) {
    if (BY_ID[id]) setValue(BY_ID[id], value);
  }
}

/** 현재 수치 전체를 사람이 읽을 수 있는 글로 (기본값과 다르면 "← 기본 x" 표시). 복사해서 전달하는 용도. */
export function summaryText() {
  const lines = ['HAHA 2 Shoot 밸런스 설정'];
  for (const section of SECTIONS) {
    lines.push('', `[${section.title}]`);
    let group = null;
    for (const p of section.params) {
      if (p.group !== group) { group = p.group; lines.push(`- ${group}`); }
      const mark = isChanged(p) ? `  ← 기본 ${defaultValue(p)}` : '';
      lines.push(`  ${p.label}: ${getValue(p)}${p.unit}${mark}`);
    }
  }
  const changed = overrides();
  lines.push('', `변경값(JSON): ${JSON.stringify(changed)}`);
  return lines.join('\n');
}

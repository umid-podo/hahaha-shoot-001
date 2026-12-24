import { Plan } from './plan.js';
import { PRIMARY_IDS, SECONDARY_IDS } from './config.js';

/**
 * 로비: 네 벽에 무기고가 하나씩, 가운데 총을 든 석상(모드·맵 고르기), 샌드백 두 개, 벽마다 모드를 알리는 그림 간판,
 * 재즈 피아노 무대와 도시로 나가는 문이 있는 넓은 홀.
 */
export const LOBBY = { minX: -2000, maxX: 2000, minY: -1400, maxY: 1400, height: 760 };
/** 1번 무기고 벽에 걸린 무기(사진과 글대로 열 가지) */
export const RACK_WEAPONS = ['rifle', 'pistol', 'smg', 'uzi', 'burstrifle', 'spray', 'revolver', 'shotgun', 'lmg', 'dagger'];
/** 게임의 모든 무기(주무기·보조무기). 무기고에는 아직 사지 않은 무기도 전시할 수 있다 */
export const ALL_WEAPONS = [...new Set([...PRIMARY_IDS, ...SECONDARY_IDS])];
/** 한 벽에 거는 무기 수 */
export const RACK_SIZE = 12;
/** 무기고마다 벽에 걸린 무기 열두 가지: 1번은 위의 열 가지와 새 무기 둘, 나머지 무기는 2~4번에 나눠 걸어 네 벽을 합치면 모든 무기가 있다 */
export const RACKS = (() => {
  const rest = ALL_WEAPONS.filter((id) => !RACK_WEAPONS.includes(id)), racks = [[...RACK_WEAPONS, 'wildcat', 'spear'], [], [], []];
  rest.filter((id) => !racks[0].includes(id)).forEach((id, i) => racks[1 + (i % 3)].push(id));
  for (const r of racks) for (const id of RACK_WEAPONS) if (r.length < RACK_SIZE && !r.includes(id)) r.push(id);
  return racks;
})();
/** 무기고 네 개: 벽 앞 가운데 자리와 벽에서 방 안쪽을 보는 방향 */
export const ARMORIES = [
  { x: -1130, y: -1388, turn: Math.PI / 2, name: '1번 무기고' }, { x: 1130, y: -1388, turn: Math.PI / 2, name: '2번 무기고' },
  { x: -1130, y: 1388, turn: -Math.PI / 2, name: '3번 무기고' }, { x: 1130, y: 1388, turn: -Math.PI / 2, name: '4번 무기고' },
];
/** 한 무기고에 넣어 둘 수 있는 수 */
export const ARMORY_SLOTS = 16;
export const BAGS = [{ x: 1520, y: -330 }, { x: 1520, y: 330 }];
/** 사격장: 동쪽 벽 가운데 문으로 들어간다. line은 총을 쏘는 자리(그 앞으로는 못 나간다), 100이 1m */
export const RANGE = { x0: 2200, x1: 6000, y0: -850, y1: 850, line: 2600, door: 300, doorTop: 330, board: 62, mid: 118 };
/** 과녁판 여섯 개. move: [왕복하는 두 끝의 y, 초속] */
export const TARGETS = [
  { name: '10m 과녁판', far: 10, y: -640, z: 0 }, { name: '20m 과녁판', far: 20, y: -430, z: 0 }, { name: '30m 과녁판', far: 30, y: -220, z: 0 },
  { name: '움직이는 과녁판', far: 10, y: 400, z: 0, move: [60, 740, 170] }, { name: '빠르게 움직이는 과녁판', far: 15, y: 400, z: 150, move: [60, 740, 430] }, { name: '매우 빠르게 움직이는 과녁판', far: 20, y: 400, z: 330, move: [60, 740, 900] },
].map((t) => ({ ...t, x: RANGE.line + t.far * 100 }));
/** 사격장에서 고를 수 있는 총 */
export const RANGE_GUNS = [...PRIMARY_IDS.filter((id) => id !== 'twinkatana'), 'uzi', 'spray', 'smg', 'shotgun', 'flaregun', 'grenadelauncher', 'spear'];
/** 모드 포스터: 누르면 그 모드의 준비 화면 */
export const POSTERS = [
  { mode: 'versus', title: '2인 대결', sub: '한 화면에서 맞붙는다' }, { mode: 'story', title: '스토리 모드', sub: '데스스타를 격추하라' },
  { mode: 'zombie', title: '좀비 모드', sub: '밤의 고속도로에서 버텨라' }, { mode: 'ranked', title: '랭크전', sub: '탱크·모함·단검 2:2' },
  { mode: 'endless', title: '연속 플레이', sub: '끝없이 몰려오는 요원' }, { mode: 'training', title: '건 카타 수련장', sub: '1·2·3·4로 맞받아쳐라' },
  { mode: 'free', title: '자유 대전', sub: 'AI와 1:1, 맵은 마음대로' }, { mode: 'city', title: '도시', sub: '문밖에 집과 차가 기다린다' },
];

export function lobbyPlan() {
  const p = new Plan(), { minX, maxX, minY, maxY } = LOBBY;
  // 석상과 받침대
  p.solid(0, 0, 330, 330, 0, 70); p.solid(0, 0, 190, 190, 0, 520);
  p.spot('statue', 0, 0, 0, '모드와 맵 고르기', { r: 560 });
  // 기둥 네 개
  for (const x of [-900, 900]) for (const y of [-560, 560]) p.solid(x, y, 120, 120, 0, 760, { wall: true });
  ARMORIES.forEach((a, i) => {
    const s = Math.sin(a.turn);
    p.solid(a.x, a.y + s * 46, 980, 110, 0, 118); // 무기고 진열장
    p.spot('armory', a.x, a.y + s * 150, 0, `${a.name} 열기`, { r: 420, armory: i });
  });
  // 포스터: 북쪽·남쪽 벽 가운데와 서쪽 벽
  const at = [[-330, minY + 8, Math.PI / 2], [330, minY + 8, Math.PI / 2], [minX + 8, -960, 0], [minX + 8, -480, 0], [minX + 8, 480, 0], [minX + 8, 960, 0], [maxX - 8, -980, Math.PI], [maxX - 8, 980, Math.PI]];
  POSTERS.forEach((q, i) => {
    const [x, y, turn] = at[i];
    p.sign(x, y, 330, 400, 520, turn, { poster: q.mode, title: q.title, sub: q.sub });
    p.spot('poster', x + Math.cos(turn) * 110, y + Math.sin(turn) * 110, 0, q.mode === 'city' ? '도시로 나가기' : `${q.title} 시작하기`, { r: 210, mode: q.mode });
  });
  // 도시로 나가는 문(남쪽 가운데)
  p.spot('door', 0, maxY - 60, 0, '도시로 나가기', { r: 260, to: 'city' });
  // 피아노 무대(서쪽 가운데)
  p.solid(-1640, 0, 460, 560, 0, 40); p.solid(-1660, -40, 220, 230, 40, 150);
  // 총기 개조 작업대와 전체 메뉴 안내대
  p.solid(620, maxY - 60, 300, 90, 0, 110); p.spot('workshop', 620, maxY - 130, 0, '총기 개조 작업실(뽑기·상점)', { r: 210 });
  p.solid(-620, maxY - 60, 300, 90, 0, 110); p.spot('menu', -620, maxY - 130, 0, '전체 메뉴·설정', { r: 210 });
  // 사격장: 동쪽 벽(문만 뚫려 있다)과 바깥 벽, 총 놓는 긴 탁자
  const R = RANGE, wall = (x0, y0, x1, y1, base = 0, top = LOBBY.height) => p.solid((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, base, top, { wall: true });
  wall(maxX, minY, R.x0, -R.door / 2); wall(maxX, R.door / 2, R.x0, maxY); wall(maxX, -R.door / 2, R.x0, R.door / 2, R.doorTop);
  wall(R.x0, minY, R.x1, R.y0); wall(R.x0, R.y1, R.x1, maxY);
  p.solid(R.line, 0, 70, R.y1 - R.y0, 0, 74);
  for (const y of [-560, 0, 560]) p.spot('range', R.line, y, 0, '사격장 총 고르기', { r: 150 });
  // 쉬는 자리
  for (const [x, y] of [[-420, -760], [420, -760], [-420, 760], [420, 760]]) p.solid(x, y, 250, 90, 0, 62);
  return p;
}

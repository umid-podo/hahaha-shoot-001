import { Plan } from './plan.js';

/**
 * 로비: 네 벽에 무기고가 하나씩, 가운데 총을 든 석상(모드·맵 고르기), 샌드백 두 개, 벽마다 모드를 알리는 그림 간판,
 * 재즈 피아노 무대와 도시로 나가는 문이 있는 넓은 홀.
 */
export const LOBBY = { minX: -2000, maxX: 2000, minY: -1400, maxY: 1400, height: 760 };
/** 무기고 벽에 걸린 무기(사진과 글대로 열 가지) */
export const RACK_WEAPONS = ['rifle', 'pistol', 'smg', 'uzi', 'burstrifle', 'spray', 'revolver', 'shotgun', 'lmg', 'dagger'];
/** 무기고 네 개: 벽 앞 가운데 자리와 벽에서 방 안쪽을 보는 방향 */
export const ARMORIES = [
  { x: -1130, y: -1388, turn: Math.PI / 2, name: '1번 무기고' }, { x: 1130, y: -1388, turn: Math.PI / 2, name: '2번 무기고' },
  { x: -1130, y: 1388, turn: -Math.PI / 2, name: '3번 무기고' }, { x: 1130, y: 1388, turn: -Math.PI / 2, name: '4번 무기고' },
];
/** 한 무기고에 넣어 둘 수 있는 수 */
export const ARMORY_SLOTS = 8;
export const BAGS = [{ x: 1520, y: -330 }, { x: 1520, y: 330 }];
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
  // 쉬는 자리
  for (const [x, y] of [[-420, -760], [420, -760], [-420, 760], [420, 760]]) p.solid(x, y, 250, 90, 0, 62);
  return p;
}

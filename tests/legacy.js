/**
 * 예전 테스트용 설정: 탄퍼짐(무작위)·강습 건쉽 변신(피해 100마다)·탄속 무한(히트스캔)을 끈다.
 * 다른 규칙을 검사하는 테스트가 무작위 탄퍼짐·변신에 흔들리지 않게, 테스트 파일 맨 처음에 불러온다.
 * 탄퍼짐·변신 자체는 tests/notes.test.js에서 따로 검사한다.
 */
import { RULES, MORPH, WEAPONS } from '../src/game/config.js';

RULES.spreadScale = 0;
MORPH.damage = 1e9;
RULES.headshotBonus = 0;
// 탄속 무한(히트스캔)도 끈다: 탄이 날아가는 동안의 규칙(피하기·막힘·튕김)을 보는 예전 테스트용. 히트스캔은 tests/notes.test.js에서
for (const w of Object.values(WEAPONS)) {
  if (!w.hitscan) continue;
  w.speed = w.travelSpeed;
  w.hitscan = false;
}

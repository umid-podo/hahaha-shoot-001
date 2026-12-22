// 총알 수: 탄창(mag)·한 판에 쓸 수 있는 총알(total)·예비 총알(reserve). 규칙은 config.js 무기표 설명을 본다.

/** 장탄 수가 정해진 무기(mag > 0)인지 */
export const hasMag = (weapon) => (weapon.mag ?? 0) > 0;
/** 그 무기의 남은 총알(한 번도 안 쐈으면 가득, 밸런스에서 장탄 수를 줄였으면 그만큼으로 자름) */
export function ammoOf(p, weapon) {
  if (!hasMag(weapon)) return Infinity;
  return Math.min(weapon.mag, p.ammo?.[weapon.id] ?? weapon.mag);
}
/**
 * 그 무기의 예비 총알(탄창에 든 것 말고 이번 판에 더 장전할 수 있는 수). total이 없는 무기와 endless인 사람(주무기 하나만 쓰는 스토리 요원·동료)은 무제한.
 */
export function reserveOf(p, weapon) {
  if (!hasMag(weapon) || !(weapon.total > 0) || p.endless) return Infinity;
  return p.reserve?.[weapon.id] ?? Math.max(0, weapon.total - weapon.mag);
}
/** 이번 판에 그 무기를 다 써 버렸는지(탄창도 예비 총알도 없음) */
export const spent = (p, weapon) => !!weapon && ((hasMag(weapon) && ammoOf(p, weapon) <= 0 && reserveOf(p, weapon) <= 0)
  || (!!weapon.uses && (p.used?.[weapon.id] ?? 0) >= weapon.uses));
/** 새 판: 모든 무기의 총알을 다시 가득 채운다(스토리·좀비 모드는 웨이브 하나가 한 판) */
export function refillAmmo(p) {
  p.ammo = {}; p.reserve = {}; p.reload = null; p.blade = false;
}

/** 총알을 하나씩 넣는 장전(리볼버)의 진행: 전체 시간 중 넣기 시작하는 때와 다 넣는 때(0~1) */
export const ROUND_START = 0.2, ROUND_END = 0.88;
/** 장전 중 지금까지 넣은 총알 수(rounds발을 고르게 나눠 넣는다) */
export function roundsIn(reload, weapon, rounds = weapon.mag) {
  const k = 1 - reload.t / reload.total;
  return Math.max(0, Math.min(rounds, Math.floor(((k - ROUND_START) / (ROUND_END - ROUND_START)) * rounds + 1e-6)));
}

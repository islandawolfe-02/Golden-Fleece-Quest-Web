// PROBE: must FAIL lint with eqeqeq (== instead of ===).
export function isZero(value: number): boolean {
  return value == 0;
}

// PROBE: must FAIL lint with curly (an if without braces).
export function sign(value: number): string {
  if (value < 0) return 'negative';
  return 'not negative';
}

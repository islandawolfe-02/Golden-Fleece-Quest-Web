// PROBE: must FAIL lint with no-nested-ternary.
export function label(value: number): string {
  return value < 0 ? 'negative' : value === 0 ? 'zero' : 'positive';
}

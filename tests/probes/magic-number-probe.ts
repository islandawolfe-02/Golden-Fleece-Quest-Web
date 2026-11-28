// PROBE: must FAIL lint with no-magic-numbers.
// (A number in a const declaration is allowed by the rule, so the number is used in an expression.)
export function toSeconds(days: number): number {
  return days * 86400;
}

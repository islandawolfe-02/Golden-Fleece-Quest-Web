// PROBE: must FAIL lint with complexity (9 paths, the limit is 8).
export function count(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean, f: boolean, g: boolean, h: boolean): number {
  let total = 0;
  if (a) { total += 1; }
  if (b) { total += 1; }
  if (c) { total += 1; }
  if (d) { total += 1; }
  if (e) { total += 1; }
  if (f) { total += 1; }
  if (g) { total += 1; }
  if (h) { total += 1; }
  return total;
}

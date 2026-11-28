// PROBE: must FAIL lint with no-implied-eval (a string handed to setTimeout).
export function later(): void {
  setTimeout('doWork()', 0);
}

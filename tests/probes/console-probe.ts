// PROBE: must FAIL lint with no-console.
export function shout(text: string): void {
  console.log(text);
}

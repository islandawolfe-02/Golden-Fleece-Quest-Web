// PROBE: must FAIL lint with no-new-func.
export const make = new Function('return 1');

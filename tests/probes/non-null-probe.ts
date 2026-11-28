// PROBE: must FAIL lint with @typescript-eslint/no-non-null-assertion.
const maybeName: string | undefined = 'Jason';
export const certainName: string = maybeName!;

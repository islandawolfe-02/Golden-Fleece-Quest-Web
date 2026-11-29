// The one Node function the style tests need. Vitest hands a ?raw import of a .css file back empty, so the tests read
// the files directly. A two-line declaration is smaller than adding the whole @types/node package (no new dependency).
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}

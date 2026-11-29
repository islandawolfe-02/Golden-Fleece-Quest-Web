// The Node functions the source-reading tests need. Vitest hands a ?raw import of a .css file back empty, so the tests
// read the files directly. A few lines of declaration are smaller than adding the whole @types/node package (no new dependency).
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readdirSync(path: string, options: { recursive: true }): string[];
}

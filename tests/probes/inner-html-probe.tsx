// PROBE: must FAIL lint with no-restricted-syntax (dangerouslySetInnerHTML is banned).
export function Unsafe({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

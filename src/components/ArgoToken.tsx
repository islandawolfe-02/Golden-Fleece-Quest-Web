// The player's ship. Plain for now: the cell label names it for screen readers, so the glyph is decorative.
// The look and the glide between cells come in steps 12 to 14.
export function ArgoToken() {
  return (
    <span className="argo" aria-hidden="true">
      you
    </span>
  );
}

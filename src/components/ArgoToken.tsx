// The player's ship on the chart. The cell label names it for screen readers, so the glyph is decorative.
// It shares layoutId "argo" with the quay glyph in the harbour (ArgoGlyph), so Motion can morph and glide it.
import { ArgoGlyph } from './ArgoGlyph';

export function ArgoToken() {
  return <ArgoGlyph text="you" />;
}

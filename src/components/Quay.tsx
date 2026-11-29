// The Argo at the quay, shown in the harbour only. It shares layoutId "argo" with the board token, so when a voyage
// starts Motion moves this glyph into the token's place. It sits OUTSIDE the panel that plays an exit animation: a
// shared-element glyph inside an exiting panel can keep that panel from ever leaving.
import { ArgoGlyph } from './ArgoGlyph';

export function Quay() {
  return (
    <p className="quay">
      <ArgoGlyph text="Argo" />
    </p>
  );
}

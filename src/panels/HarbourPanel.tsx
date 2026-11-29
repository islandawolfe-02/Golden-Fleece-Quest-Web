// Before a voyage: the invitation. The buttons themselves stay in SessionControls, which is always mounted.
export function HarbourPanel() {
  return (
    <section className="panel-harbour" aria-label="Harbour">
      <p>The Argo waits at the quay. Press Set sail to begin a voyage, or load an earlier one.</p>
    </section>
  );
}

// The session id box and Load session (supplied ids), inside the Ship's papers drawer. They stay in the page while the
// drawer is closed. An aria-disabled button still receives the click, so the handler must ignore it while busy.
interface SessionControlsProps {
  idText: string;
  isBusy: boolean;
  onIdChange: (text: string) => void;
  onLoad: () => void;
}

export function SessionControls({ idText, isBusy, onIdChange, onLoad }: SessionControlsProps) {
  return (
    <section className="controls" aria-label="Session">
      <label>
        Session ID{' '}
        <input
          id="session-id"
          autoComplete="off"
          spellCheck={false}
          size={34}
          value={idText}
          onChange={(event) => onIdChange(event.target.value)}
        />
      </label>
      <button
        id="load-session"
        type="button"
        aria-disabled={isBusy}
        onClick={() => {
          if (!isBusy) {
            onLoad();
          }
        }}
      >
        Load session
      </button>
    </section>
  );
}

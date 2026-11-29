// New game, the session id box and Load session (supplied ids). Always on the page, in every phase.
// An aria-disabled button still receives the click, so the handler must ignore it while busy.
function guard(isBusy: boolean, action: () => void): void {
  if (!isBusy) {
    action();
  }
}

interface SessionControlsProps {
  idText: string;
  isBusy: boolean;
  onIdChange: (text: string) => void;
  onNewGame: () => void;
  onLoad: () => void;
}

export function SessionControls({ idText, isBusy, onIdChange, onNewGame, onLoad }: SessionControlsProps) {
  return (
    <section className="controls" aria-label="Session">
      <button id="new-game" type="button" aria-disabled={isBusy} onClick={() => guard(isBusy, onNewGame)}>
        New game
      </button>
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
      <button id="load-session" type="button" aria-disabled={isBusy} onClick={() => guard(isBusy, onLoad)}>
        Load session
      </button>
    </section>
  );
}

// New game, the session id box and Load session (supplied ids). Always on the page, in every phase.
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
      <button id="new-game" type="button" disabled={isBusy} onClick={onNewGame}>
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
      <button id="load-session" type="button" disabled={isBusy} onClick={onLoad}>
        Load session
      </button>
    </section>
  );
}

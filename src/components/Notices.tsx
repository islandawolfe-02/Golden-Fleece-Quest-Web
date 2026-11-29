// Everything the page says about what is happening: busy, the polite status line, the error, Try again and the notes
// about a saved voyage. Always mounted once, outside the game screen, so an error is shown on the title screen too.
import type { Game } from '../game/useGame';
import { BusyIndicator } from './BusyIndicator';
import { ErrorNotice } from './ErrorNotice';
import { MoveStatus } from './MoveStatus';
import { TryAgain } from './TryAgain';

const SAVED_VOYAGE_GONE_TEXT = 'The last voyage was not found on the server, so it was forgotten. Press Play to sail again.';
const REFRESH_FAILED_TEXT = "The move was accepted, but the screen could not be refreshed. Open the Ship's papers and press Load session.";

export function Notices({ game }: { game: Game }) {
  const { voyage } = game;
  return (
    <div className="notices">
      <BusyIndicator isBusy={game.isBusy} />
      <MoveStatus text={voyage.statusText} />
      <ErrorNotice error={voyage.error} />
      <TryAgain visible={voyage.canTryAgain} locked={game.tryAgainLocked} onTryAgain={voyage.tryAgain} />
      {game.savedVoyageGone && <p className="resume-note">{SAVED_VOYAGE_GONE_TEXT}</p>}
      {game.savedVoyageKept && (
        <button id="forget-voyage" type="button" onClick={game.forgetSavedVoyage}>
          Forget this voyage
        </button>
      )}
      {voyage.refreshFailed && <p role="status">{REFRESH_FAILED_TEXT}</p>}
    </div>
  );
}

// What the New game and Load session buttons do once the server has answered (the request itself is in useOpenSession).
// The same code resumes a voyage that was saved in this browser before a reload.
import { dayOf } from './shipLog';
import type { SavedVoyageNotes } from './useSavedVoyage';
import type { OpenResult, OpenSession } from './useOpenSession';
import type { Voyage } from './useVoyage';

export interface OpenActions {
  newGame: () => void;
  load: () => void;
  /** Opens the session id that was saved before a reload (see SavedVoyageNotes for what happens when it will not open). The promise ends when that is settled. */
  resume: (savedId: string) => Promise<void>;
}

// The server does not know this id, or it is not a voyage id at all: either way the saved id is useless.
const GONE_CODES = ['NOT_FOUND', 'INVALID_SESSION_ID'];

/** Old advice and the refresh notice go only when the open really succeeded. A loaded voyage says where it resumed. */
function afterOpen(voyage: Voyage, result: OpenResult, isLoad: boolean): void {
  if (result.outcome !== 'opened') {
    return;
  }
  const { session } = result.snapshot;
  voyage.openSucceeded(session.state);
  if (isLoad) {
    voyage.log.markResumed(session.sessionId, dayOf(session));
  }
}

function isGone(result: OpenResult): boolean {
  return result.outcome === 'failed' && result.error !== null && GONE_CODES.includes(result.error.code);
}

/** Opens the voyage saved before a reload and tells the player what became of it. */
function resumeSaved(
  open: OpenSession,
  voyage: Voyage,
  savedId: string,
  setIdText: (text: string) => void,
  saved: Pick<SavedVoyageNotes, 'onGone' | 'onKept'>,
): Promise<void> {
  setIdText(savedId);
  voyage.markOpen();
  // A voyage the server forgot is told by the note alone, so its error is not shown as well.
  return open.load(savedId, GONE_CODES).then((result) => {
    afterOpen(voyage, result, true);
    if (isGone(result)) {
      setIdText('');
      saved.onGone();
    } else if (result.outcome === 'failed') {
      // Any other failure (an outage) must not forget the voyage: it is kept, and the player may drop it.
      saved.onKept();
    }
  });
}

export function makeOpenActions(
  open: OpenSession,
  voyage: Voyage,
  activeId: string | null,
  idText: string,
  setIdText: (text: string) => void,
  saved: Pick<SavedVoyageNotes, 'onGone' | 'onKept'>,
): OpenActions {
  return {
    newGame: () => {
      voyage.markOpen();
      void open.newGame().then((result) => afterOpen(voyage, result, false));
    },
    load: () => {
      voyage.markOpen();
      void open.load(idText).then((result) => {
        afterOpen(voyage, result, true);
        // A failed Load leaves the active voyage on screen, so the box shows its id again, not the id that failed.
        // An ignored click changed nothing, so it never touches the box.
        if (result.outcome === 'failed' && activeId !== null) {
          setIdText(activeId);
        }
      });
    },
    resume: (savedId) => resumeSaved(open, voyage, savedId, setIdText, saved),
  };
}

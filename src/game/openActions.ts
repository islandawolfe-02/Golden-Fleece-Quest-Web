// What the New game and Load session buttons do once the server has answered (the request itself is in useOpenSession).
import type { OpenResult, OpenSession } from './useOpenSession';
import type { Voyage } from './useVoyage';

export interface OpenActions {
  newGame: () => void;
  load: () => void;
}

export function makeOpenActions(
  open: OpenSession,
  voyage: Voyage,
  activeId: string | null,
  idText: string,
  setIdText: (text: string) => void,
): OpenActions {
  // Old advice and the refresh notice go only when the open really succeeded.
  function afterOpen(result: OpenResult): void {
    if (result.outcome === 'opened') {
      voyage.openSucceeded(result.snapshot.session.state);
    }
  }
  return {
    newGame: () => {
      voyage.markOpen();
      void open.newGame().then(afterOpen);
    },
    load: () => {
      voyage.markOpen();
      void open.load(idText).then((result) => {
        afterOpen(result);
        // A failed Load leaves the active voyage on screen, so the box shows its id again, not the id that failed.
        // An ignored click changed nothing, so it never touches the box.
        if (result.outcome === 'failed' && activeId !== null) {
          setIdText(activeId);
        }
      });
    },
  };
}

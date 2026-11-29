// The whole game screen's state in one place: the active session, the server snapshot, busy, and the voyage actions.
import { useState } from 'react';
import type { Board, GameState, SessionSnapshot } from '../api/types';
import { boardIdFromUrl } from './boardIdFromUrl';
import { useBusy } from './useBusy';
import { useOpenSession } from './useOpenSession';
import { usePreviewBoard } from './usePreviewBoard';
import { useSessionSnapshot } from './useSessionSnapshot';
import { useVoyage, type Voyage } from './useVoyage';

const PLAYING = 'playing';

export interface Game {
  board: Board | null;
  state: GameState | null;
  isBusy: boolean;
  /** The server says the voyage is still going (never worked out here). */
  canMove: boolean;
  idText: string;
  setIdText: (text: string) => void;
  newGame: () => void;
  load: () => void;
  voyage: Voyage;
}

/** The board and state of the confirmed snapshot; both null before a voyage. */
function partsOf(snapshot: SessionSnapshot | null): { board: Board | null; state: GameState | null } {
  if (snapshot === null) {
    return { board: null, state: null };
  }
  return { board: snapshot.session.board, state: snapshot.session.state };
}

export function useGame(): Game {
  const boardId = boardIdFromUrl(window.location.search);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [idText, setIdText] = useState('');
  const snapshot = useSessionSnapshot(activeId);
  const busy = useBusy(snapshot.dataUpdatedAt);
  const open = useOpenSession(boardId, busy, (sessionId) => {
    setActiveId(sessionId);
    setIdText(sessionId);
  });
  const { board, state } = partsOf(snapshot.snapshot);
  // '' is never sent: the compass and the seer stay disabled until a session exists.
  const voyage = useVoyage(activeId ?? '', busy, open.error, state);

  const previewBoard = usePreviewBoard(boardId);
  return {
    // The session's own board wins; the preview only fills the chart before a voyage.
    board: board ?? previewBoard,
    state,
    isBusy: busy.isBusy,
    canMove: state?.status === PLAYING,
    idText,
    setIdText,
    newGame: () => {
      voyage.markOpen();
      open.newGame();
    },
    load: () => {
      voyage.markOpen();
      void open.load(idText).then((opened) => {
        // A failed Load leaves the active voyage on screen, so the box shows its id again, not the id that failed.
        if (!opened && activeId !== null) {
          setIdText(activeId);
        }
      });
    },
    voyage,
  };
}

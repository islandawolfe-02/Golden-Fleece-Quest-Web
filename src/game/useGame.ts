// The whole game screen's state in one place: the active session, the server snapshot, busy, and the voyage actions.
import { useState } from 'react';
import type { Board, GameState, SessionSnapshot } from '../api/types';
import { useCelebrateOnWin } from '../motion/useCelebrateOnWin';
import { boardIdFromUrl } from './boardIdFromUrl';
import { useBusy } from './useBusy';
import { makeOpenActions } from './openActions';
import { phaseOf, type Phase } from './phase';
import { useOpenSession } from './useOpenSession';
import { usePreviewBoard } from './usePreviewBoard';
import { useSessionSnapshot } from './useSessionSnapshot';
import { useVoyage, type Voyage } from './useVoyage';

const PLAYING = 'playing';

export interface Game {
  board: Board | null;
  state: GameState | null;
  /** The active session's id, or null before a voyage. */
  sessionId: string | null;
  /** The voyage on screen was just made by New game (not loaded): the rocks slide in. */
  isNewVoyage: boolean;
  isBusy: boolean;
  /** The server says the voyage is still going (never worked out here) and no 429 or 503 wait is running. */
  canMove: boolean;
  /** Try again must stay locked: a request is running or a wait is on. */
  tryAgainLocked: boolean;
  /** Which part of the voyage the page is in, from the server's status. */
  phase: Phase;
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

function statusOf(state: GameState | null): string | null {
  return state === null ? null : state.status;
}

/** True only for the voyage New game just made (two nulls are not a voyage). */
function isTheNewVoyage(activeId: string | null, newVoyageId: string | null): boolean {
  return activeId !== null && activeId === newVoyageId;
}

export function useGame(): Game {
  const boardId = boardIdFromUrl(window.location.search);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [idText, setIdText] = useState('');
  // The id of the voyage that New game made, so only that one plays the rock slide; a Load session clears it.
  const [newVoyageId, setNewVoyageId] = useState<string | null>(null);
  const snapshot = useSessionSnapshot(activeId);
  const busy = useBusy(snapshot.dataUpdatedAt);
  const open = useOpenSession(boardId, busy, (sessionId, isNewGame) => {
    setActiveId(sessionId);
    setNewVoyageId(isNewGame ? sessionId : null);
    setIdText(sessionId);
  });
  const { board, state } = partsOf(snapshot.snapshot);
  // '' is never sent: the compass and the seer stay disabled until a session exists.
  const voyage = useVoyage(activeId ?? '', busy, open.error);
  const { newGame, load } = makeOpenActions(open, voyage, activeId, idText, setIdText);
  const previewBoard = usePreviewBoard(boardId);
  useCelebrateOnWin(activeId, statusOf(state));
  return {
    // The session's own board wins; the preview only fills the chart before a voyage.
    board: board ?? previewBoard,
    state,
    sessionId: activeId,
    isNewVoyage: isTheNewVoyage(activeId, newVoyageId),
    isBusy: busy.isBusy,
    canMove: state?.status === PLAYING && !voyage.isWaiting,
    tryAgainLocked: busy.isBusy || voyage.isWaiting,
    idText,
    setIdText,
    phase: phaseOf(state),
    newGame,
    load,
    voyage,
  };
}

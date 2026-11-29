// The whole game screen's state in one place: the active session, the server snapshot, busy, and the voyage actions.
import { useRef, useState } from 'react';
import type { Board, GameState, SessionSnapshot } from '../api/types';
import { boardIdFromUrl } from './boardIdFromUrl';
import { useBusy } from './useBusy';
import { makeOpenActions } from './openActions';
import { phaseOf, type Phase } from './phase';
import { useOpenSession } from './useOpenSession';
import { readSavedVoyageId, rememberOpened, useResumeOnLoad, useSavedVoyageNotes } from './useSavedVoyage';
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
  /** The voyage saved before a reload was not found on the server, so it was forgotten (a notice says so). */
  savedVoyageGone: boolean;
  /** The voyage saved before a reload would not open (an outage), so it is kept; Forget this voyage drops it. */
  savedVoyageKept: boolean;
  forgetSavedVoyage: () => void;
  isBusy: boolean;
  /** A voyage saved before a reload is being opened again (owner decision D12: no title screen meanwhile). */
  isResuming: boolean;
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

/** True only for the voyage New game just made (two nulls are not a voyage). */
function isTheNewVoyage(activeId: string | null, newVoyageId: string | null): boolean {
  return activeId !== null && activeId === newVoyageId;
}

/** What the page notes each time a session becomes active, and the notice for a saved voyage the server forgot. */
function useOpenedNotes(setActiveId: (id: string) => void, setIdText: (text: string) => void) {
  // The id of the voyage that New game made, so only that one plays the rock slide; a Load session clears it.
  const [newVoyageId, setNewVoyageId] = useState<string | null>(null);
  const saved = useSavedVoyageNotes(() => setIdText(''));
  // A ref, not the id of the render that made this handler: the open can finish after later renders.
  const lastOpenedId = useRef<string | null>(null);
  function onOpened(sessionId: string, isNewGame: boolean): void {
    const previousId = lastOpenedId.current;
    lastOpenedId.current = sessionId;
    setActiveId(sessionId);
    setNewVoyageId(isNewGame ? sessionId : null);
    setIdText(sessionId);
    saved.clear();
    rememberOpened(sessionId, isNewGame, previousId);
  }
  return { newVoyageId, saved, onOpened };
}

export function useGame(): Game {
  const boardId = boardIdFromUrl(window.location.search);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [idText, setIdText] = useState('');
  const { newVoyageId, saved, onOpened } = useOpenedNotes(setActiveId, setIdText);
  const snapshot = useSessionSnapshot(activeId);
  const busy = useBusy(snapshot.dataUpdatedAt);
  const open = useOpenSession(boardId, busy, onOpened);
  const { board, state } = partsOf(snapshot.snapshot);
  // '' is never sent: the compass and the seer stay disabled until a session exists.
  const voyage = useVoyage(activeId ?? '', busy, open.error, saved.onGone);
  const { newGame, load, resume } = makeOpenActions(open, voyage, activeId, idText, setIdText, saved);
  // True from the first render when a saved id exists, so a reload never flashes the title before the voyage appears.
  const [isResuming, setIsResuming] = useState(() => readSavedVoyageId() !== null);
  useResumeOnLoad((savedId) => {
    void resume(savedId).finally(() => setIsResuming(false));
  });
  const previewBoard = usePreviewBoard(boardId);
  return {
    // The session's own board wins; the preview only fills the chart before a voyage.
    board: board ?? previewBoard,
    state,
    sessionId: activeId,
    isNewVoyage: isTheNewVoyage(activeId, newVoyageId),
    savedVoyageGone: saved.isGone,
    savedVoyageKept: saved.isKept,
    forgetSavedVoyage: saved.forget,
    isBusy: busy.isBusy,
    isResuming,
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

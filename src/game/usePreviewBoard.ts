// The chart before a voyage. Only the reference board is a fixed board the server can show (random boards are made per voyage).
import { useQuery } from '@tanstack/react-query';
import { boardKey } from '../api/queryKeys';
import { getBoard } from '../api/sessionApi';
import type { Board } from '../api/types';
import { REFERENCE_BOARD_ID } from './boardIdFromUrl';

/** The board to draw before a voyage, or null (blank chart) for the random mode or if it cannot be read. */
export function usePreviewBoard(boardId: string): Board | null {
  const query = useQuery({
    queryKey: boardKey(boardId),
    queryFn: () => getBoard(boardId),
    enabled: boardId === REFERENCE_BOARD_ID,
    // The reference board never changes: read it once, and never again on focus or remount.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  return query.data ?? null;
}

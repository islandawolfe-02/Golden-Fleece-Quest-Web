// Reads the stored session. The cache holds the envelope plus its ETag; only responses ever write to it.
import { useQuery } from '@tanstack/react-query';
import { getSession } from '../api/sessionApi';
import { sessionKey } from '../api/queryKeys';
import type { SessionSnapshot } from '../api/types';

export interface SessionSnapshotResult {
  snapshot: SessionSnapshot | null;
  isSuccess: boolean;
  dataUpdatedAt: number;
  /** Load session: always sends a GET, even for the active id. */
  reload: () => Promise<unknown>;
}

/** sessionId null means no voyage yet: nothing is fetched. */
export function useSessionSnapshot(sessionId: string | null): SessionSnapshotResult {
  const query = useQuery({
    queryKey: sessionKey(sessionId ?? ''),
    queryFn: ({ signal }) => getSession(sessionId ?? '', undefined, signal),
    enabled: sessionId !== null,
  });
  return {
    snapshot: query.data ?? null,
    isSuccess: query.isSuccess,
    dataUpdatedAt: query.dataUpdatedAt,
    reload: () => query.refetch(),
  };
}

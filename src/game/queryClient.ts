// The app's one QueryClient and its defaults (plan 3.2). The server is the authority, so nothing refetches by itself.
import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError, NETWORK_ERROR_CODE } from '../api/errors';

// One retry is enough for a blip; more would hide a real outage and slow the checker.
const QUERY_RETRY_COUNT = 1;
const QUERY_RETRY_DELAY_MS = 1000;
const SERVICE_UNAVAILABLE_STATUS = 503;

/** Queries retry once, and only when no answer came (network) or the store was briefly down (503). */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (failureCount >= QUERY_RETRY_COUNT) {
    return false;
  }
  if (!(error instanceof ApiRequestError)) {
    return false;
  }
  return error.code === NETWORK_ERROR_CODE || error.status === SERVICE_UNAVAILABLE_STATUS;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // Infinity and no focus refetch: the 412 path is the designed recovery, and the checker must stay deterministic.
      queries: { staleTime: Infinity, refetchOnWindowFocus: false, retry: shouldRetryQuery, retryDelay: QUERY_RETRY_DELAY_MS },
      // A move is never resent by the library (the supplied rule); Try again is the user's click with the same key.
      mutations: { retry: false },
    },
  });
}

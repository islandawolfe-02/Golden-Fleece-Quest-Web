// Shared setup for the hook tests: a fresh QueryClient per test, the provider wrapper, and a cached starting snapshot.
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createQueryClient } from '../../src/game/queryClient';
import { sessionKey } from '../../src/api/queryKeys';
import { parseSessionEnvelope } from '../../src/api/parse';
import type { SessionSnapshot } from '../../src/api/types';
import { REFERENCE_SESSION_JSON } from './sessions';

export const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

/** A client with the app's real defaults and a first snapshot (ETag "1") already in the cache. */
export function createSeededClient(): QueryClient {
  const client = createQueryClient();
  const snapshot: SessionSnapshot = { session: parseSessionEnvelope(JSON.parse(REFERENCE_SESSION_JSON)), etag: '"1"' };
  client.setQueryData(sessionKey(SESSION_ID), snapshot);
  return client;
}

export function wrapperFor(client: QueryClient): ({ children }: { children: ReactNode }) => ReactNode {
  return function Wrapper({ children }: { children: ReactNode }): ReactNode {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

/** A busy handle that does nothing, for tests that are not about busy. */
export const NO_BUSY = { begin: (): void => undefined, end: (): void => undefined };

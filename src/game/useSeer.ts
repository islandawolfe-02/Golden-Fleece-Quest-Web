// Ask the seer: advice from the server stored state. It is shown, never written into the session cache.
import { useMutation } from '@tanstack/react-query';
import { asApiRequestError, type ApiRequestError } from '../api/errors';
import { askSeer } from '../api/sessionApi';
import type { HintAdvice } from '../api/types';
import { useEndBusyWhenSettled, type BusyControl } from './useBusy';

export interface SeerResult {
  ask: () => void;
  /** Forget the advice (the next move or load clears it). */
  clear: () => void;
  advice: HintAdvice | null;
  error: ApiRequestError | null;
  isPending: boolean;
}

export function useSeer(sessionId: string, busy: BusyControl): SeerResult {
  const mutation = useMutation({ mutationFn: () => askSeer(sessionId) });
  // The supplied checker waits for busy to end before it reads the advice, so busy covers the hint too.
  useEndBusyWhenSettled(mutation, busy.end);
  return {
    ask: () => {
      busy.begin();
      mutation.mutate();
    },
    clear: () => mutation.reset(),
    advice: mutation.data ?? null,
    error: asApiRequestError(mutation.error),
    isPending: mutation.isPending,
  };
}

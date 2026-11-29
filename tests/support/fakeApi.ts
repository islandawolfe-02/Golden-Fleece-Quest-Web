// A hand-written fake fetch: answers from a list and records every request, so tests can prove it was used.

export interface FakeAnswer {
  status: number;
  body: string;
  headers?: Record<string, string>;
}

export interface RecordedRequest {
  path: string;
  init: RequestInit;
}

export interface FakeApi {
  fetch: typeof fetch;
  requests: RecordedRequest[];
}

/** Each call to fetch returns the next answer. An answer of 'network-failure' makes fetch throw. */
export function createFakeApi(answers: (FakeAnswer | 'network-failure')[]): FakeApi {
  const requests: RecordedRequest[] = [];
  const fakeFetch = (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    requests.push({ path: String(input), init });
    const answer = answers[requests.length - 1];
    if (answer === undefined || answer === 'network-failure') {
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    return Promise.resolve(new Response(answer.body, { status: answer.status, headers: answer.headers }));
  };
  return { fetch: fakeFetch as typeof fetch, requests };
}

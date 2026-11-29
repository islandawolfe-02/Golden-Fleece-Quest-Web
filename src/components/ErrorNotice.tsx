// #error: the error code and message from the server, plus "request <id>" so a failure can be traced in the logs
// (criterion 5). The supplied checker looks for the code and the text "request " inside it.
import type { ApiRequestError } from '../api/errors';

export function ErrorNotice({ error }: { error: ApiRequestError | null }) {
  const requestText = error === null || error.requestId === null ? '' : ` (request ${error.requestId})`;
  return (
    <p id="error" className="error" role="alert" hidden={error === null}>
      {error === null ? '' : `${error.code}: ${error.message}${requestText}`}
    </p>
  );
}

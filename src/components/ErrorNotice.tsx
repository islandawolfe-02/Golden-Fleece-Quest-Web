// #error: the themed sentence, then the error code and "request <id>" so a failure can be traced in the logs
// (criterion 5). The supplied checker looks for the code and the text "request " inside it.
// The alert stays mounted (empty and visually hidden when there is no error): a live region that appears already
// filled is often not announced, one whose text changes is.
import type { ApiRequestError } from '../api/errors';
import { describeNotice } from '../copy/messages';

export function ErrorNotice({ error }: { error: ApiRequestError | null }) {
  return (
    <p id="error" className={error === null ? 'sr-empty' : 'error'} role="alert">
      {error === null ? '' : describeNotice(error)}
    </p>
  );
}

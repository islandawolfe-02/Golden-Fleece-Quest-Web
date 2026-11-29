// #busy: shown from the click until the new state is on screen. The supplied checker waits for it to be hidden.
export function BusyIndicator({ isBusy }: { isBusy: boolean }) {
  return (
    <p id="busy" className="busy" hidden={!isBusy}>
      Waiting for the server...
    </p>
  );
}

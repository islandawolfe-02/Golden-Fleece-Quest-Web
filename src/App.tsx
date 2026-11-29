// The page: one layout, every supplied id (plan 2.1). Later steps add phases, panels, motion and the real look.
import { BusyIndicator } from './components/BusyIndicator';
import { Compass } from './components/Compass';
import { ErrorNotice } from './components/ErrorNotice';
import { MoveStatus } from './components/MoveStatus';
import { Readouts } from './components/Readouts';
import { RehearsalTools } from './components/RehearsalTools';
import { SeaChart } from './components/SeaChart';
import { Seer } from './components/Seer';
import { SessionControls } from './components/SessionControls';
import { TryAgain } from './components/TryAgain';
import { useGame } from './game/useGame';
import { PhasePanel } from './panels/PhasePanel';

const REFRESH_FAILED_TEXT = 'Your move was accepted, but the screen could not be refreshed. Press Load session.';

export function App() {
  const game = useGame();
  const { voyage, phase } = game;
  const sessionControls = (
    <SessionControls
      key="session-controls"
      idText={game.idText}
      isBusy={game.isBusy}
      onIdChange={game.setIdText}
      onNewGame={game.newGame}
      onLoad={game.load}
    />
  );
  const playArea = (
    <section key="play" className="play">
      <SeaChart board={game.board} position={game.state?.position ?? null} collected={game.state?.collected ?? []} />
      <div className="side">
        <PhasePanel phase={phase} board={game.board} state={game.state} />
        <Compass canMove={game.canMove} isBusy={game.isBusy} focusTick={voyage.compassFocusTick} onMove={voyage.moveTo} />
        <Seer advice={voyage.advice} canAsk={game.canMove && !game.isBusy} onAsk={voyage.ask} />
        <RehearsalTools failNext={voyage.failNext} onChange={voyage.setFailNext} />
        <Readouts state={game.state} />
        <BusyIndicator isBusy={game.isBusy} />
        <MoveStatus text={voyage.statusText} />
        <ErrorNotice error={voyage.error} />
        <TryAgain visible={voyage.canTryAgain} locked={game.tryAgainLocked} onTryAgain={voyage.tryAgain} />
        {voyage.refreshFailed && <p role="status">{REFRESH_FAILED_TEXT}</p>}
      </div>
    </section>
  );
  // In the harbour the session controls come first, because a keyboard user needs them to start. Once a voyage
  // opens they come after the compass and the seer (plan row 11). The keys let React move the same elements.
  const sections = phase === 'harbour' ? [sessionControls, playArea] : [playArea, sessionControls];
  return (
    <main data-phase={phase}>
      <h1>Golden Fleece Quest</h1>
      {sections}
    </main>
  );
}

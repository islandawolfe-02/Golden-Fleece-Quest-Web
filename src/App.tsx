// The page: one layout, every supplied id (plan 2.1).
import { BusyIndicator } from './components/BusyIndicator';
import { Compass } from './components/Compass';
import { ErrorNotice } from './components/ErrorNotice';
import { MoveStatus } from './components/MoveStatus';
import { Quay } from './components/Quay';
import { Readouts } from './components/Readouts';
import { RehearsalTools } from './components/RehearsalTools';
import { SeaChart } from './components/SeaChart';
import { Seer } from './components/Seer';
import { ShipsLog } from './components/ShipsLog';
import { SessionControls } from './components/SessionControls';
import { TryAgain } from './components/TryAgain';
import { useGame, type Game } from './game/useGame';
import { ChartUnfold } from './motion/ChartUnfold';
import { PhaseTransition } from './motion/PhaseTransition';
import { PhasePanel } from './panels/PhasePanel';

const SAVED_VOYAGE_GONE_TEXT = 'Your last voyage was not found on the server, so it was forgotten. Press New game to sail again.';
const REFRESH_FAILED_TEXT = 'Your move was accepted, but the screen could not be refreshed. Press Load session.';

/** The chart: it unfolds again for each voyage, and its rocks slide in only for a voyage New game just made. */
function Chart({ game }: { game: Game }) {
  return (
    <ChartUnfold hasVoyage={game.phase !== 'harbour'} voyageKey={game.sessionId ?? ''}>
      <SeaChart
        board={game.board}
        position={game.state?.position ?? null}
        collected={game.state?.collected ?? []}
        isNewVoyage={game.isNewVoyage}
        bump={game.voyage.bump}
      />
    </ChartUnfold>
  );
}

/** The chart and the column beside it (panel, compass, seer, readouts, messages). */
function PlayArea({ game }: { game: Game }) {
  const { voyage, phase } = game;
  return (
    <section className="play">
      <Chart game={game} />
      <div className="side">
        {phase === 'harbour' && <Quay />}
        <PhaseTransition phase={phase}>
          <PhasePanel phase={phase} board={game.board} state={game.state} />
        </PhaseTransition>
        <Compass canMove={game.canMove} isBusy={game.isBusy} focusTick={voyage.compassFocusTick} onMove={voyage.moveTo} />
        <Seer advice={voyage.advice} canAsk={game.canMove && !game.isBusy} onAsk={voyage.ask} />
        <RehearsalTools failNext={voyage.failNext} onChange={voyage.setFailNext} />
        <Readouts state={game.state} />
        <ShipsLog entries={voyage.log.entries} resumedDay={voyage.log.resumedDay} />
        <BusyIndicator isBusy={game.isBusy} />
        <MoveStatus text={voyage.statusText} />
        <ErrorNotice error={voyage.error} />
        <TryAgain visible={voyage.canTryAgain} locked={game.tryAgainLocked} onTryAgain={voyage.tryAgain} />
        {game.savedVoyageGone && <p className="resume-note">{SAVED_VOYAGE_GONE_TEXT}</p>}
        {game.savedVoyageKept && (
          <button id="forget-voyage" type="button" onClick={game.forgetSavedVoyage}>
            Forget this voyage
          </button>
        )}
        {voyage.refreshFailed && <p role="status">{REFRESH_FAILED_TEXT}</p>}
      </div>
    </section>
  );
}

export function App() {
  const game = useGame();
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
  // In the harbour the session controls come first, because a keyboard user needs them to start. Once a voyage
  // opens they come after the compass and the seer (plan row 11). The keys let React move the same elements.
  const playArea = <PlayArea key="play" game={game} />;
  const sections = game.phase === 'harbour' ? [sessionControls, playArea] : [playArea, sessionControls];
  return (
    <main data-phase={game.phase}>
      <h1>Golden Fleece Quest</h1>
      {sections}
    </main>
  );
}

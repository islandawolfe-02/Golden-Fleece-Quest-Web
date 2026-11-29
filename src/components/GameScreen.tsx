// The main screen: the chart in the centre, the provisions strip under it, the compass beside it (below it on a narrow
// screen), the seer and the phase panel. The Ship's papers drawer and Reset sit in the bar at the top.
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { useFacing } from '../game/facing';
import type { Position } from '../api/types';
import type { Game } from '../game/useGame';
import { chooseGameScreen, chooseUnfold } from '../motion/transitions';
import { PhaseTransition } from '../motion/PhaseTransition';
import { ChartUnfold } from '../motion/ChartUnfold';
import { PhasePanel } from '../panels/PhasePanel';
import { Compass } from './Compass';
import { PapersDrawer } from './PapersDrawer';
import { Readouts } from './Readouts';
import { RehearsalTools } from './RehearsalTools';
import { ResetVoyage } from './ResetVoyage';
import { SeaChart } from './SeaChart';
import { Seer } from './Seer';
import { SessionControls } from './SessionControls';
import { ShipsLog } from './ShipsLog';

function positionOf(game: Game): Position | null {
  return game.state?.position ?? null;
}

/** The chart: it unfolds again for each voyage, and its rocks slide in only for a voyage Play or Reset just made. */
function Chart({ game }: { game: Game }) {
  const voyageKey = game.sessionId ?? '';
  const position = positionOf(game);
  const { facing, strokes } = useFacing(position, voyageKey);
  return (
    <ChartUnfold hasVoyage={game.phase !== 'harbour'} voyageKey={voyageKey}>
      <SeaChart
        board={game.board}
        position={position}
        collected={game.state?.collected ?? []}
        isNewVoyage={game.isNewVoyage}
        bump={game.voyage.bump}
        facing={facing}
        strokes={strokes}
      />
    </ChartUnfold>
  );
}

/** What Reset does: ask first while the voyage is still being played (D13), else start a new voyage at once. */
function useReset(game: Game) {
  const [asking, setAsking] = useState(false);
  return {
    asking,
    onReset: () => {
      if (game.isBusy) {
        return;
      }
      if (game.phase === 'voyage') {
        setAsking(true);
      } else {
        game.newGame();
      }
    },
    onAbandon: () => {
      setAsking(false);
      game.newGame();
    },
    onKeepSailing: () => setAsking(false),
  };
}

interface GameBarProps {
  game: Game;
  showTitle: boolean;
  papersOpen: boolean;
  setPapersOpen: (open: boolean) => void;
  reset: ReturnType<typeof useReset>;
}

/** The top bar: the Ship's papers menu on the left, the name, and Reset on the right. */
function GameBar({ game, showTitle, papersOpen, setPapersOpen, reset }: GameBarProps) {
  const { voyage } = game;
  return (
    <header className="game-bar">
      <PapersDrawer open={papersOpen} onToggle={() => setPapersOpen(!papersOpen)} onClose={() => setPapersOpen(false)}>
        <SessionControls idText={game.idText} isBusy={game.isBusy} onIdChange={game.setIdText} onLoad={game.load} />
        <ShipsLog entries={voyage.log.entries} resumedDay={voyage.log.resumedDay} />
        <RehearsalTools failNext={voyage.failNext} onChange={voyage.setFailNext} />
      </PapersDrawer>
      {!showTitle && <h1 className="game-name">Golden Fleece Quest</h1>}
      <ResetVoyage isBusy={game.isBusy} asking={reset.asking} onReset={reset.onReset} onAbandon={reset.onAbandon} onKeepSailing={reset.onKeepSailing} />
    </header>
  );
}

export function GameScreen({ game, showTitle }: { game: Game; showTitle: boolean }) {
  const reduced = useReducedMotion() === true;
  const [papersOpen, setPapersOpen] = useState(false);
  const reset = useReset(game);
  const { voyage } = game;
  // An open dialog owns the keyboard: the arrow keys must not sail the Argo behind it.
  const canMove = game.canMove && !papersOpen && !reset.asking;
  return (
    <motion.div
      className="game-screen"
      initial={false}
      animate={chooseGameScreen(reduced, showTitle)}
      transition={chooseUnfold(reduced).transition}
      inert={showTitle}
    >
      <GameBar game={game} showTitle={showTitle} papersOpen={papersOpen} setPapersOpen={setPapersOpen} reset={reset} />
      <section className="stage">
        <div className="stage-centre">
          <Chart game={game} />
          <Readouts state={game.state} />
        </div>
        <div className="stage-right">
          <Compass canMove={canMove} isBusy={game.isBusy} focusTick={voyage.compassFocusTick} onMove={voyage.moveTo} />
          <PhaseTransition phase={game.phase}>
            <PhasePanel phase={game.phase} board={game.board} state={game.state} lastDirection={voyage.lastDirection} />
          </PhaseTransition>
        </div>
        <div className="stage-left">
          <Seer advice={voyage.advice} canAsk={canMove && !game.isBusy} onAsk={voyage.ask} />
        </div>
      </section>
    </motion.div>
  );
}

// The page: the title screen over the game screen, and the notices. Every supplied id stays in the page (plan 2.1);
// the game screen is always mounted and only inert while the title is up, so nothing is built twice.
import { AnimatePresence } from 'motion/react';
import { GameScreen } from './components/GameScreen';
import { Notices } from './components/Notices';
import { TitleScreen } from './components/TitleScreen';
import { useGame } from './game/useGame';
import { isFreshWreck } from './game/wreck';

export function App() {
  const game = useGame();
  // The title shows before a voyage, except while a voyage saved before a reload is being opened (owner decision D12).
  const showTitle = game.phase === 'harbour' && !game.isResuming;
  return (
    <main data-phase={game.phase} data-screen={showTitle ? 'title' : 'game'} data-wreck={isFreshWreck(game.state, game.voyage.lastDirection) ? 'fresh' : undefined}>
      <AnimatePresence>{showTitle && <TitleScreen key="title" isBusy={game.isBusy} onPlay={game.newGame} />}</AnimatePresence>
      <GameScreen game={game} showTitle={showTitle} />
      <Notices game={game} />
    </main>
  );
}

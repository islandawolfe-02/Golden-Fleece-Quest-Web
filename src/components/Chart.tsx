// The chart on the game screen: the sea chart in its unfold, with the Argo's heading and the fog of war worked out from
// the server's confirmed position. It unfolds again for each voyage, and its rocks slide in only for a voyage Play or Reset just made.
import type { Position } from '../api/types';
import { useFacing } from '../game/facing';
import { revealedFrom, useVisited } from '../game/fog';
import type { Game } from '../game/useGame';
import { ChartUnfold } from '../motion/ChartUnfold';
import { SeaChart } from './SeaChart';

function positionOf(game: Game): Position | null {
  return game.state?.position ?? null;
}

export function Chart({ game }: { game: Game }) {
  const voyageKey = game.sessionId ?? '';
  const position = positionOf(game);
  const { facing, strokes } = useFacing(position, voyageKey);
  const visited = useVisited(voyageKey, position);
  // Before a voyage there is no fog to draw: the title is on screen.
  const revealed = game.board === null || game.state === null ? null : revealedFrom(game.board, visited, position);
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
        revealed={revealed}
      />
    </ChartUnfold>
  );
}

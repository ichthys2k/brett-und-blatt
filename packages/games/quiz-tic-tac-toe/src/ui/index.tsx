import { withQuizUi } from '@brett-und-blatt/ui';
import { gameUi as inner } from '@brett-und-blatt/game-tic-tac-toe/ui';

/** Oberfläche: das Spielfeld von tic-tac-toe, darüber die Frage vor dem Zug (#796). */
export const gameUi = withQuizUi(inner);

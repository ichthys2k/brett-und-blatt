import { withQuizUi } from '@brett-und-blatt/ui';
import { gameUi as inner } from '@brett-und-blatt/game-battleship/ui';

/** Oberfläche: das Spielfeld von battleship, darüber die Frage vor dem Zug (#796). */
export const gameUi = withQuizUi(inner);

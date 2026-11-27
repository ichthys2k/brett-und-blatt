import { withQuizUi } from '@brett-und-blatt/ui';
import { gameUi as inner } from '@brett-und-blatt/game-four-in-a-row/ui';

/** Oberfläche: das Spielfeld von four-in-a-row, darüber die Frage vor dem Zug (#796). */
export const gameUi = withQuizUi(inner);

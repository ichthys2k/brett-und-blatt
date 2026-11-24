import { withQuiz } from '@brett-und-blatt/engine';
import { gameModule as inner } from '@brett-und-blatt/game-tic-tac-toe';
import { HULL } from './meta';

export * from './rules';

/** Quiz: Tic-Tac-Toe: das Spielmodul in der Quiz-Hülle (#796). */
export const gameModule = withQuiz(inner, HULL);

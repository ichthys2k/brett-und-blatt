import { withQuiz } from '@brett-und-blatt/engine';
import { gameModule as inner } from '@brett-und-blatt/game-battleship';
import { HULL } from './meta';

export * from './rules';

/** Quiz: Schiffe versenken: das Spielmodul in der Quiz-Hülle (#796). */
export const gameModule = withQuiz(inner, HULL);

import { withQuiz } from '@brett-und-blatt/engine';
import { gameModule as inner } from '@brett-und-blatt/game-four-in-a-row';
import { HULL } from './meta';

export * from './rules';

/** Quiz: Vier in einer Reihe: das Spielmodul in der Quiz-Hülle (#796). */
export const gameModule = withQuiz(inner, HULL);

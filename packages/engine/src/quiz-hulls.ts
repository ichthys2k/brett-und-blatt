import { quizHullInfo, defaultQuizHull } from './quiz-hull';
import type { GameInfo } from './types';

/*
 * Welche Spiele „Mit Fragen“ gehen (#2216, Etappe 4): eine gemeinsame Liste für Web-App, Server und VR-App. Die gehüllte Fassung
 * hat die Kennung `quiz-<id>` und entsteht beim Laden mit `withQuiz(spiel)` – es gibt dafür keine eigenen Pakete. Jedes fertige,
 * verlinkte Spiel ist dabei, außer es steht hier mit Grund.
 */

export const QUIZ_PREFIX = 'quiz-';

const REALTIME = 'Echtzeit (die Spielleitung taktet mit `systemDelayMs`): für eine Frage ist keine Pause';
const TEMPO = 'Tempospiel, alle spielen gleichzeitig um die Wette';
const OWN = 'fragt selbst schon bei jedem Zug';

export const QUIZ_EXCLUDED: Readonly<Record<string, string>> = {
  'button-quiz': REALTIME,
  'table-match': 'Gespielt wird am echten Tisch; hier wird nur das Ergebnis festgehalten.',
  'duck-rally': REALTIME,
  'einer-gegen-alle': REALTIME,
  estimate: REALTIME,
  'fruit-bell': REALTIME,
  majority: REALTIME,
  'symbol-match': REALTIME,
  tafelrunde: REALTIME,
  timeline: REALTIME,
  'tower-climb': REALTIME,
  'who-has': REALTIME,
  'wolves-sheep': REALTIME,
  ligretto: TEMPO,
  speed: TEMPO,
  bingo: TEMPO,
  'number-wall': TEMPO,
  'target-number': TEMPO,
  'category-sprint': TEMPO,
  'word-salad': TEMPO,
  'describe-duel': TEMPO,
  'bible-quiz': OWN,
  'knowledge-wheel': OWN,
  'team-relay': OWN,
  'grosser-preis': OWN,
  'treasure-ladder': OWN,
  drachenspiel: 'hat mit dem Lern-Drachenspiel eine eigene Fassung mit Fragen',
};

/** Die drei Fassungen aus dem Piloten (#796): Sie stehen weiter im Lernen-Hub und in den Klassenaufgaben. */
export const QUIZ_HUB_HULLS: readonly string[] = ['quiz-tic-tac-toe', 'quiz-four-in-a-row', 'quiz-battleship'];

/** Gibt es zu diesem Spiel die Fassung „Mit Fragen“? */
export function quizEligible(info: GameInfo): boolean {
  return !info.draft && !info.unlisted && !info.learn?.hull && !(info.id in QUIZ_EXCLUDED);
}

export const quizHullId = (gameId: string): string => `${QUIZ_PREFIX}${gameId}`;

export const isQuizHullId = (gameId: string): boolean => gameId.startsWith(QUIZ_PREFIX);

/** Das Grundspiel zu einer Kennung: für Bilder, Klänge, Figuren und Tisch, die es nur einmal gibt. */
export const baseGameId = (gameId: string): string => (isQuizHullId(gameId) ? gameId.slice(QUIZ_PREFIX.length) : gameId);

/** Steckbrief der abgeleiteten Fassung. */
export function derivedQuizInfo(info: GameInfo): GameInfo {
  const hull = quizHullInfo(info, defaultQuizHull(info));
  return { ...hull, learn: { ...hull.learn!, derived: !QUIZ_HUB_HULLS.includes(hull.id) } };
}

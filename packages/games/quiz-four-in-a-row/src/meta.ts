import { quizHullInfo } from '@brett-und-blatt/engine';
import { meta as inner } from '@brett-und-blatt/game-four-in-a-row/meta';

/**
 * Quiz: Vier in einer Reihe (Lernen-Hub #796): das Spiel in der Quiz-Hülle – vor jedem Zug eine Frage aus dem eigenen Lernstoff. Nur im Lernen-Hub
 * (`unlisted`), online spielbar. Die Regeln kommen unverändert aus `@brett-und-blatt/game-four-in-a-row`.
 */
export const HULL = { id: 'quiz-four-in-a-row', name: 'Quiz: Vier in einer Reihe', description: 'Vier in einer Reihe mit Lernstoff: Vor jedem Stein eine Frage.' };

export const meta = quizHullInfo(inner, HULL);

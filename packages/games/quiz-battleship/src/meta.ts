import { quizHullInfo } from '@brett-und-blatt/engine';
import { meta as inner } from '@brett-und-blatt/game-battleship/meta';

/**
 * Quiz: Schiffe versenken (Lernen-Hub #796): das Spiel in der Quiz-Hülle – vor jedem Zug eine Frage aus dem eigenen Lernstoff. Nur im Lernen-Hub
 * (`unlisted`), online spielbar. Die Regeln kommen unverändert aus `@brett-und-blatt/game-battleship`.
 */
export const HULL = { id: 'quiz-battleship', name: 'Quiz: Schiffe versenken', description: 'Schiffe versenken mit Lernstoff: Vor jedem Schuss eine Frage.' };

export const meta = quizHullInfo(inner, HULL);

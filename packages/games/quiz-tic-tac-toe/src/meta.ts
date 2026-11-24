import { quizHullInfo } from '@brett-und-blatt/engine';
import { meta as inner } from '@brett-und-blatt/game-tic-tac-toe/meta';

/**
 * Quiz: Tic-Tac-Toe (Lernen-Hub #796): das Spiel in der Quiz-Hülle – vor jedem Zug eine Frage aus dem eigenen Lernstoff. Nur im Lernen-Hub
 * (`unlisted`), online spielbar. Die Regeln kommen unverändert aus `@brett-und-blatt/game-tic-tac-toe`.
 */
export const HULL = { id: 'quiz-tic-tac-toe', name: 'Quiz: Tic-Tac-Toe', description: 'Tic-Tac-Toe mit Lernstoff: Vor jedem Kreuz eine Frage.' };

export const meta = quizHullInfo(inner, HULL);

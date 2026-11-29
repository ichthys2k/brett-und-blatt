/** Tischbeschreibung der Quiz-Hülle (#974): der Tisch des Grundspiels mit der Frage als Schild darüber. */
import { quizTable, type TableOf } from '@brett-und-blatt/engine';
import { table as inner } from '@brett-und-blatt/game-four-in-a-row/tisch';

export const table = quizTable(inner as TableOf);

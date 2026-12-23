/*
 * Zeichenaufgaben zum Aufladen: frei mit Finger oder Maus zeichnen, die Musterlösung ansehen und sich selbst bewerten.
 * Die Zeichnung bleibt auf dem Gerät; in die Partie geht nur „Passt“ oder „Noch nicht“.
 */
import type { QuizQuestion } from './quiz-hull';
import type { Rng } from './random';

const TASKS: readonly (readonly [question: string, solution: string])[] = [
  ['Zeichne eine Uhr, die 3 Uhr zeigt.', 'figur:uhr(3; 0)'],
  ['Zeichne eine Uhr, die halb 8 zeigt.', 'figur:uhr(7; 30)'],
  ['Zeichne eine Uhr, die Viertel nach 10 zeigt.', 'figur:uhr(10; 15)'],
  ['Zeichne eine Uhr, die Viertel vor 2 zeigt.', 'figur:uhr(1; 45)'],
  ['Zeichne ein Rechteck, das doppelt so breit wie hoch ist.', 'figur:rechteck(6; 3)'],
  ['Zeichne ein Quadrat.', 'figur:rechteck(4; 4)'],
  ['Zeichne einen rechten Winkel.', 'figur:winkel(90)'],
  ['Zeichne einen Winkel von 45°.', 'figur:winkel(45)'],
  ['Zeichne einen stumpfen Winkel von ungefähr 135°.', 'figur:winkel(135)'],
  ['Zeichne einen Kreis und male die Hälfte aus.', 'figur:bruchkreis(1; 2)'],
  ['Zeichne einen Kreis und male drei Viertel aus.', 'figur:bruchkreis(3; 4)'],
  ['Zeichne drei Säulen: 2, 5 und 3 hoch.', 'figur:saeulen(2; 5; 3)'],
];

/** Alle Zeichenaufgaben in gemischter Reihenfolge; „Passt“ (0) zählt als richtig. */
export const drawingTasks = (rng: Rng): QuizQuestion[] =>
  rng.shuffle(TASKS.map(([question, drawing], i): QuizQuestion => ({ id: `draw:${i}`, question, options: ['Passt', 'Noch nicht'], correct: 0, drawing })));

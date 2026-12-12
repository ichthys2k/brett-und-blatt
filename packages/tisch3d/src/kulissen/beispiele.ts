/**
 * Beispielspiele je Tischart für die Schauseite `#/kulissen` (#1498 K3): Wer eine Kulisse entwirft, sieht
 * sie dort an echten Tischen – klein und groß, mit wenigen und vielen Plätzen. Die Tischart jedes Eintrags
 * prüft `apps/web/test/kulissen.test.ts`.
 */
import type { TableKind } from './types';

export const BACKDROP_SAMPLE_GAMES: Record<TableKind, readonly string[]> = {
  brett: ['tic-tac-toe', 'checkers', 'reversi', 'mill', 'go', 'whisper-wood'],
  stern: ['chinese-checkers'],
  gestell: ['four-in-a-row'],
  wuerfel: ['ludo', 'maexle', 'kniffel'],
  lege: ['scrabble', 'dominoes', 'monastery-garden'],
  plaetze: ['battleship', 'low-flight'],
  karten: ['mau-mau', 'skat', 'poker', 'fruit-bell'],
  kampf: ['drachenspiel'],
  ohne: ['word-salad', 'bible-quiz'],
};

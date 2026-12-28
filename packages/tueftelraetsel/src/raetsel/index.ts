/** Alle Rätsel nach Kapitel. Neue kommen in die Datei ihres Kapitels. */
import type { Riddle } from '../types';
import { CHAPTER_1 } from './kapitel-1';
import { CHAPTER_2 } from './kapitel-2';
import { CHAPTER_3 } from './kapitel-3';
import { CHAPTER_4 } from './kapitel-4';
import { CHAPTER_5 } from './kapitel-5';
import { CHAPTER_6 } from './kapitel-6';
import { CHAPTER_7 } from './kapitel-7';
import { CHAPTER_8 } from './kapitel-8';

export const RIDDLES: readonly Riddle[] = [CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4, CHAPTER_5, CHAPTER_6, CHAPTER_7, CHAPTER_8].flat();

export function riddleOf(id: string): Riddle {
  const riddle = RIDDLES.find((r) => r.id === id);
  if (!riddle) throw new Error(`Unbekanntes Rätsel: ${id}`);
  return riddle;
}

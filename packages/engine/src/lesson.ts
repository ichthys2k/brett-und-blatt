/**
 * Geführter Einstieg mit vorbereiteter Stellung (#2384): Ein Spiel beschreibt ein paar kurze Lektionen. Jede baut ihre
 * Stellung aus den eigenen Regeln, erklärt sie in ein, zwei Sätzen und nennt den Zug, den man finden soll. Die
 * Oberfläche zeigt dafür das gewöhnliche Spielbrett; nichts davon geht an den Server oder wird gespeichert.
 */
import { sameValue } from './canonical';
import { isLegalMove } from './module-helpers';
import type { GameEvent, GameModule, SeatId } from './types';

export interface Lesson<S = any, M = any> {
  id: string;
  title: string;
  /** Erklärung und Aufgabe. */
  text: string;
  /** Baut die Stellung; reines JSON wie jeder Spielstand. */
  position: () => S;
  /** Platz, der lernt (sonst 0). */
  seat?: SeatId;
  /** Ein richtiger Zug („Zeig mir den Zug“). Fehlt er, ist die Lektion nur eine Erklärung. */
  solution?: M;
  /** Welche Züge sonst noch gelten; ohne Angabe zählt nur `solution`. */
  accepts?: (move: M, state: S) => boolean;
  /** Rückmeldung nach dem richtigen Zug. */
  success: string;
  /** Rückmeldung nach einem anderen Zug. */
  retry?: string;
}

export interface LessonSet<S = any, M = any> {
  id: string;
  /** Beschriftung des Knopfs auf der Spielseite, z. B. „Einstieg“. */
  title: string;
  /** Zeile darunter. */
  hint: string;
  /** Plätze am Tisch. */
  seats: number;
  /** Namen am Tisch; ohne Angabe „Du“ und „Gegenüber“. */
  names?: readonly string[];
  lessons: readonly Lesson<S, M>[];
}

export function lessonAccepts<S, M>(lesson: Lesson<S, M>, move: M, state: S): boolean {
  return lesson.accepts ? lesson.accepts(move, state) : lesson.solution !== undefined && sameValue(move, lesson.solution);
}

/** Führt den Zug aus, wenn er erlaubt und gesucht ist; sonst `null`, die Stellung bleibt. */
export function playLesson<S, M>(module: GameModule<S, M, any>, lesson: Lesson<S, M>, state: S, move: M): { state: S; events: GameEvent[] } | null {
  const seat = lesson.seat ?? 0;
  if (!isLegalMove(module, state, seat, move) || !lessonAccepts(lesson, move, state)) return null;
  return module.applyMove(state, seat, move);
}

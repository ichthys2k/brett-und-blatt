/*
 * Rundenserie mit Tischstand (#2358): beim Aufbau wählbar eine, drei oder fünf Runden. Zwischen den Runden rücken die
 * Plätze um eins weiter, damit jede Runde jemand anderes beginnt; der Stand zählt deshalb je Person, nicht je Platz.
 * Reine Funktionen für die lokale Spielleitung und den Raum. Gespeichert wird nur, was zur laufenden Partie gehört.
 * (Nicht zu verwechseln mit `series.ts`, dem Geben der Stichspiele, und mit „Best of N“ im Turnier.)
 */
import type { Result, SeatId } from './types';

export const SERIES_ROUND_CHOICES = [1, 3, 5] as const;

export interface RoundSeries {
  /** Wie viele Runden gespielt werden (3 oder 5). */
  rounds: number;
  /** Laufende Runde, ab 1. */
  round: number;
  /** Rundensiege je Person; der Index ist ihr Platz in Runde 1. */
  wins: number[];
}

/** Der Tischstand, wie ihn die Oberfläche zeigt: alles nach den Plätzen der laufenden Runde. */
export interface SeriesTally {
  rounds: number;
  round: number;
  wins: number[];
  /** Die letzte Runde ist zu Ende. */
  done: boolean;
  /** Gesamtsieger (mehrere bei Gleichstand); leer, solange die Serie läuft oder wenn niemand eine Runde gewonnen hat. */
  champions: SeatId[];
}

export function isSeriesRounds(value: unknown): value is 3 | 5 {
  return value === 3 || value === 5;
}

export function newRoundSeries(rounds: number, players: number): RoundSeries {
  return { rounds, round: 1, wins: Array.from({ length: players }, () => 0) };
}

/** Sitzordnung der nächsten Runde: alle rücken um eins vor. */
export function rotateSeats<T>(seats: readonly T[]): T[] {
  return seats.length > 0 ? [...seats.slice(1), seats[0]!] : [];
}

/** Welche Person (Index in `wins`) sitzt in dieser Runde auf diesem Platz? */
const playerAt = (series: RoundSeries, seat: SeatId): number => (seat + series.round - 1) % series.wins.length;

/** Stand einschließlich des Ergebnisses der laufenden Runde. Jeder Sieger bekommt einen Punkt, ein Remis keinen. */
function countRound(series: RoundSeries, result: Result): number[] {
  const wins = [...series.wins];
  if (result.kind === 'win') for (const seat of result.winners) wins[playerAt(series, seat)]!++;
  return wins;
}

/** Die nächste Runde nach einem Ergebnis; die Plätze müssen dazu mit `rotateSeats` weiterrücken. */
export function nextRound(series: RoundSeries, result: Result): RoundSeries {
  return { rounds: series.rounds, round: series.round + 1, wins: countRound(series, result) };
}

export function seriesTally(series: RoundSeries, result: Result | null): SeriesTally {
  const byPlayer = result ? countRound(series, result) : series.wins;
  const wins = series.wins.map((_, seat) => byPlayer[playerAt(series, seat)]!);
  const done = result !== null && series.round >= series.rounds;
  const best = Math.max(0, ...wins);
  const champions = done && best > 0 ? wins.flatMap((n, seat) => (n === best ? [seat] : [])) : [];
  return { rounds: series.rounds, round: series.round, wins, done, champions };
}

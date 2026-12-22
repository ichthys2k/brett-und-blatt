import type { ClockReading, GameEvent, SeatId } from '@brett-und-blatt/engine';

/*
 * Deutlicher Zughinweis (#2212): reine Regeln, wann der Spieltisch sich meldet. Anzeige in
 * `components/TurnAlert.tsx`, Klänge in `useGameSounds.ts`.
 */

/** So lange müssen die anderen gebraucht haben, damit Band und Zugton kommen – sonst nerven sie bei schnellen Bots. */
export const WAITED_MS = 2_500;
/** Nach so langer Zeit ohne jede Eingabe meldet sich der Tisch noch einmal. */
export const REMIND_AFTER_MS = 8_000;
/** Ab dieser Restzeit warnt die Uhr höchstens … */
const WARN_MS = 10_000;
/** … bei kurzen Zügen erst im letzten Teil, damit auch 5- und 10-Sekunden-Züge eine Warnung haben. */
const WARN_SHARE = 0.4;

/** Was am Zug wirklich noch übrig ist: Zugzeit samt Zeitbank, sonst die angezeigte Zeit. null: keine laufende Uhr. */
export function turnTimeLeft(clock: ClockReading | null): number | null {
  if (!clock || !clock.running || clock.leftMs === null) return null;
  return clock.kind === 'perMove' ? clock.leftMs + (clock.bankLeftMs ?? 0) : clock.leftMs;
}

/** Ab welcher Restzeit gewarnt wird. */
export function warnAtMs(clock: ClockReading): number {
  if (clock.kind !== 'perMove' || clock.usingBank || clock.extra || clock.leftMs === null || clock.fraction <= 0) return WARN_MS;
  return Math.min(WARN_MS, (clock.leftMs / clock.fraction) * WARN_SHARE);
}

/** Ganze Sekunden für den Countdown am Tisch; null, solange noch genug Zeit ist. */
export function countdownSeconds(clock: ClockReading | null): number | null {
  const left = turnTimeLeft(clock);
  if (!clock || left === null || left > warnAtMs(clock)) return null;
  return Math.ceil(left / 1000);
}

/** Meldungen der Spielleitung, die diesen Platz betreffen. */
export function turnEventFor(events: readonly GameEvent[], seats: readonly SeatId[]): { kind: 'extra' } | { kind: 'timeout'; label: string | null } | null {
  for (const event of events) {
    if (typeof event.seat !== 'number' || !seats.includes(event.seat)) continue;
    if (event.type === 'extraTime') return { kind: 'extra' };
    if (event.type === 'timeoutMove') return { kind: 'timeout', label: typeof event.label === 'string' ? event.label : null };
  }
  return null;
}

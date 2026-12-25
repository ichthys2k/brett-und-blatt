/**
 * Zughinweis in der Brille, wie `TurnAlert` der Web-App (#2212): wann das Band, der Countdown und die
 * Meldungen zu Extrazeit und Zeitablauf erscheinen. Reine Rechnung, Test `tests/xr-rundenende.test.ts`.
 */
import type { ClockReading } from '@brett-und-blatt/engine';
import { turnTimeLeft, warnAtMs } from '../../../web/src/lib/turnAlert';

export { REMIND_AFTER_MS, WAITED_MS, turnEventFor } from '../../../web/src/lib/turnAlert';

/** Sekunden bis zum Zeitablauf, seit der letzten Nachricht (`elapsed`) weitergezählt; `null`, solange genug Zeit ist. */
export function countdownNow(clock: ClockReading | null | undefined, elapsed: number): number | null {
  const left = turnTimeLeft(clock ?? null);
  if (!clock || left === null) return null;
  const now = Math.max(0, left - elapsed);
  return now <= warnAtMs(clock) ? Math.ceil(now / 1000) : null;
}

/** Band beim Zugbeginn: beim ersten Zug und wenn die anderen länger gebraucht haben. */
export function bannerDue(turnEndedAt: number | null, now: number, waited: number): boolean {
  return turnEndedAt === null || now - turnEndedAt >= waited;
}

export const timeoutText = (label: string | null): string => (label ? `⏱ Zeit um – gezogen: ${label}` : '⏱ Zeit um – der Computer hat gezogen.');
export const EXTRA_TEXT = (seconds: number): string => `⏳ +${seconds} s Extrazeit!`;

import { bookGolden, dayKey, goldenToday, production, type BrezelbachState } from './state';

/*
 * Goldene Brezel (#883): Ab und zu liegt eine goldene Brezel in der Backstube; wer sie antippt, bekommt immer gleich
 * viel – 5 Minuten Produktion. Kindgerecht: kein Zufall in der Wirkung, kein Countdown, wer sie verpasst, verliert nichts,
 * höchstens `GOLDEN_PER_DAY` am Tag. Die Wartezeiten und die Stelle würfelt allein die Seite (das Paket bleibt rein).
 */

/** Wirkung: so viele Sekunden Produktion sofort. */
export const GOLDEN_SECONDS = 5 * 60;
export const GOLDEN_MIN_PRETZELS = 50;
export const GOLDEN_PER_DAY = 6;
/** So lange liegt sie in der Backstube (ms). */
export const GOLDEN_SHOW_MS = 60_000;
/** Abstand nach dem Öffnen der Seite bzw. nach einer abgeholten (ms, sichtbare Zeit). */
export const GOLDEN_GAP_MS = [4 * 60_000, 8 * 60_000] as const;
/** Abstand nach einer verpassten (ms). */
export const GOLDEN_RETRY_MS = [2 * 60_000, 4 * 60_000] as const;
/** Feste Stellen um die große Brezel. */
export const GOLDEN_SLOTS = 5;

export function canClaimGolden(state: BrezelbachState, now: number): boolean {
  return goldenToday(state, dayKey(now)) < GOLDEN_PER_DAY;
}

/** Was die goldene Brezel jetzt bringt: 5 Minuten Produktion, mindestens 50. */
export function goldenValue(state: BrezelbachState, now: number): number {
  return Math.max(production(state, now) * GOLDEN_SECONDS, GOLDEN_MIN_PRETZELS);
}

/** Holt eine goldene Brezel ab; über der Tagesgrenze bleibt der Stand unverändert und es gibt nichts. */
export function claimGolden(state: BrezelbachState, deviceId: string, now: number): { state: BrezelbachState; pretzels: number } {
  if (!canClaimGolden(state, now)) return { state, pretzels: 0 };
  const pretzels = goldenValue(state, now);
  return { state: bookGolden(state, deviceId, dayKey(now), pretzels), pretzels };
}

/** Wartezeit bis zur nächsten aus einer Zahl 0..1 (der Zufall kommt von außen). */
export function goldenDelay(r: number, missed: boolean): number {
  const [min, max] = missed ? GOLDEN_RETRY_MS : GOLDEN_GAP_MS;
  return Math.round(min + Math.min(1, Math.max(0, r)) * (max - min));
}

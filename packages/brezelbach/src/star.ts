import { CRIB_FIGURES, type CribFigure } from './crib';
import { DAILY_CAP_SECONDS, MIN_PRETZELS_PER_MINUTE } from './reward';
import { bookStar, cribOf, dayKey, production, secondsOn, starsOn, type BrezelbachState } from './state';

/*
 * Der Stern von Bethlehem (W6, #891): In der Saison zieht ab und zu ein Stern durchs Bild. Wer ihn antippt, bekommt
 * Festbrezeln (10 Minuten Produktion, mindestens 5 Brezeln je Minute, innerhalb der Tagesration) und findet manchmal eine
 * Krippenfigur. Kindgerecht: kein Zufall in der Wirkung (jeder vierte Stern bringt die nächste Figur), kein Countdown, wer
 * ihn verpasst, verliert nichts, höchstens `STAR_PER_DAY` am Tag. Wartezeiten und Flughöhe würfelt allein die Seite.
 */

export const STAR_SECONDS = 10 * 60;
export const STAR_PER_DAY = 6;
/** Jeder so-vielte Stern (über alle Tage) bringt eine Krippenfigur. */
export const STAR_FIGURE_EVERY = 4;
/** So lange zieht der Stern über die Kopfzeile (ms). */
export const STAR_FLIGHT_MS = 18_000;
/** Abstand nach dem Öffnen der Seite (ms, sichtbare Zeit). */
export const STAR_GAP_MS = [5 * 60_000, 10 * 60_000] as const;
/** Abstand nach einem abgeholten Stern. */
export const STAR_GAP_AFTER_MS = [8 * 60_000, 15 * 60_000] as const;
/** Abstand nach einem verpassten Stern. */
export const STAR_RETRY_MS = [3 * 60_000, 6 * 60_000] as const;

/** Wartezeit aus einer Zahl 0..1 (der Zufall kommt von außen). */
export function starDelay(r: number, kind: 'first' | 'after' | 'missed'): number {
  const [min, max] = kind === 'first' ? STAR_GAP_MS : kind === 'after' ? STAR_GAP_AFTER_MS : STAR_RETRY_MS;
  return Math.round(min + Math.min(1, Math.max(0, r)) * (max - min));
}

/** Kann heute noch ein Stern abgeholt werden (Tagesgrenze, Tagesration mit mindestens einer Minute Rest)? */
export function canClaimStar(state: BrezelbachState, now: number): boolean {
  const day = dayKey(now);
  return starsOn(state, day) < STAR_PER_DAY && DAILY_CAP_SECONDS - secondsOn(state, day) >= 60;
}

/** Die Krippenfigur, die der nächste Stern bringt (nur jeder vierte); `null`, wenn keine oder alle gefunden. */
export function nextStarFigure(state: BrezelbachState, starsSoFar: number, withFigures = true): CribFigure | null {
  if (!withFigures || (starsSoFar + 1) % STAR_FIGURE_EVERY !== 0) return null;
  const have = cribOf(state);
  return CRIB_FIGURES.find((f) => (have & f.bit) === 0) ?? null;
}

export interface StarReward {
  seconds: number;
  pretzels: number;
  figure: CribFigure | null;
}

/** Holt einen Stern ab; über der Tagesgrenze bleibt der Stand unverändert. */
export function claimStar(state: BrezelbachState, deviceId: string, now: number, starsSoFar: number, withFigures = true): { state: BrezelbachState; reward: StarReward | null } {
  if (!canClaimStar(state, now)) return { state, reward: null };
  const day = dayKey(now);
  const seconds = Math.min(STAR_SECONDS, DAILY_CAP_SECONDS - secondsOn(state, day));
  const pretzels = Math.max(production(state, now) * seconds, (MIN_PRETZELS_PER_MINUTE * seconds) / 60);
  const figure = nextStarFigure(state, starsSoFar, withFigures);
  return { state: bookStar(state, deviceId, day, seconds, pretzels, figure?.bit ?? 0), reward: { seconds, pretzels, figure } };
}

/*
 * Kurze Schübe der goldenen Brezel (#925): Ofenglut (alle Gebäude backen mehr) und Flinke Hände (jeder Klick bringt
 * mehr). Gespeichert wird je Gerät und Art nur das Ende (ms), beim Abgleich gilt das spätere – wie bei den Zunfttagen.
 * Eigenes Modul ohne Abhängigkeiten, damit `state.ts` die Faktoren nutzen kann, ohne `golden.ts` zu importieren.
 */

export const GOLDEN_BOOSTS = ['glow', 'hands'] as const;
export type GoldenBoost = (typeof GOLDEN_BOOSTS)[number];

/** Ofenglut: alle Gebäude backen so viel mehr … */
export const GLOW_FACTOR = 3;
/** … so lange. */
export const GLOW_MS = 60_000;
/** Flinke Hände: jeder Klick bringt so viel mehr … */
export const HANDS_FACTOR = 10;
/** … so lange. */
export const HANDS_MS = 20_000;

export const BOOST_FACTOR: Readonly<Record<GoldenBoost, number>> = { glow: GLOW_FACTOR, hands: HANDS_FACTOR };
export const BOOST_MS: Readonly<Record<GoldenBoost, number>> = { glow: GLOW_MS, hands: HANDS_MS };

/** Ein Schub, der schon läuft, verlängert sich, aber höchstens auf so viele Dauern voraus. */
export const BOOST_MAX_AHEAD = 3;

export const isGoldenBoost = (value: string): value is GoldenBoost => (GOLDEN_BOOSTS as readonly string[]).includes(value);

/** Neues Ende eines Schubs, wenn jetzt eine goldene Brezel dazukommt. Rein. */
export function extendBoost(kind: GoldenBoost, currentUntil: number, now: number, scale = 1): number {
  const ms = BOOST_MS[kind] * scale;
  return Math.min(Math.max(now, currentUntil) + ms, now + BOOST_MAX_AHEAD * ms);
}

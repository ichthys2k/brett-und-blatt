import type { ToolTier } from './werkzeug';
import { GEAR_KEYS, TOOL_FACTOR, TOOL_KEYS, gearParts, isGearKey, isToolKey, toolParts, type GearKey, type GearKind, type ToolKey } from './werkzeug';

/*
 * Ausrüstung des Überlebensmodus (#2230, Etappe 2): Kraft, Reichweite und Takt als Daten – ohne three, React und DOM.
 * Alles hier wirkt nur auf Klötzchen-Wesen (`canHit` in `ueberleben.ts`), nie auf Personen, Tiere, Bewohner oder Blöcke.
 */

export interface StrikeStats {
  /** Punkte je Treffer (Mut des Wesens). */
  power: number;
  /** Reichweite in Blöcken ab der Mitte der Figur. */
  reach: number;
  /** Pause zwischen zwei Schlägen in Sekunden. */
  cooldown: number;
  /** So weit rutscht ein getroffenes Wesen zurück (Blöcke). */
  push: number;
}

export type Held = ToolKey | GearKey | null;

const HAND: StrikeStats = { power: 1, reach: 2.6, cooldown: 0.45, push: 0.5 };
const GEAR: Readonly<Record<GearKind, StrikeStats>> = {
  schwert: { power: 2, reach: 3, cooldown: 0.35, push: 0.6 },
  schlaegel: { power: 3, reach: 2.8, cooldown: 0.9, push: 2.4 },
  speer: { power: 2, reach: 4.5, cooldown: 0.55, push: 0.9 },
  // Bogen und Schild in der Hand schubsen wie die bloße Hand; der Bogen wirkt über seine Pfeile.
  bogen: HAND,
  schutzschild: HAND,
};

/** Alle Werkzeuge treffen Wesen (Entscheidung „Alle Werkzeuge“), die Ausrüstung kann es besser. */
export function strikeStats(held: Held): StrikeStats {
  if (!held) return HAND;
  if (isToolKey(held)) return { ...HAND, power: TOOL_FACTOR[toolParts(held).tier], reach: 2.8 };
  const { kind, tier } = gearParts(held);
  const base = GEAR[kind];
  return kind === 'bogen' || kind === 'schutzschild' ? base : { ...base, power: base.power * TOOL_FACTOR[tier] };
}

/** Halbe Breite des Schlags: Kosinus des Winkels zwischen Blick und Wesen. */
export const STRIKE_CONE = Math.cos((40 * Math.PI) / 180);
/** Schwert: so lange halten (Sekunden), dann folgt der Rundschwung. */
export const SPIN_HOLD = 0.7;
export const SPIN_COOLDOWN = 0.9;
export const SPIN_PUSH = 1.6;

/** Bogen: so lange spannen bis zur vollen Kraft; darunter fällt der Pfeil kürzer und schwächer aus. */
export const BOW_DRAW = 0.9;
export const BOW_MIN = 0.2;
export const BOW_COOLDOWN = 0.3;
export const arrowPower = (tier: ToolTier, draw: number): number => 2 * TOOL_FACTOR[tier] * (0.4 + 0.6 * Math.min(1, Math.max(0, draw)));
export const arrowSpeed = (draw: number): number => 12 + 14 * Math.min(1, Math.max(0, draw));

/** Öffnung des Schilds je Stufe in Grad: höhere Stufen decken breiter. */
export const SHIELD_ANGLE: Readonly<Record<ToolTier, number>> = { holz: 100, stein: 130, erz: 170 };

/** Hält der Schild einen Schubser aus dieser Richtung auf? `look` und `from` zeigen von der Figur weg (x, z). */
export function shieldBlocks(tier: ToolTier, look: readonly [number, number], from: readonly [number, number]): boolean {
  const l = Math.hypot(look[0], look[1]) * Math.hypot(from[0], from[1]);
  if (l < 1e-6) return true;
  return (look[0] * from[0] + look[1] * from[1]) / l >= Math.cos((SHIELD_ANGLE[tier] * Math.PI) / 360);
}

type Stock = Readonly<Partial<Record<string, number>>>;
const owns = (beutel: Stock, key: string): boolean => (beutel[key] ?? 0) > 0;

/** Bester Schutzschild im Beutel. */
export function bestShield(beutel: Stock): GearKey | null {
  return (['erz', 'stein', 'holz'] as const).map((t) => `schutzschild-${t}` as GearKey).find((k) => owns(beutel, k)) ?? null;
}

/** Womit man schlägt, wenn ein Block (oder nichts) gewählt ist: das kräftigste Schwert oder Werkzeug im Beutel, sonst die Hand. */
export function bestStriker(beutel: Stock): Held {
  let best: Held = null;
  for (const key of [...GEAR_KEYS.filter((k) => gearParts(k).kind === 'schwert'), ...TOOL_KEYS]) {
    if (owns(beutel, key) && strikeStats(key).power > strikeStats(best).power) best = key;
  }
  return best;
}

/** Wie satt etwas macht (von zehn). */
export const FOOD: Readonly<Partial<Record<string, number>>> = { beere: 2, gebaeck: 5 };
export const isFood = (item: string | null | undefined): boolean => Boolean(item && FOOD[item]);
/** Was in der Hand das Abbauen ersetzt: Ausrüstung und Essen. */
export const isHandGear = (item: string | null | undefined): boolean => isGearKey(item) || isFood(item);

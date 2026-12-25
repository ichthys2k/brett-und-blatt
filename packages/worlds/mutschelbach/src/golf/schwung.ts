/*
 * Bewegungsablauf eines Abschlags im Minigolf-Park: ein Pendelschwung um die Schultern. Winkel in Radiant, positiv =
 * ausgeholt (gegen die Schlagrichtung), negativ = durchgeschwungen. Nur Rechnung, ohne three.
 */

/** So lange nach dem Loslassen trifft der Schläger den Ball; erst dann rollt er los. */
export const TREFF_MS = 260;
const FOLGE_MS = 340;
/** So lange nach dem Loslassen bleibt die Figur im Schwung stehen und schaut dem Ball nach. */
export const NACHSCHAUEN_MS = 1300;

/** Wie weit bei dieser Kraft (0–100) ausgeholt wird. */
export function ausholWinkel(kraft: number): number {
  const p = Math.max(0, Math.min(100, kraft)) / 100;
  return 0.3 + 1.45 * p;
}

/** Winkel `ms` Millisekunden nach dem Loslassen, ausgeholt bis `von`. */
export function schwungWinkel(ms: number, von: number): number {
  // Zum Ball hin immer schneller.
  if (ms < TREFF_MS) return von * (1 - (Math.max(0, ms) / TREFF_MS) ** 2.2);
  const u = Math.min(1, (ms - TREFF_MS) / FOLGE_MS);
  return -(von * 1.05 + 0.15) * Math.sin((u * Math.PI) / 2);
}

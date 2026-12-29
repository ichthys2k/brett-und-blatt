/**
 * Holz aus der Welt außerhalb des Wäldchens: Gemerkt wird nur, welche Bäume gerade fehlen oder angeschlagen sind. Nach einem Tag ist
 * alles nachgewachsen und der Eintrag fällt weg. Nur ganze Zahlen und feste Reihenfolge, damit alle Geräte einer Gruppe dasselbe rechnen.
 */
import { RESPROUT } from '@brett-und-blatt/gelaende';

/** Stamm in Dezimetern der Welt, Takt des letzten Schlags (Uhr des Walds), schon geschlagene Kraft; 0 = gefällt. */
export type WildCut = readonly [x: number, z: number, since: number, work: number];

export const WILD_REGROWTH = RESPROUT;
/** Wer mehr fällt, bei dem wachsen die ältesten früher nach. */
export const MAX_WILD_CUTS = 2_000;

const order = (a: WildCut, b: WildCut): number => a[2] - b[2] || a[0] - b[0] || a[1] - b[1];

/** Ohne Nachgewachsenes und Überzähliges. Ändert sich nichts, bleibt es dieselbe Liste. */
export function freshCuts(cuts: readonly WildCut[], now: number): readonly WildCut[] {
  const kept = cuts.filter(([, , since]) => now - since < WILD_REGROWTH);
  return kept.length === cuts.length && kept.length <= MAX_WILD_CUTS ? cuts : kept.slice(-MAX_WILD_CUTS);
}

export const cutAt = (cuts: readonly WildCut[], x: number, z: number): WildCut | undefined => cuts.find((c) => c[0] === x && c[1] === z);

/** Merkt einen Schlag; `work` 0 = der Baum ist gefallen. */
export const withCut = (cuts: readonly WildCut[], x: number, z: number, now: number, work: number): readonly WildCut[] =>
  freshCuts([...cuts.filter((c) => c[0] !== x || c[1] !== z), [x, z, now, work] as const].sort(order), now);

/** Prüft fremde Daten; die Reihenfolge schließt Doppeltes im selben Takt aus, alles übrige der Vergleich der Orte. */
export function validCuts(v: unknown): v is readonly WildCut[] {
  if (!Array.isArray(v) || v.length > MAX_WILD_CUTS) return false;
  const seen = new Set<string>();
  return v.every((row: unknown, n) => {
    if (!Array.isArray(row) || row.length !== 4 || !row.every((e) => Number.isSafeInteger(e)) || row[2] < 0 || row[3] < 0) return false;
    const key = `${row[0]},${row[1]}`;
    if (seen.has(key) || (n > 0 && order(v[n - 1] as WildCut, row as unknown as WildCut) >= 0)) return false;
    seen.add(key);
    return true;
  });
}

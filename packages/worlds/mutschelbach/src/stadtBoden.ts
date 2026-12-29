/*
 * Boden einer gemeinsamen Stadt zum Mitrechnen am Spieleserver (`apps/server/src/stadtwelt.ts`), ohne Oberfläche und Figuren.
 * Der Server sieht nur `stadtBoden.typen.d.ts`: Sonst müsste seine Typprüfung die Browser-Typen der halben Welt kennen.
 */
import { DigCity } from '@brett-und-blatt/graben';
import { loadWorksite, plotCentre, type Journal, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';
import { DEPOSITS } from './grabgebiete';
import { DIG_VERSIONS, digPlace, freshDigSite, withArea } from './graben';
import { LANDSCHAFTSZIELE } from './reiseziele';
import { STADT_R } from './spec';
import { holeSpielWelt } from './welt';

/** Steigt, wenn sich am gemeinsamen Rechnen etwas ändert; ein Gerät mit einer anderen Fassung muss neu laden. */
export const CITY_RULES = `${DIG_VERSIONS.ground}.${DIG_VERSIONS.strata}.1`;

/** Einmal je Isolate: Die Welt ist für alle Städte dieselbe, und sie zu erzeugen dauert. */
let ground: { welt: ReturnType<typeof holeSpielWelt>; place: ReturnType<typeof digPlace> } | null = null;
function home() {
  if (!ground) {
    const welt = holeSpielWelt();
    ground = { welt, place: digPlace(welt, DEPOSITS) };
  }
  return ground;
}

export const firstCity = (id: string): Worksite => freshDigSite(home().welt, id, DEPOSITS);

export function buildCity(entries: SavedWorksite, base: LivePoint, journal: Journal): CityWorld<unknown> {
  const { welt, place } = home();
  const read = loadWorksite(entries, DIG_VERSIONS);
  if (!read.ok) throw new Error(`Der Stand der Stadt lässt sich nicht lesen: ${read.reason}`);
  return new DigCity(withArea(welt, read.worksite, DEPOSITS), place, base, journal) as CityWorld<unknown>;
}

/** Der bekannte Ort, der einem Feld des Protokolls am nächsten liegt, damit die Leitung weiß, wo sie nachsehen kann. */
export function placeName(plot: string): string {
  const [x, z] = plotCentre(plot);
  if (Math.max(Math.abs(x), Math.abs(z)) <= STADT_R) return 'Mutschelbach';
  const far = (at: readonly [number, number]) => Math.hypot(at[0] - x, at[1] - z);
  let best = { name: 'Mutschelbach', d: far([0, 0]) };
  for (const { name, plaetze } of LANDSCHAFTSZIELE) {
    const d = Math.min(...plaetze.map(far));
    if (d < best.d) best = { name, d };
  }
  return best.name;
}

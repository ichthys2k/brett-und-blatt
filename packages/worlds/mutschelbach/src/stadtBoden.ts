/*
 * Boden einer gemeinsamen Stadt (#2577), ohne Oberfläche und Figuren. Mit der Fabrik zusammen rechnet ihn
 * `packages/fabrik-gelaende/src/stadt.ts`, für den Spieleserver und für die Geräte.
 */
import { plotCentre, type Worksite } from '@brett-und-blatt/werkort';
import { DEPOSITS } from './grabgebiete';
import { DIG_VERSIONS, digPlace, freshDigSite, withArea } from './graben';
import { LANDSCHAFTSZIELE } from './reiseziele';
import { ERSATZPLAETZE } from './stadtNeu/anliegen';
import { STADT_R } from './spec';
import { holeUrWelt } from './welt';

export { DIG_VERSIONS };

/** Einmal je Programm: Die Welt ist für alle Städte dieselbe, und sie zu erzeugen dauert. */
let ground: { welt: ReturnType<typeof holeUrWelt>; place: ReturnType<typeof digPlace> } | null = null;
function home() {
  if (!ground) {
    const welt = holeUrWelt();
    // Die Aufträge, die in der neuen Stadt lägen, zählen auch an ihrem Ersatzplatz davor (`stadt=neu`).
    ground = { welt, place: { ...digPlace(welt, DEPOSITS), jobsElsewhere: ERSATZPLAETZE } };
  }
  return ground;
}

/** Gelände und Grabregeln der unveränderten Welt. */
export const cityPlace = () => home().place;
/** Neue Stadt mit den Lagern am Start, noch ohne Fabrik. */
export const freshCity = (id: string): Worksite => freshDigSite(home().welt, id, DEPOSITS);
/** Ergänzt Gebiete, die seit dem letzten Sichern dazukamen. */
export const wholeCity = (worksite: Worksite): Worksite => withArea(home().welt, worksite, DEPOSITS);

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

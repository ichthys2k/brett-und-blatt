/*
 * Bausperre der neuen Stadt (`stadt=neu`, #2577): In der Mauer, unter den Häuserzeilen, auf dem Kirchberg und auf den
 * Plätzen gleich davor setzt niemand Neues, auf derselben Fläche wie beim Graben (`stadtFlaeche`). Das gilt auch für neue
 * Gleise und neue Großprojekte (`cityPlace`); nur die Marienkirche bleibt, wie sie ist.
 *
 * Gesperrt wird nur die Hand auf diesem Gerät, nicht der Kern: Gespeicherte Bauten, laufende Baustellen, nachgespielte Züge
 * anderer und der Spieleserver (ohne Schalter) bleiben, wie sie sind. Darum prüft `Hill` selbst das nicht.
 */
import type { Track } from '@brett-und-blatt/bahn';
import { BUILDINGS } from '@brett-und-blatt/fabrik';
import { CELL_M, TILE_CELLS } from '@brett-und-blatt/gelaende';
import type { DigCommand } from '@brett-und-blatt/graben';
import { stadtFlaeche } from '@brett-und-blatt/world-mutschelbach/stadt-neu';
import { AREA_SIDE } from './area';
import { aenderungFuer, type Zug } from './echazwerk/zug';
import type { Hill } from './hill';
import type { ProjectId } from './projects';
import type { SiteCommand } from './shared/site';

export const CITY_CLOSED = 'Hier steht jetzt die neue Stadt. Bau außerhalb der Mauer.';
export const CITY_NO_RAIL = 'Hier steht jetzt die neue Stadt. Leg das Gleis außen um die Mauer.';

/** Liegt der Punkt (Meter) in der gesperrten Fläche? */
export const cityPoint = (x: number, z: number): boolean => stadtFlaeche(x, z, 1);

/**
 * Führt das Gleis durch die Stadt? Geprüft wird jeder Meter zwischen den Stützstellen in Zentimetern: am besten die der
 * vermessenen Strecke samt Bögen, sonst die gesetzten Punkte.
 */
export function cityTrack(track: Track, samples: readonly { x: number; z: number }[] = track.points): boolean {
  return samples.some((a, n) => {
    const b = samples[n + 1] ?? a;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 100));
    for (let i = 0; i <= steps; i++) if (cityPoint((a.x + ((b.x - a.x) * i) / steps) / 100, (a.z + ((b.z - a.z) * i) / steps) / 100)) return true;
    return false;
  });
}

/**
 * Wo die Baustelle eines neuen Großprojekts hindarf (`occupied` für `findPlace`): nicht in die Stadt. Die Marienkirche ist
 * ausgenommen, sie wächst auf dem Kirchplatz, und ihre Baustelle darf bleiben, wo sie bisher hinkonnte.
 */
export const cityBars = (kind: ProjectId): ((x: number, z: number) => boolean) => (kind === 'church' ? () => false : cityPoint);

/** Liegt eines der Felder des Rechtecks in der Stadt? `at`: linkes oberes Baufeld; gezählt wird die Feldmitte. */
export function cityCovers({ area }: Pick<Hill, 'area'>, at: number, width = 1, height = 1): boolean {
  const { side, corner } = area;
  const [x, z] = [corner.x + (at % side), corner.z + Math.floor(at / side)];
  for (let b = 0; b < height; b++) for (let a = 0; a < width; a++) if (stadtFlaeche(x + a + 0.5, z + b + 0.5, 1)) return true;
  return false;
}

/** Reicht der Bauplatz auf dieser Kachel in die Stadt? Dann entsteht er nicht, denn unter Bauplätzen weichen Häuser. */
export function cityPlot(tx: number, tz: number): boolean {
  const tile = TILE_CELLS * CELL_M;
  const [x, z] = [tx * tile + 2 * CELL_M, tz * tile + 2 * CELL_M];
  for (let b = 0; b < AREA_SIDE; b += 2) for (let a = 0; a < AREA_SIDE; a += 2) if (stadtFlaeche(x + a + 1, z + b + 1, 1)) return true;
  return false;
}

/** Warum der Umbau der Hand in der Stadt nicht geht, sonst `null`. Abreißen und Drehen bleiben frei. */
export function cityTrouble(hill: Hill, zug: Zug): string | null {
  const closed = (at: number, width = 1, height = 1): boolean => cityCovers(hill, at, width, height);
  if (zug.art === 'abreissen' || zug.art === 'drehen') return null;
  if (zug.art === 'haus') {
    const place = hill.foresee(zug.type, zug.feld, zug.ware);
    const { width, height } = BUILDINGS[zug.type]!;
    return closed(typeof place === 'string' ? zug.feld : place.at, width, height) ? CITY_CLOSED : null;
  }
  if (zug.art === 'bahn' && zug.teile.cells.some(({ at }) => closed(at))) return CITY_CLOSED;
  if (zug.art === 'wellen' && zug.felder.some((cell) => closed(cell))) return CITY_CLOSED;
  const added = aenderungFuer(hill.site, zug).edit?.addBuildings ?? [];
  return added.some((b) => closed(b.at, BUILDINGS[b.type]!.width, BUILDINGS[b.type]!.height)) ? CITY_CLOSED : null;
}

/** Ebnen: die 4 × 4 Felder, die `Hill.level` nähme. */
export function cityLevel(hill: Hill, cell: number): string | null {
  const { side } = hill.area;
  const [x, y] = [cell % side, Math.floor(cell / side)];
  const at = Math.min(side - 4, Math.max(0, x - 1 - ((x + 1) % 2))) + Math.min(side - 4, Math.max(0, y - 1 - ((y + 1) % 2))) * side;
  return cityCovers(hill, at, 4, 4) ? CITY_CLOSED : null;
}

export function cityDitch(hill: Hill, cell: number): string | null {
  const plan = hill.ditch(cell);
  return (typeof plan === 'string' ? [cell] : plan.cells).some((c) => cityCovers(hill, c)) ? CITY_CLOSED : null;
}

export function cityHeap(hill: Hill, cell: number, points: number): string | null {
  const { at, size } = hill.heapPlace(cell, points);
  return cityCovers(hill, at, size, size) ? CITY_CLOSED : null;
}

/** Ein Punkt beim Graben (Meter), mit demselben Rand wie `ohneNeueStadt`. */
const dug = (x: number, z: number): boolean => stadtFlaeche(x, z, 1);

/**
 * Ginge dieser Handgriff in der neuen Stadt an den Boden? Für die gemeinsame Stadt: Der Server gräbt dort weiter (er kennt den
 * Schalter nicht), darum schickt das Gerät ihn nicht ab. Sonst grübe man unsichtbar, denn das Grabfeld ist dort ausgeblendet.
 */
export function cityStroke(command: SiteCommand): boolean {
  const c = command as DigCommand;
  if (c.k === 'dig' || c.k === 'dump') {
    const [x, z] = c.aim ?? c.feet;
    return dug(x / 100, z / 100);
  }
  if (c.k === 'put') return dug(c.i * CELL_M, c.j * CELL_M);
  if (c.k !== 'order') return false;
  const { a, b } = c.shape;
  for (let i = Math.min(a.i, b.i); i <= Math.max(a.i, b.i); i++) for (let j = Math.min(a.j, b.j); j <= Math.max(a.j, b.j); j++) if (dug(i * CELL_M, j * CELL_M)) return true;
  return false;
}

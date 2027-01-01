/*
 * Das Grabfeld in der neuen Stadt (`stadt=neu`, #2577): Die Gruben behalten ihre eingefrorenen Höhen von früher, die hier nicht
 * mehr stimmen. Darum zeigen Bild und Gehen in der Stadtfläche den neuen Boden, und im Auslauf vor der Mauer liegt das
 * Gegrabene auf dem neuen statt auf dem alten Boden. Nur Anzeige: Gruben, Beutel und Speicherstand bleiben, wie sie sind,
 * ohne den Schalter ist alles wieder da. Rein, ohne three.
 */
import { CELL_M, TILE_M, toCm, type LiveField } from '@brett-und-blatt/gelaende';
import type { DigWork } from '@brett-und-blatt/graben';
import { DEPOSITS } from '../grabgebiete';
import { stadtFlaeche } from './an';
import { abstandMauer } from './plan';

/** Ein Feld, das stellenweise nichts zeigt: Dort gilt das Gelände der Welt (`withTerrain`). */
export type TeilFeld = LiveField & { hides?(x: number, z: number): boolean };

/** So weit vor der Mauer weicht der neue Boden noch vom alten ab (`AUSLAUF` in `boden.ts`). */
const AUSLAUF = 8;

const imGrabfeld = (x: number, z: number): boolean =>
  DEPOSITS.sites.some(({ tx, tz, tw, th }) => x >= tx * TILE_M && x < (tx + tw) * TILE_M && z >= tz * TILE_M && z < (tz + th) * TILE_M);

/** `neu`: Höhe der Welt mit neuer Stadt, `alt`: Höhe, mit der die Gruben eingefroren wurden (Meter). */
export function ohneGrabfeld(field: LiveField, neu: (x: number, z: number) => number, alt: (x: number, z: number) => number): TeilFeld {
  const hides = (x: number, z: number): boolean => stadtFlaeche(x, z, 1) && imGrabfeld(x, z);
  const versatz = new Map<string, number>();
  const hub = (x: number, z: number): number => {
    const key = `${x},${z}`;
    let cm = versatz.get(key);
    if (cm === undefined) versatz.set(key, (cm = abstandMauer(x, z) < AUSLAUF && imGrabfeld(x, z) ? toCm(neu(x, z)) - toCm(alt(x, z)) : 0));
    return cm;
  };
  return {
    covers: (tx, tz) => field.covers(tx, tz),
    revision: (tx, tz) => field.revision(tx, tz),
    surface: (i, j) => (hides(i * CELL_M, j * CELL_M) ? null : field.surface(i, j)),
    cm(i, j) {
      const [x, z] = [i * CELL_M, j * CELL_M];
      return hides(x, z) ? toCm(neu(x, z)) : field.cm(i, j) + hub(x, z);
    },
    hides,
  };
}

/** `work` mit den Höhen von `land`, nur zum Zeichnen; alles andere liest es weiter vom echten Stand. */
export const sicht = (work: DigWork, land: LiveField): DigWork =>
  Object.create(work, { cm: { value: land.cm }, surface: { value: land.surface } }) as DigWork;

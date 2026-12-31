/*
 * Testschalter `schach=1`: der Spiel-Schauplatz „Schachgarten“ in Oferdingen. Die Lage aller Teile steht in
 * `@brett-und-blatt/tisch3d/schachort` (dieselben Daten zeichnen die Kulissen am 3D-Schach), die Mitte in
 * `schauplaetze.ts`. Ohne Schalter ändert sich nichts.
 */
import { TISCH, TISCH_REICHWEITE, neueTeile } from '@brett-und-blatt/tisch3d/schachort';
import { Bau } from './bau';
import { SCHAUPLAETZE } from './schauplaetze';
import { mitBlockern, type Welt } from './welt';

const mitte = SCHAUPLAETZE.find((p) => p.id === 'oferdingen')!;

export const schachSchalter = (hash: string): boolean => /[?&]schach=1(&|$)/.test(hash);

/** Mitte des Spieltischs in Weltmetern. */
export const SCHACH_TISCH = { x: mitte.x + TISCH.x, z: mitte.z + TISCH.z } as const;

export const amSchachTisch = (x: number, z: number): boolean => Math.hypot(x - SCHACH_TISCH.x, z - SCHACH_TISCH.z) <= TISCH_REICHWEITE;

/** Die Welt mit dem Schachgarten: Teile und Hindernisse kommen dazu, nichts Vorhandenes ändert sich. */
export function mitSchachort(welt: Welt): Welt {
  const b = new Bau();
  b.from = 'schachgarten';
  for (const t of neueTeile()) b.put(t.kit, t.model, [mitte.x + t.pos[0], welt.relief.y(mitte.x, mitte.z) + t.pos[1], mitte.z + t.pos[2]], t.rotY, t.scale, t.solid);
  return mitBlockern({ ...welt, teile: [...welt.teile, ...b.teile] }, [...welt.blocker, ...b.blocker]);
}

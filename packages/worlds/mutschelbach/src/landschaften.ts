import type { Landschaft } from '@brett-und-blatt/weltbau';
import { AUE_GEBIET } from './auen';
import { ALLE_BIOME } from './biome/index';
import { BAMBUSBERGE } from './biome/bambusberge';
import { REGENWALD } from './biome/regenwald';
import { SAVANNE } from './biome/savanne';

/*
 * Landschaften rund um Mutschelbach (#2252, Vorhaben Tier-Biome #2248) als Daten; Mischregeln in `weltbau/landschaft`.
 * Die Echaz-Auen (#2253) sind die erste; ihre Pflanzen und Tiere stehen in `auen.ts`, die übrigen (#2256, #2257) in `biome/`. Das Testbiom zum Ansehen liegt
 * südlich der Stadtmauer und ist nur mit `?testbiom=1` an der Adresse zu sehen.
 */

/** Flusstal der Echaz: heller Dunst wie am Morgen. */
export const ECHAZ_AUEN: Landschaft = {
  id: 'echaz-auen',
  name: 'Echaz-Auen',
  gebiet: AUE_GEBIET,
  rand: 80,
  farbe: [205, 224, 218],
  hemi: 1.05,
  sonne: 0.85,
  sicht: 0.6,
};

export const LANDSCHAFTEN: readonly Landschaft[] = [ECHAZ_AUEN, ...ALLE_BIOME.map((b) => b.landschaft)];

/** Die Landschaft, in der `(x, z)` liegt (nur ihr Gebiet, ohne Mischrand). */
export const landschaftAn = (x: number, z: number): Landschaft | null =>
  LANDSCHAFTEN.find(({ gebiet: g }) => x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) ?? null;

/** Grünlicher Dunst: beginnt am Südrand der Stadt (z = 60) und ist ab z = 140 voll da. */
export const TEST_LANDSCHAFT: Landschaft = {
  id: 'testbiom',
  name: 'Testbiom',
  gebiet: { x0: -160, z0: 100, x1: 160, z1: 260 },
  rand: 80,
  farbe: [150, 190, 140],
  hemi: 0.75,
  sonne: 0.55,
  sicht: 0.25,
};

/** Nebel im fernen Land am Handy: Faktor auf die Sicht, passend zur kürzeren Weite des Geländes (`sicht.ts`). */
const HANDY_NEBEL = 0.5;
const amHandy = (l: Landschaft): Landschaft =>
  l === SAVANNE.landschaft || l === BAMBUSBERGE.landschaft || l === REGENWALD.landschaft ? { ...l, sicht: Math.min(HANDY_NEBEL, l.sicht ?? 1) } : l;

/** Die Landschaften zur Adresse (`location.hash`); am Handy sieht man in der Savanne weniger weit. */
export function landschaftenFuer(hash: string, handy = false): readonly Landschaft[] {
  const alle = handy ? LANDSCHAFTEN.map(amHandy) : LANDSCHAFTEN;
  return new URLSearchParams(hash.split('?')[1] ?? '').get('testbiom') === '1' ? [...alle, TEST_LANDSCHAFT] : alle;
}

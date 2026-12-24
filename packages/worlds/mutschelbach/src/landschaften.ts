import type { Landschaft } from '@brett-und-blatt/weltbau';
import { AUE_GEBIET } from './auen';
import { ALLE_BIOME } from './biome/index';
import { BAMBUSBERGE } from './biome/bambusberge';
import { REGENWALD } from './biome/regenwald';
import { SAVANNE } from './biome/savanne';
import { WUESTE } from './biome/wueste';
import { WUESTE_GEBIET } from './wueste';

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
  daemmerFarbe: [214, 188, 188], nachtFarbe: [34, 56, 82], sterne: 0.6, wetter: { regen: 0.15, nebel: 0.3 }, wolkig: 1.1,
  hemi: 1.05,
  sonne: 0.85,
  sicht: 0.6,
};

/** Wetter der Stadt und des Umlands außerhalb der Länder. */
export const STADT_WETTER = { regen: 0.12, winterSchnee: 0.15 } as const;

export const LANDSCHAFTEN: readonly Landschaft[] = [ECHAZ_AUEN, ...ALLE_BIOME.map((b) => b.landschaft)];

/** Die Landschaft, in der `(x, z)` liegt (nur ihr Gebiet, ohne Mischrand). */
export const landschaftAn = (x: number, z: number): Landschaft | null =>
  // Die Wüste (#2402) beginnt hinter dem Felsrand, auch wenn der Dunst des Regenwalds noch hinüberreicht.
  (x >= WUESTE_GEBIET.x0 && z >= WUESTE_GEBIET.z0 && x <= WUESTE_GEBIET.x1 && z <= WUESTE_GEBIET.z1 ? WUESTE.landschaft : undefined) ??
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
  l === SAVANNE.landschaft || l === BAMBUSBERGE.landschaft || l === REGENWALD.landschaft || l === WUESTE.landschaft ? { ...l, sicht: Math.min(HANDY_NEBEL, l.sicht ?? 1) } : l;

/** Die Landschaften zur Adresse (`location.hash`); am Handy sieht man in der Savanne weniger weit. */
export function landschaftenFuer(hash: string, handy = false): readonly Landschaft[] {
  const alle = handy ? LANDSCHAFTEN.map(amHandy) : LANDSCHAFTEN;
  return new URLSearchParams(hash.split('?')[1] ?? '').get('testbiom') === '1' ? [...alle, TEST_LANDSCHAFT] : alle;
}

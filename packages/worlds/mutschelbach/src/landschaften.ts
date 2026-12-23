import type { Landschaft } from '@brett-und-blatt/weltbau';

/*
 * Landschaften rund um Mutschelbach (#2252, Vorhaben Tier-Biome #2248) als Daten; Mischregeln in `weltbau/landschaft`.
 * Noch gibt es keine echte Landschaft. Das Testbiom zum Ansehen liegt südlich der Stadtmauer und ist nur mit
 * `?testbiom=1` an der Adresse zu sehen.
 */
export const LANDSCHAFTEN: readonly Landschaft[] = [];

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

const MIT_TEST: readonly Landschaft[] = [...LANDSCHAFTEN, TEST_LANDSCHAFT];

/** Die Landschaften zur Adresse (`location.hash`). */
export function landschaftenFuer(hash: string): readonly Landschaft[] {
  return new URLSearchParams(hash.split('?')[1] ?? '').get('testbiom') === '1' ? MIT_TEST : LANDSCHAFTEN;
}

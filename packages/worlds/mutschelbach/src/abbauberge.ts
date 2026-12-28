import { mineRegion, type MineSpec } from '@brett-und-blatt/abbauberg';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { HEIGHT_VERSION, buildRelief } from './geo/hoehe';

/*
 * Die vier gemeinsamen Abbauberge der Stadt (#2577, Teilprojekt B7): je 192 × 192 m freies Land, in der heutigen und in der neuen
 * Landschaft ohne Bauten, Wege, Bäume und Wasser. Der Steinberg sitzt auf dem Felsrücken nördlich des Neckars, der Erzberg am
 * Fuß der Hochalb zwischen Weg und Schlittenbahn (beides Wunsch von Cornelius); die übrigen Plätze und die Namen sind Vorschläge.
 * Rein und ohne Welt, weil der Spieleserver diese Datei lädt; `test/abbauberge.test.ts` hält sie gleich mit der gespielten Welt.
 */
export const SHARED_MINES: readonly MineSpec[] = [
  { id: 'schieferberg', name: 'Schieferberg', tx: -14, tz: 0, rock: 5 },
  { id: 'kalkberg', name: 'Kalkberg', tx: 9, tz: 9, rock: 4 },
  { id: 'steinberg', name: 'Steinberg', tx: 13, tz: -18, rock: 4 },
  { id: 'erzberg', name: 'Erzberg', tx: -23, tz: 11, rock: 6 },
];

export const sharedMine = (id: string): MineSpec | null => SHARED_MINES.find((mine) => mine.id === id) ?? null;
export const SHARED_MINE_REGIONS = SHARED_MINES.map(mineRegion);

export const MINE_WORLD: Pick<WorldVersions, 'ground'> = { ground: HEIGHT_VERSION };
/** Höhenfunktion zum Festschreiben; baut das Gelände erst beim Aufruf auf. */
export const mineGround = (): ((x: number, z: number) => number) => buildRelief().y;

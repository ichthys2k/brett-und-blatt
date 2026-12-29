import { mineRegion, type MineSpec } from '@brett-und-blatt/abbauberg';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { buildRelief } from './geo/hoehe';
import { NEUE_LANDSCHAFT } from './geo/landschaft';

/*
 * Die vier gemeinsamen Abbauberge der Stadt (#2577, Teilprojekt B7) in der neuen Landschaft: keine eigenen Hügel, sondern Stücke des
 * Geländes, ohne Bauten, Wege und Wasser. Lage und Namen hat Cornelius bestätigt (28.12.2026).
 * Rein und ohne Welt, weil der Spieleserver diese Datei lädt; `test/abbauberge.test.ts` hält sie gleich mit der gespielten Welt.
 */
export const SHARED_MINES: readonly MineSpec[] = [
  {
    // Kante der Terrasse über dem Tal: Der Schiefer liegt gleich unter dem Gras, oben bröckelig, tiefer fest.
    id: 'schieferberg', name: 'Schieferberg', rock: 5, sole: 200, weathered: 200,
    outline: [[-930, -96], [-860, -116], [-780, -108], [-700, -118], [-656, -70], [-648, 0], [-656, 70], [-690, 108], [-740, 118], [-810, 104], [-880, 116], [-944, 80], [-952, 10]],
  },
  {
    // Sporn des Albtraufs: vom Tal über die Steilwand bis auf die Hochfläche.
    id: 'kalkberg', name: 'Kalkberg', rock: 4, sole: 400,
    outline: [[344, 364], [400, 340], [464, 330], [512, 330], [568, 336], [571, 456], [571, 536], [544, 604], [500, 628], [432, 632], [352, 624], [288, 588], [268, 528], [272, 468], [328, 444], [346, 424]],
  },
  {
    // Der ganze Felsrücken nördlich des Neckars.
    id: 'steinberg', name: 'Steinberg', rock: 4, sole: 600,
    outline: [[707, -876], [751, -944], [823, -1032], [903, -1120], [975, -1176], [1039, -1213], [1087, -1200], [1119, -1152], [1149, -1128], [1149, -1064], [1119, -1016], [1055, -976], [967, -936], [923, -872], [863, -852], [743, -860]],
  },
  {
    // Osthang der Hochalb zwischen Hochalbweg und Schlittenbahn.
    id: 'erzberg', name: 'Erzberg', rock: 6, sole: 400,
    outline: [[-1492, 659], [-1448, 647], [-1400, 699], [-1352, 763], [-1346, 827], [-1392, 879], [-1440, 890], [-1488, 893], [-1524, 875], [-1532, 827], [-1510, 787], [-1498, 759], [-1498, 707]],
  },
];

export const sharedMine = (id: string): MineSpec | null => SHARED_MINES.find((mine) => mine.id === id) ?? null;
export const SHARED_MINE_REGIONS = SHARED_MINES.map(mineRegion);

/**
 * Höhenfassung der Bergflächen. Steigt sie, legt der Server alle vier Berge neu an, und der gemeinsame Abbau ist weg. Deshalb
 * zählt sie nicht mit `HEIGHT_VERSION` hoch, sondern nur, wenn sich in einem der Gebiete selbst eine Höhe ändert
 * (`test/abbauberge.test.ts` prüft das).
 */
export const MINE_WORLD: Pick<WorldVersions, 'ground'> = { ground: NEUE_LANDSCHAFT ? 5 : 1 };
/** Höhenfunktion zum Festschreiben; baut das Gelände erst beim Aufruf auf. */
export const mineGround = (): ((x: number, z: number) => number) => buildRelief().y;

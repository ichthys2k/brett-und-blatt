/*
 * Wo die Schnellreise in den Landschaften ankommt: je Ziel die Plätze in Wunschreihenfolge und der Blick danach. Bei
 * einem fernen Land sind die Angaben lokal (`lage.ts`). Die Ziele in den Orten folgen aus `ortschaften.ts`; Namen, Farben
 * und die Ankunft selbst stehen in `../reiseziele.ts`. Rein, ohne three und DOM.
 */
import { amBerg } from './heimat';
import { NEUE_LANDSCHAFT } from './landschaft';
import type { LandId } from './lage';

export interface LandschaftsOrt {
  plaetze: readonly (readonly [number, number])[];
  blick: readonly [number, number];
  land?: LandId;
}

export const LANDSCHAFTSORTE = {
  // Beim Brückenhaus.
  'echaz-auen': { blick: [-18, 250], plaetze: [[-10, 236], [10, 240], [-30, 224]] },
  // Bei der alten Buche.
  'buchenwald': { blick: [-232, -176], plaetze: [[-222, -170], [-240, -164], [-196, -146]] },
  // Vor der warmen Platte.
  'sonnensteine': { blick: [-232, 128], plaetze: [[-224, 136], [-214, 130], [-236, 142]] },
  // Beim Vesperplatz.
  'streuobstwiese': { blick: [140, 76], plaetze: [[132, 80], [112, 84], [148, 72]] },
  // Am Fuß des Bergs beim Schild.
  'achalm': { blick: amBerg(0, 0), plaetze: [amBerg(-40, -128), amBerg(-18, -124), amBerg(-56, -124)] },
  // In der Altstadt am Sattel, Blick hinauf zum Schlossberg.
  'tuebingen': { blick: [-1128, -1002], plaetze: [[-1052, -902], [-1060, -888], [-1042, -896]] },
  // Auf dem Dorfplatz, Blick zur Kirche.
  'pfaeffingen': { blick: [-1558, -1640], plaetze: [[-1563, -1609], [-1570, -1607], [-1559, -1616]] },
  // Am Fuß des Wohnhügels, Blick zu den Erdhäusern.
  'entringen': { blick: [-1590, -1785], plaetze: [[-1592, -1740], [-1584, -1742], [-1600, -1745]] },
  // Im Schlosshof, Blick zum Haupthaus.
  'roseck': { blick: [-1432, -1555], plaetze: [[-1432, -1539], [-1428, -1539], [-1436, -1539]] },
  // Die vier Teilorte: jeweils am Weg, Blick auf das Besondere.
  'poltringen': { blick: [-1777, -1706], plaetze: [[-1752, -1676], [-1756, -1679], [-1749, -1672]] },
  'reusten': { blick: [-1866, -1870], plaetze: [[-1862, -1832], [-1856, -1832], [-1866, -1828]] },
  'altingen': { blick: [-1806, -2018], plaetze: [[-1795, -1994], [-1798, -1990], [-1791, -1998]] },
  'breitenholz': { blick: [-1566, -1900], plaetze: [[-1590, -1897], [-1586, -1894], [-1588, -1903]] },
  // Ferne: ein Platz je Land.
  'albpass': { blick: [-200, 1780], plaetze: [[-192, NEUE_LANDSCHAFT ? 1580 : 1612]], land: 'albpass' },
  'savanne': { blick: [-168, 2112], plaetze: [[-178, 2118]], land: 'savanne' },
  // Beim Rastplatz oberhalb der Westschlucht, Blick in die Berge.
  'bambusberge': { blick: [-920, 2370], plaetze: [[-852, 2420]], land: 'bambus' },
  // Am Forscherlager, Blick zur ersten Hängebrücke.
  'regenwald': { blick: [616, 2420], plaetze: [[524, 2416]], land: 'regen' },
  // Vor dem Westtor der Karawanserei, Blick in den Hof.
  'wueste': { blick: [1482, 2500], plaetze: [[1448, 2498]], land: 'wueste' },
} satisfies Record<string, LandschaftsOrt>;

/** Am Fuß der vier Abbauberge, Blick zum Berg. Die Plätze liegen außerhalb der Gebiete, damit dort niemand die Ankunft weggräbt. */
export const BERGORTE = {
  schieferberg: { blick: [-700, -76], plaetze: [[-660, -76], [-648, -76], [-653, -84]] },
  kalkberg: { blick: [440, 400], plaetze: [[440, 326], [426, 323], [454, 323]] },
  steinberg: { blick: [960, -960], plaetze: [[928, -876], [936, -876], [928, -868]] },
  erzberg: { blick: [-1400, 772], plaetze: [[-1344, 772], [-1336, 772], [-1341, 782]] },
} satisfies Record<string, LandschaftsOrt>;

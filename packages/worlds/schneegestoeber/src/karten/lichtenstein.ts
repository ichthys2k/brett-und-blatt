import type { SitePlan } from '../bau/orte';
import type { MapSpec, Patch, Place } from '../map';
import { LICHTENSTEIN_WEGE } from './lichtenstein-wege';
import { strewnBoxes } from './streu';

/*
 * „Lichtenstein“: 3,2 × 3,0 km um den Talschluss der Echaz, Höhen aus dem Geländemodell des Landes (`relief: 'lichtenstein-10m'`). x
 * läuft nach Osten, z nach Süden, der Ursprung liegt bei UTM32 519200 / 5361900. Unten das Tal mit Honau, ringsum der Albtrauf, oben die
 * Hochfläche. Bauten, Wege, Wiesen und Kästen sind frei gesetzt und bilden nichts nach, auch nicht das Schloss; echt sind nur die Namen
 * der Orte und Landschaftsmerkmale und ihre ungefähre Lage.
 * Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (verändert: verkleinert, gestaucht).
 */

export const LICHTENSTEIN_PLACES: readonly Place[] = [
  // An der Felskante
  { id: 'schloss', name: 'Schloss Lichtenstein', class: 'hot', x: -62, z: 445, r: 75 },
  { id: 'alter-lichtenstein', name: 'Ruine Alter Lichtenstein', class: 'village', x: 118, z: 600, r: 45 },
  { id: 'forsthaus', name: 'Forsthaus', class: 'town', x: -370, z: 480, r: 65 },
  // Im Tal
  { id: 'honau', name: 'Honau', class: 'hot', x: -110, z: -620, r: 105 },
  { id: 'olgahoehle', name: 'Olgahöhle', class: 'village', x: 60, z: -300, r: 45 },
  { id: 'echazquelle', name: 'Echazquelle', class: 'village', x: 280, z: 165, r: 50 },
  { id: 'steighuette', name: 'Hütte an der Steige', class: 'village', x: 500, z: 480, r: 50 },
  { id: 'talmuehle', name: 'Mühle an der Echaz', class: 'town', x: -370, z: -1230, r: 75 },
  // Hochfläche im Osten
  { id: 'traifelberg', name: 'Traifelberg', class: 'town', x: 880, z: 130, r: 80 },
  { id: 'felsen', name: 'Traifelbergfelsen', class: 'village', x: 730, z: -170, r: 50 },
  { id: 'holzelfingen', name: 'Holzelfingen', class: 'town', x: 620, z: -1010, r: 95 },
  { id: 'schafstall', name: 'Schafstall', class: 'village', x: 1180, z: -480, r: 55 },
  { id: 'heidehof', name: 'Hof auf der Heide', class: 'village', x: 1300, z: 240, r: 55 },
  { id: 'albhof', name: 'Hof auf der Alb', class: 'town', x: 1000, z: 850, r: 75 },
  // Hochfläche im Süden und Westen
  { id: 'suedweiler', name: 'Weiler im Süden', class: 'town', x: 270, z: 1200, r: 70 },
  { id: 'heide', name: 'Wacholderheide', class: 'village', x: -330, z: 1090, r: 55 },
  { id: 'kuppe', name: 'Turm auf der Kuppe', class: 'village', x: -850, z: 610, r: 55 },
  { id: 'waldhof', name: 'Hof am Westrand', class: 'town', x: -950, z: -480, r: 70 },
  { id: 'wiesenhof', name: 'Hof in der Senke', class: 'village', x: -1000, z: 130, r: 55 },
];

/** Feuer auf dem Platz jedes Orts und dazwischen auf ebenen, freien Stellen. */
const CAMPFIRES: readonly { x: number; z: number }[] = [
  { x: -48, z: 445 }, { x: 132, z: 600 }, { x: -356, z: 480 }, { x: -96, z: -620 }, { x: 50, z: -290 }, { x: 294, z: 165 }, { x: 477, z: 487 }, { x: -356, z: -1230 }, { x: 870, z: 140 },
  { x: 744, z: -170 }, { x: 610, z: -1000 }, { x: 1194, z: -480 }, { x: 1314, z: 240 }, { x: 1009, z: 861 }, { x: 260, z: 1210 }, { x: -316, z: 1090 }, { x: -860, z: 620 }, { x: -936, z: -480 },
  { x: -1010, z: 140 }, { x: -1520, z: -1420 }, { x: -1520, z: 1420 }, { x: 1520, z: -1380 }, { x: 1520, z: 1420 }, { x: -1520, z: 580 }, { x: -1520, z: -220 }, { x: -840, z: 1420 }, { x: -960, z: -1100 },
  { x: 200, z: -1420 }, { x: 840, z: 1420 }, { x: 960, z: -1420 }, { x: -1400, z: -740 }, { x: 1520, z: 740 }, { x: -1200, z: 1020 }, { x: -560, z: -100 }, { x: 1520, z: -860 }, { x: 1080, z: -980 },
  { x: 480, z: -540 }, { x: 1520, z: -220 }, { x: 600, z: 940 }, { x: -1440, z: 180 }, { x: -80, z: 1420 },
];

/** Bauten je Ort. Fest gesetzt sind die Wahrzeichen und der Gasthof; alles andere verteilt `settle` auf ebene Stellen. */
export const LICHTENSTEIN_SITES: Readonly<Record<string, SitePlan>> = {
  schloss: { kits: {}, fixed: [{ kit: 'schloss', x: 12, z: -36 }] },
  'alter-lichtenstein': { kits: {}, fixed: [{ kit: 'burgrest', x: 30, z: -20 }] },
  forsthaus: { kits: { fachwerk: 1, scheune: 1, huette: 1 } },
  honau: { kits: { fachwerk: 6, scheune: 1, huette: 3 } },
  olgahoehle: { kits: { huette: 1 }, fixed: [{ kit: 'hoehle', x: -18, z: -20 }] },
  echazquelle: { kits: { huette: 1 }, fixed: [{ kit: 'quelle', x: 6, z: 32, turn: 2 }] },
  steighuette: { kits: { huette: 1, haeusle: 1 } },
  talmuehle: { kits: { fachwerk: 2, scheune: 1, huette: 1 } },
  traifelberg: { kits: { fachwerk: 2, huette: 1 }, fixed: [{ kit: 'gasthof', x: 0, z: -22 }] },
  felsen: { kits: { turm: 1 } },
  holzelfingen: { kits: { fachwerk: 4, scheune: 2, huette: 1 } },
  schafstall: { kits: { scheune: 1 }, fixed: [{ kit: 'pferch', x: -22, z: 6 }] },
  heidehof: { kits: { fachwerk: 1, scheune: 1 } },
  albhof: { kits: { fachwerk: 2, scheune: 2 } },
  suedweiler: { kits: { fachwerk: 2, scheune: 1, huette: 1 } },
  heide: { kits: { huette: 1, haeusle: 1 } },
  kuppe: { kits: { turm: 1, huette: 1 } },
  waldhof: { kits: { fachwerk: 1, scheune: 2, huette: 1 } },
  wiesenhof: { kits: { scheune: 1, huette: 1 } },
};

/** Gehölze auf der Hochfläche; an den Hängen wächst der Wald von selbst. */
const WOODS: readonly Patch[] = [
  { x: -560, z: 280, r: 130 }, { x: -620, z: 620, r: 130 }, { x: -120, z: 700, r: 130 }, { x: -1250, z: 420, r: 170 }, { x: -1250, z: -150, r: 150 }, { x: -650, z: 1250, r: 160 }, { x: 620, z: 1080, r: 150 },
  { x: 1050, z: -160, r: 140 }, { x: 1300, z: -850, r: 170 }, { x: 900, z: -650, r: 130 }, { x: 1080, z: 480, r: 130 }, { x: 1350, z: 1250, r: 160 }, { x: -1250, z: 1150, r: 170 }, { x: 620, z: -1350, r: 120 },
];
/** Offene Hänge zum Rodeln: an der Steige, über Honau und unter dem Forsthaus. */
const CLEARINGS: readonly Patch[] = [{ x: 640, z: 560, r: 130 }, { x: 230, z: -760, r: 130 }, { x: -480, z: -650, r: 140 }, { x: -130, z: 180, r: 130 }, { x: 60, z: 900, r: 160 }, { x: -60, z: 440, r: 90 }, { x: -760, z: -1250, r: 120 }];
const ORCHARDS: readonly Patch[] = [{ x: 40, z: -850, r: 110 }, { x: -330, z: -420, r: 110 }, { x: -460, z: -960, r: 120 }, { x: 420, z: -90, r: 90 }];

/** Bis 16 und bis 32 Plätze: Kantenlänge und Mindestzahl der Orte. */
const LONG = [{ upTo: 16, size: 1600, places: 5 }, { upTo: 32, size: 2200, places: 8 }] as const;
const SHORT = [{ upTo: 16, size: 1300, places: 3 }, { upTo: 32, size: 1500, places: 4 }] as const;

export const LICHTENSTEIN: MapSpec = {
  id: 'lichtenstein',
  name: 'Lichtenstein',
  size: 3200,
  depth: 3000,
  relief: 'lichtenstein-10m',
  places: LICHTENSTEIN_PLACES,
  obstacles: strewnBoxes('lichtenstein', 400, 3120, 2920, LICHTENSTEIN_WEGE),
  campfires: CAMPFIRES,
  sites: LICHTENSTEIN_SITES,
  paths: LICHTENSTEIN_WEGE,
  woods: WOODS,
  clearings: CLEARINGS,
  orchards: ORCHARDS,
  rules: {
    slots: [16, 32],
    section: { klassisch: LONG, koop: LONG, kurz: SHORT },
    stormTime: { klassisch: 0.85, koop: 0.85, kurz: 0.85 },
    // Sonst stehen im engen Kreis viele ohne Ball da und erst der Sturm entscheidet.
    tightFrom: { klassisch: 4 },
    landmark: 'schloss',
    // Schloss und Tal gehören zusammen: Honau liegt sonst nur in etwa jeder zweiten Runde mit 16 Plätzen im Ausschnitt.
    outskirts: { places: ['honau'], share: 0.4 },
    // Oben am Trauf zuerst, dann die Höfe ringsum.
    sleds: ['schloss', 'traifelberg', 'forsthaus', 'steighuette', 'felsen', 'holzelfingen', 'kuppe', 'waldhof'],
  },
};

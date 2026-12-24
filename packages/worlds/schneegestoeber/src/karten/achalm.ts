import type { SitePlan } from '../bau/orte';
import type { MapSpec, Patch, Place } from '../map';
import { ACHALM_WEGE } from './achalm-wege';
import { strewnBoxes } from './streu';

/*
 * „Achalm“: 2,4 × 2,4 km um den Reutlinger Hausberg, Höhen aus dem Geländemodell des Landes (`relief: 'achalm-10m'`). x läuft nach
 * Osten, z nach Süden, der Ursprung liegt bei UTM32 518000 / 5371200, der Gipfel (706 m) gut 30 m daneben. Bauten, Wege, Wiesen und
 * Kästen sind frei gesetzt und bilden nichts nach; echte Namen tragen nur der Berg, der Scheibengipfel und die beiden Städte.
 * Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (verändert: verkleinert, gestaucht).
 */

export const ACHALM_PLACES: readonly Place[] = [
  // Am Berg
  { id: 'gipfel', name: 'Achalm', class: 'hot', x: 20, z: -70, r: 60 },
  { id: 'gasthof', name: 'Gasthof am Hang', class: 'hot', x: -420, z: -150, r: 60 },
  { id: 'schafstall', name: 'Schafstall', class: 'town', x: -285, z: 265, r: 60 },
  { id: 'weinberg', name: 'Weinberghäuschen', class: 'village', x: 20, z: 430, r: 50 },
  { id: 'obsthof', name: 'Obsthof', class: 'village', x: 380, z: 350, r: 50 },
  // Rund um den Berg
  { id: 'scheibengipfel', name: 'Hof am Scheibengipfel', class: 'town', x: -710, z: -215, r: 65 },
  { id: 'wiesenhof', name: 'Hof auf den Wiesen', class: 'town', x: 600, z: -610, r: 65 },
  { id: 'obstwiesen', name: 'Obstwiesen', class: 'village', x: 690, z: -230, r: 50 },
  { id: 'suedhof', name: 'Scheune im Süden', class: 'village', x: 100, z: 850, r: 50 },
  { id: 'nordhuette', name: 'Hütte am Bach', class: 'village', x: -690, z: -860, r: 45 },
  // Stadtränder
  { id: 'reutlingen', name: 'Reutlingen, Stadtrand', class: 'town', x: -960, z: 600, r: 80 },
  { id: 'eningen', name: 'Eningen, Ortsrand', class: 'town', x: 930, z: 700, r: 80 },
];

/** Feuer auf dem Platz jedes Orts und dazwischen auf ebenen, freien Stellen, im Mittel gut 200 m bis zum nächsten. */
const CAMPFIRES = [
  { x: 30, z: -58 }, { x: -420, z: -128 }, { x: -272, z: 262 }, { x: 35, z: 430 }, { x: 395, z: 350 }, { x: -695, z: -215 }, { x: 615, z: -610 }, { x: 705, z: -230 },
  { x: 115, z: 850 }, { x: -675, z: -860 }, { x: -945, z: 600 }, { x: 945, z: 700 },
  { x: 0, z: -800 }, { x: -520, z: 920 }, { x: 880, z: -920 }, { x: 960, z: 160 }, { x: 600, z: 960 }, { x: -1000, z: -720 }, { x: -920, z: 120 }, { x: -320, z: -520 }, { x: 240, z: -400 }, { x: -520, z: 520 },
];

/** Bauten je Ort. Fest gesetzt sind Turm und Burgreste auf dem Gipfel, Gasthof und Pferch; alles andere verteilt `settle` auf ebene Stellen. */
export const ACHALM_SITES: Readonly<Record<string, SitePlan>> = {
  gipfel: { kits: {}, fixed: [{ kit: 'turm', x: 10, z: 30 }, { kit: 'burgrest', x: -11, z: -39 }] },
  gasthof: { kits: { scheune: 1, huette: 1 }, fixed: [{ kit: 'gasthof', x: 0, z: -17 }] },
  schafstall: { kits: { scheune: 1, huette: 1 }, fixed: [{ kit: 'pferch', x: -24, z: 6 }] },
  weinberg: { kits: { haeusle: 3 } },
  obsthof: { kits: { fachwerk: 1, scheune: 1 } },
  scheibengipfel: { kits: { fachwerk: 1, scheune: 1, huette: 1 } },
  wiesenhof: { kits: { fachwerk: 1, scheune: 2 } },
  obstwiesen: { kits: { huette: 1, haeusle: 1 } },
  suedhof: { kits: { scheune: 1, haeusle: 1 } },
  nordhuette: { kits: { huette: 1 } },
  reutlingen: { kits: { fachwerk: 3, huette: 1 } },
  eningen: { kits: { fachwerk: 3, scheune: 1 } },
};

/** Waldgürtel am Nord- und Osthang und zwei Gehölze am Fuß. */
const WOODS: readonly Patch[] = [{ x: -60, z: -330, r: 190 }, { x: 140, z: -290, r: 170 }, { x: 290, z: -120, r: 160 }, { x: 330, z: 60, r: 150 }, { x: -230, z: -330, r: 130 }, { x: 130, z: -640, r: 130 }, { x: -320, z: -720, r: 130 }, { x: -960, z: -180, r: 120 }, { x: -250, z: 700, r: 120 }, { x: 470, z: 620, r: 110 }];
/** Schafweiden und der alte Weinberg: offene Hänge zum Rodeln. */
const CLEARINGS: readonly Patch[] = [{ x: -240, z: 180, r: 170 }, { x: 20, z: 150, r: 150 }, { x: 20, z: 400, r: 120 }, { x: -190, z: -20, r: 130 }, { x: 30, z: -70, r: 110 }];
const ORCHARDS: readonly Patch[] = [{ x: 410, z: 300, r: 130 }, { x: 690, z: -190, r: 130 }, { x: 90, z: 830, r: 130 }, { x: -480, z: 400, r: 110 }, { x: -760, z: 130, r: 100 }, { x: 700, z: 400, r: 100 }];

/** Bis 8 und bis 16 Plätze: Kantenlänge und Mindestzahl der Orte. */
const LONG = [{ upTo: 8, size: 1200, places: 3 }, { upTo: 32, size: 1300, places: 4 }] as const;
const SHORT = [{ upTo: 8, size: 900, places: 2 }, { upTo: 32, size: 1200, places: 3 }] as const;

export const ACHALM: MapSpec = {
  id: 'achalm',
  name: 'Achalm',
  size: 2400,
  depth: 2400,
  relief: 'achalm-10m',
  places: ACHALM_PLACES,
  obstacles: strewnBoxes('achalm', 240, 2340, 2340, ACHALM_WEGE),
  campfires: CAMPFIRES,
  sites: ACHALM_SITES,
  paths: ACHALM_WEGE,
  woods: WOODS,
  clearings: CLEARINGS,
  orchards: ORCHARDS,
  rules: {
    slots: [8, 16],
    section: { klassisch: LONG, koop: LONG, kurz: SHORT },
    stormTime: { klassisch: 0.7, koop: 0.7, kurz: 0.86 },
    // Zu viert wären 8 Plätze nur zwei Squads: Manche Runde wäre nach drei Minuten vorbei.
    minSquads: 4,
    // Sonst stehen im engen Kreis viele ohne Ball da und erst der Sturm entscheidet.
    tightFrom: { klassisch: 5 },
    landmark: 'gipfel',
    outskirts: { places: ['reutlingen', 'eningen'], share: 0.4 },
    // Oben am Berg zuerst, dann die Höfe ringsum.
    sleds: ['gipfel', 'gasthof', 'scheibengipfel', 'wiesenhof', 'schafstall', 'obsthof'],
  },
};

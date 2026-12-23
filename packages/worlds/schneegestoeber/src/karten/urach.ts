import { Rng } from '@brett-und-blatt/engine';

import type { SitePlan } from '../bau/orte';
import type { Box, MapSpec, Place } from '../map';
import { URACH_WEGE } from './urach-wege';

/*
 * „Uracher Kessel“: 6 × 5 km rund um Bad Urach, Höhen aus dem Geländemodell des Landes (`relief: 'urach-10m'`). x läuft nach
 * Osten, z nach Süden, der Ursprung liegt bei UTM32 529000 / 5371000. Orte, Kästen und Wege sind frei gesetzt und bilden nichts
 * nach; echte Namen tragen nur die Stadt und bekannte Landschaftsmerkmale.
 * Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (verändert: verkleinert, gestaucht).
 */

export const URACH_SOURCE = 'Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (Geländemodell verkleinert und in der Höhe gestaucht)';

export const URACH_PLACES: readonly Place[] = [
  // Täler
  { id: 'bad-urach', name: 'Bad Urach', class: 'town', x: 475, z: -175, r: 110 },
  { id: 'talmuehle', name: 'Talmühle', class: 'town', x: -1650, z: -1650, r: 80 },
  { id: 'saegewerk', name: 'Sägewerk im Tal', class: 'hot', x: -900, z: -880, r: 70 },
  { id: 'schmiede', name: 'Schmiede im Seitental', class: 'village', x: 580, z: -890, r: 40 },
  { id: 'dreitaelereck', name: 'Dreitälereck', class: 'town', x: 2250, z: -1310, r: 70 },
  { id: 'flusswiesen', name: 'Flusswiesen', class: 'village', x: 860, z: 750, r: 50 },
  { id: 'untere-muehle', name: 'Untere Mühle', class: 'town', x: 1350, z: 1900, r: 70 },
  { id: 'obstwiesen', name: 'Obstwiesen', class: 'village', x: -1950, z: -480, r: 50 },
  { id: 'wasserfall', name: 'Uracher Wasserfall', class: 'village', x: -1590, z: 660, r: 40 },
  // Felsen und Höhlen
  { id: 'hohenurach', name: 'Ruine Hohenurach', class: 'hot', x: -1045, z: -240, r: 50 },
  { id: 'rutschenfelsen', name: 'Rutschenfelsen', class: 'village', x: -2150, z: 1400, r: 50 },
  { id: 'grotte', name: 'Grotte unterm Fels', class: 'village', x: 480, z: 940, r: 35 },
  { id: 'hoehle', name: 'Höhle am Talschluss', class: 'village', x: 2330, z: 520, r: 40 },
  // Hochfläche
  { id: 'hof-am-trauf', name: 'Hof am Trauf', class: 'town', x: -200, z: 700, r: 75 },
  { id: 'nordhof', name: 'Nordhof', class: 'town', x: 170, z: -1790, r: 75 },
  { id: 'kuppenhof', name: 'Kuppenhof', class: 'village', x: 1200, z: -1630, r: 60 },
  { id: 'schafhof', name: 'Schafhof', class: 'town', x: 1950, z: 1150, r: 75 },
  { id: 'albweiler', name: 'Weiler auf der Alb', class: 'town', x: -550, z: 1900, r: 85 },
];

/** Feuer nahe an Wegen (je Gegend eines) und auf den Dorfplätzen. */
const CAMPFIRES = [
  { x: 330, z: -330 }, { x: -1450, z: -1250 }, { x: -1500, z: 250 }, { x: -1850, z: 1650 }, { x: -450, z: 950 }, { x: -250, z: -1400 },
  { x: 1150, z: -1250 }, { x: 2020, z: -1130 }, { x: 950, z: 1150 }, { x: 1700, z: 950 }, { x: -950, z: 1500 }, { x: 2100, z: 300 }, { x: 1500, z: 2050 },
  // Dorfplätze: an jedem Ort eines, damit der Weg mit einer Mütze kurz bleibt.
  { x: 495, z: -175 }, { x: -1635, z: -1650 }, { x: -885, z: -880 }, { x: 590, z: -890 }, { x: 2265, z: -1310 }, { x: 870, z: 750 },
  { x: 1365, z: 1900 }, { x: -1940, z: -480 }, { x: -1580, z: 660 }, { x: -1050, z: -235 }, { x: -2140, z: 1400 }, { x: 485, z: 940 },
  { x: 2340, z: 520 }, { x: -185, z: 700 }, { x: 185, z: -1790 }, { x: 1210, z: -1630 }, { x: 1965, z: 1150 }, { x: -535, z: 1900 },
  // Dazwischen: auf ebenen, freien Stellen, sodass es im Mittel 250 m bis zum nächsten sind.
  { x: 1640, z: -20 }, { x: 1360, z: -500 }, { x: -400, z: -580 }, { x: -1400, z: -660 }, { x: -1280, z: 1940 }, { x: 1960, z: 1700 }, { x: -960, z: -1500 },
  { x: 1200, z: -2180 }, { x: 1360, z: 500 }, { x: -40, z: 1660 }, { x: 200, z: -2340 }, { x: -1400, z: 1180 }, { x: 2280, z: -220 }, { x: -480, z: -1900 },
  { x: 2800, z: -1180 }, { x: 1840, z: -1660 }, { x: -2000, z: 2180 }, { x: -960, z: 740 }, { x: -2160, z: -1820 }, { x: -560, z: 20 }, { x: -200, z: 2340 },
  { x: -2120, z: 780 }, { x: 2560, z: -1780 }, { x: 2520, z: 1140 }, { x: -2640, z: -2100 }, { x: -2600, z: 1060 }, { x: -2880, z: 1540 }, { x: -2600, z: 2020 },
  { x: -2160, z: -2380 }, { x: 2120, z: -2140 }, { x: 2760, z: 60 }, { x: 2800, z: 1620 }, { x: 2840, z: -2260 }, { x: 2160, z: 2220 }, { x: -2480, z: -340 },
  { x: -2760, z: 140 }, { x: -880, z: 2340 }, { x: 720, z: 1660 }, { x: 440, z: 2140 }, { x: -2080, z: 220 }, { x: -1600, z: -2340 }, { x: 2800, z: -500 },
  { x: -2200, z: -980 }, { x: -2760, z: -980 }, { x: -920, z: -2260 }, { x: 960, z: 2380 }, { x: 2760, z: 2300 },
];

/** Einzelne Deckungen in der Landschaft (verschneite Holzstapel), aus einem festen Startwert. */
function boxes(): Box[] {
  const rng = Rng.fromSeed('uracher-kessel');
  const out: Box[] = [];
  const offPath = (x: number, z: number): boolean =>
    !URACH_WEGE.some((p) => {
      for (let i = 0; i + 3 < p.length; i += 2) {
        const [ax, az, bx, bz] = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!];
        const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
        const k = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)) : 0;
        if (Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k) < 9) return true;
      }
      return false;
    });
  for (let i = 0; i < 900; i += 1) {
    const b = { x: rng.int(5900) - 2950, z: rng.int(4900) - 2450, w: 2 + rng.int(3), d: 2 + rng.int(3), h: 2 };
    if (offPath(b.x, b.z)) out.push(b);
  }
  return out;
}

/** Bauten je Ort. Fest gesetzt sind nur die Wahrzeichen: Ruine, Höhlen und Wasserfall; alles andere verteilt `settle` auf ebene Stellen. */
export const URACH_SITES: Readonly<Record<string, SitePlan>> = {
  'bad-urach': { kits: { fachwerk: 7, huette: 3, scheune: 1, turm: 1 } },
  talmuehle: { kits: { fachwerk: 3, scheune: 1, huette: 2 } },
  saegewerk: { kits: { scheune: 3, huette: 3, turm: 1 } },
  schmiede: { kits: { fachwerk: 1, huette: 2 } },
  dreitaelereck: { kits: { fachwerk: 3, scheune: 1, huette: 1, turm: 1 } },
  flusswiesen: { kits: { scheune: 1, huette: 2 } },
  'untere-muehle': { kits: { fachwerk: 3, scheune: 1, huette: 2 } },
  obstwiesen: { kits: { scheune: 1, huette: 2 } },
  wasserfall: { kits: { huette: 1 }, fixed: [{ kit: 'wasserfall', x: -23, z: 6, turn: 3 }] },
  hohenurach: { kits: {}, fixed: [{ kit: 'ruine', x: 0, z: 5 }] },
  rutschenfelsen: { kits: { turm: 1, huette: 2 } },
  grotte: { kits: { huette: 1 }, fixed: [{ kit: 'hoehle', x: -2, z: -15 }] },
  hoehle: { kits: { huette: 1 }, fixed: [{ kit: 'hoehle', x: 14, z: -16, turn: 1 }] },
  'hof-am-trauf': { kits: { fachwerk: 2, scheune: 2, huette: 2 } },
  nordhof: { kits: { fachwerk: 2, scheune: 2, huette: 2 } },
  kuppenhof: { kits: { fachwerk: 1, scheune: 1, turm: 1 } },
  schafhof: { kits: { fachwerk: 1, scheune: 3, huette: 2 } },
  albweiler: { kits: { fachwerk: 4, scheune: 1, huette: 2, turm: 1 } },
};

export const URACHER_KESSEL: MapSpec = {
  id: 'uracher-kessel',
  name: 'Uracher Kessel',
  size: 6000,
  depth: 5000,
  relief: 'urach-10m',
  places: URACH_PLACES,
  obstacles: boxes(),
  campfires: CAMPFIRES,
  sites: URACH_SITES,
  paths: URACH_WEGE,
};

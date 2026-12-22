import { Rng } from '@brett-und-blatt/engine';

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

/** Feuer nahe an Wegen, je Gegend eines. */
const CAMPFIRES = [
  { x: 330, z: -330 }, { x: -1450, z: -1250 }, { x: -1500, z: 250 }, { x: -1850, z: 1650 }, { x: -450, z: 950 }, { x: -250, z: -1400 },
  { x: 1150, z: -1250 }, { x: 2020, z: -1130 }, { x: 950, z: 1150 }, { x: 1700, z: 950 }, { x: -950, z: 1500 }, { x: 2100, z: 300 }, { x: 1500, z: 2050 },
];

/** Häuser je Ort und einzelne Deckungen in der Landschaft, aus einem festen Startwert. */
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
  for (const p of URACH_PLACES) {
    const houses = p.class === 'village' ? 5 : p.id === 'bad-urach' ? 16 : 9;
    for (let i = 0; i < houses; i += 1) {
      const a = (i / houses) * Math.PI * 2 + rng.next() * 0.4;
      const d = p.r * (0.3 + rng.next() * 0.65);
      const b = { x: Math.round(p.x + Math.cos(a) * d), z: Math.round(p.z + Math.sin(a) * d), w: 5 + rng.int(6), d: 5 + rng.int(6), h: 3 };
      if (offPath(b.x, b.z)) out.push(b);
    }
  }
  for (let i = 0; i < 900; i += 1) {
    const b = { x: rng.int(5900) - 2950, z: rng.int(4900) - 2450, w: 2 + rng.int(3), d: 2 + rng.int(3), h: 2 };
    if (offPath(b.x, b.z)) out.push(b);
  }
  return out;
}

export const URACHER_KESSEL: MapSpec = {
  id: 'uracher-kessel',
  name: 'Uracher Kessel',
  size: 6000,
  depth: 5000,
  relief: 'urach-10m',
  places: URACH_PLACES,
  obstacles: boxes(),
  campfires: CAMPFIRES,
  paths: URACH_WEGE,
};

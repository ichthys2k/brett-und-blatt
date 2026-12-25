import { ALLEY_BOONS, ALLEY_CAMPS, ALLEY_LANES, ALLEY_SNOWMEN, buildAlley } from './alley';
import { ARENA, BOONS, CAMPS, LANES, LANE_NAMES, SNOWMEN, flagOf, type ArenaLayout, type BoonKind, type Point, type SnowmanSpot } from './arena';
import type { EventSpec } from './events';

/*
 * Karten als Daten. Alle haben 72 × 72 Felder und dieselben Häuser (Öfen und Buden, siehe `arena.ts`); der Marktplatz ist die
 * Karte, wenn in den Optionen keine steht.
 */

export const MAP_IDS = ['marktplatz', 'kugel'] as const;
export type MapId = (typeof MAP_IDS)[number];
export const isMapId = (v: unknown): v is MapId => (MAP_IDS as readonly unknown[]).includes(v);

export interface MapSpec {
  id: MapId;
  name: string;
  /** Satz zur Wahl in der Aufstellung. */
  hint: string;
  /** Untertitel der Aufstellung. */
  intro: string;
  layout: ArenaLayout;
  /** Wegmitten von Team Brett nach Team Blatt. */
  lanes: readonly (readonly Point[])[];
  laneNames: readonly string[];
  /** Reihenfolge: je Team, je Weg, außen vor innen. */
  snowmen: readonly SnowmanSpot[];
  camps: readonly Point[];
  boons: readonly { kind: BoonKind; x: number; z: number }[];
  /** Teamfahnen (Brett, Blatt). */
  flags: readonly [Point, Point];
  /** Helfer mehr je Welle und Weg. */
  waveExtra: number;
  /** Wiederkehrendes Ereignis dieser Karte. */
  event?: EventSpec;
}

const FLAGS: readonly [Point, Point] = [flagOf(1), flagOf(2)];

export const MARKTPLATZ: MapSpec = {
  id: 'marktplatz',
  name: 'Marktplatz',
  hint: 'Zwei Wege mit einem Wäldchen dazwischen.',
  intro: 'Drei gegen drei auf dem verschneiten Marktplatz. Taut die Schneemänner und die Fahne der anderen auf!',
  layout: ARENA,
  lanes: LANES,
  laneNames: LANE_NAMES,
  snowmen: SNOWMEN,
  camps: CAMPS,
  boons: BOONS,
  flags: FLAGS,
  waveExtra: 0,
};

export const KUGEL: MapSpec = {
  id: 'kugel',
  name: 'Die große Kugel',
  hint: 'Eine breite Gasse. Rollt die Riesen-Schneekugel zu den anderen!',
  intro: 'Drei gegen drei in der Schneegasse. Rollt die große Schneekugel gemeinsam in die Schneemänner der anderen!',
  layout: buildAlley(),
  lanes: ALLEY_LANES,
  laneNames: ['Schneegasse'],
  snowmen: ALLEY_SNOWMEN,
  camps: ALLEY_CAMPS,
  boons: ALLEY_BOONS,
  flags: FLAGS,
  waveExtra: 1,
  event: {
    kind: 'kugel',
    // Sekunden je Rundenlänge: erste Ankündigung, Vorwarnzeit, Pause nach der Ankunft bis zur nächsten Ankündigung.
    timing: { 5: { first: 65, announce: 12, gap: 55 }, 8: { first: 105, announce: 15, gap: 85 }, 12: { first: 135, announce: 15, gap: 105 } },
  },
};

export const MAPS: Readonly<Record<MapId, MapSpec>> = { marktplatz: MARKTPLATZ, kugel: KUGEL };

export const mapOf = (s: { options: { map?: MapId } }): MapSpec => MAPS[s.options.map ?? 'marktplatz'];

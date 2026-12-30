/*
 * Drei Karten aus Figurenzauber stehen auch begehbar in der Open World: die Schule bei Betzingen, die Altstadt am Tübinger Sattel (Neckarseite,
 * unterhalb des Schlossbergs) und die Burg Lichtenstein oben am Albtrauf. Hier stehen Lage, Boden, Treppen und feste
 * Körper; gezeichnet werden sie von `ui/Kartenorte.tsx` mit denselben Kartenbildern wie im Spiel. Gerechnet wird in den
 * Maßen der Karte (`map.ts` in `world-figurenzauber`), verschoben um `lage`. Tore stehen offen, Fallgatter und
 * Geheimwege gibt es nur in einer Runde. Das Gelände bleibt unverändert, darunter steht gemauerter Grund; den Keller der Schule gibt es deshalb nur in der Runde.
 */
import { KELLERLUKEN, ladderNormal, mapById, type FzBox, type FzMap, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import type { WorldSensorSpec, WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

export interface KartenOrt {
  id: 'altstadt' | 'burg' | 'schule';
  name: string;
  /** Nullpunkt der Karte in der Welt: Mitte (x, z) und Höhe des Kartenbodens (y). */
  lage: Vec3;
  /** Die Karte, wie sie hier steht: ohne Gatter, mit Tor zur Treppe. */
  map: FzMap;
  /** Treppen und Unterbau, nur hier. */
  zutaten: readonly FzBox[];
  /** Portal, das eine Runde auf dieser Karte beginnt (auf dem Gelände, nicht auf der Karte). */
  eingang: { x: number; z: number; drehung: 0 | 90 | 180 | 270 };
}

type Rect = readonly [x0: number, x1: number, z0: number, z1: number];
const box = (look: string, [x0, x1, z0, z1]: Rect, y0: number, y1: number): FzBox => ({ x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, d: z1 - z0, look, wall: { noJump: true } });

/** Treppe von der Kartenkante `von` (x) nach außen (`richtung`), Stufen 0,3 m hoch und 0,5 m tief bis `tief` Meter unter den Boden. */
function treppe(look: string, von: number, richtung: 1 | -1, [z0, z1]: readonly [number, number], tief: number, grund: number): FzBox[] {
  return Array.from({ length: Math.ceil(tief / 0.3) }, (_, i) => {
    const [a, b] = [von + richtung * 0.5 * i, von + richtung * 0.5 * (i + 1)];
    return box(look, [Math.min(a, b), Math.max(a, b), z0, z1], grund, -0.3 * (i + 1));
  });
}

/** Teilt die Ostmauer der Altstadt für das Tor zur Straße. */
function mitOsttor(solids: readonly FzBox[], [z0, z1]: readonly [number, number]): FzBox[] {
  return solids.flatMap((b) => {
    if (b.look !== 'mauer' || b.x < 24 || b.w > 1) return [b];
    const [a, e] = [b.z - b.d / 2, b.z + b.d / 2];
    return [
      { ...b, z: (a + z0) / 2, d: z0 - a },
      { ...b, z: (z1 + e) / 2, d: e - z1 },
    ];
  });
}

const OSTTOR = [6.4, 9.6] as const;
const altstadt = mapById('altstadt');
const burg = mapById('burg-lichtenstein');

const schule = mapById('schule');

/** Alles über der Erde: der Keller läge im Gelände, seine Luken werden zugedeckt. */
const ueberErde = (b: FzBox): boolean => b.y >= -0.5;
const deckel = KELLERLUKEN.map((r) => box('diele', r, -0.4, 0));

const ORTE_MIT_KARTE: readonly KartenOrt[] = [
  {
    id: 'altstadt',
    name: 'Altstadt',
    // Der Boden liegt knapp über dem höchsten Punkt des Hangs darunter, sonst ragt er in die Gassen.
    lage: [-1095, 10.85, -895],
    map: { ...altstadt, solids: mitOsttor(altstadt.solids, OSTTOR), winches: [], secrets: [], doors: [] },
    zutaten: [
      // Neckarmauer: trägt die Stadt über dem Hang.
      box('mauer', [-24.6, 24.6, -24.6, 30], -14, -1),
      ...treppe('stein', 24.6, 1, OSTTOR, 4.2, -8),
    ],
    // Mittig vor dem Fuß der Treppe.
    eingang: { x: -1061.5, z: -887, drehung: 90 },
  },
  {
    id: 'burg',
    name: 'Burg Lichtenstein',
    lage: [308, 39, 1043],
    // Ohne das Gatter am Vorplatz (flacher Holzkasten an der Brücke).
    map: { ...burg, solids: burg.solids.filter((b) => !(b.look === 'holz' && b.z > 24)), winches: [], secrets: [], doors: [] },
    zutaten: treppe('fels', -22, -1, [27, 31], 5.1, -5),
    eingang: { x: 272, z: 1052, drehung: 270 },
  },
  {
    id: 'schule',
    name: 'Schule',
    // Auf der freien Wiese westlich von Betzingen (`BAUFLAECHEN`), knapp über dem ebenen Gelände.
    lage: [-536, 0.02, -6],
    map: { ...schule, solids: [...schule.solids.filter(ueberErde), ...deckel], ladders: (schule.ladders ?? []).filter(ueberErde), winches: [], secrets: [], doors: [], lifts: [], power: undefined },
    zutaten: [],
    eingang: { x: -536, z: 27, drehung: 0 },
  },
];

/** Die Tübinger Landschaft gibt es nur in der neuen (`geo/landschaft.ts`). */
export const KARTEN_ORTE: readonly KartenOrt[] = ORTE_MIT_KARTE.filter((o) => o.id !== 'altstadt' || NEUE_LANDSCHAFT);

const boxen = (o: KartenOrt): FzBox[] => [...o.map.solids, ...o.zutaten];
const inWelt = (o: KartenOrt, x: number, y: number, z: number): [number, number, number] => [o.lage[0] + x, o.lage[1] + y, o.lage[2] + z];

/** Feste Körper für die Bewegung: genau die Kästen, anders als `Blocker` nicht bis zum Boden verlängert. */
export function kartenColliders(): WorldStaticColliderSpec[] {
  return KARTEN_ORTE.flatMap((o) =>
    boxen(o).map((b, i): WorldStaticColliderSpec => ({
      kind: 'cuboid',
      id: `karte-${o.id}-${i}`,
      position: inWelt(o, b.x, b.y + b.h / 2, b.z),
      half: [b.w / 2, b.h / 2, b.d / 2],
      ...(b.wall ? { wall: b.wall } : {}),
    })),
  );
}

/** Leitern und Trampoline der Karten. */
export function kartenSensoren(): WorldSensorSpec[] {
  return KARTEN_ORTE.flatMap((o) => [
    ...(o.map.ladders ?? []).map((b, i): WorldSensorSpec => ({ id: `karte-${o.id}-leiter-${i}`, kind: 'ladder', position: inWelt(o, b.x, b.y + b.h / 2, b.z), half: [b.w / 2, b.h / 2, b.d / 2], normal: b.n ?? ladderNormal(o.map, b) })),
    ...o.map.solids.flatMap((b, i): WorldSensorSpec[] => (b.bounce ? [{ id: `karte-${o.id}-feder-${i}`, kind: 'spring', boost: b.bounce, position: inWelt(o, b.x, b.y + b.h + 0.2, b.z), half: [b.w / 2 - 0.1, 0.2, b.d / 2 - 0.1] }] : [])),
  ]);
}

/** Steckt der Punkt (mit Abstand `r`) in einer Mauer? Für die Kamera. */
export function inKartenOrt(x: number, z: number, y: number, r = 0.2): boolean {
  return KARTEN_ORTE.some((o) => {
    const [lx, ly, lz] = [x - o.lage[0], y - o.lage[1], z - o.lage[2]];
    if (Math.abs(lx) > 45 || Math.abs(lz) > 45) return false;
    return boxen(o).some((b) => Math.abs(lx - b.x) < b.w / 2 + r && Math.abs(lz - b.z) < b.d / 2 + r && ly > b.y - r && ly < b.y + b.h + r);
  });
}

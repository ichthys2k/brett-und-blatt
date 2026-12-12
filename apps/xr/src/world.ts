/**
 * Raumplan der Taverne (VR-Taverne T0, #907): Die Welt hat ein eigenes Koordinatensystem
 * (Meter, y nach oben, Ursprung in der Raummitte am Boden). Tische sind Objekte mit eigener Lage;
 * der Spieltisch ist einer davon. Reine Daten und Rechnung ohne three.js – dieselben Angaben bauen
 * die Szene, die Kollisionswelt der Physik und die Tests.
 */
import type { ColliderSpec, Vec3 } from '@brett-und-blatt/physik3d/colliders';
export type { ColliderSpec, Vec3 };

/** Innenmaße des Schankraums: halbe Breite (x), halbe Tiefe (z), Höhe bis zur Decke. */
export const ROOM = { halfX: 4, halfZ: 4, height: 3.2, wallThickness: 0.2 } as const;

export interface TableSpot {
  id: string;
  /** Mitte der Tischplatte (Oberseite). */
  center: Vec3;
  radius: number;
  /** Dicke der Platte. */
  top: number;
  /** Der Tisch, an dem die Partie des Raums läuft (heute genau einer). */
  game: boolean;
  /** Plätze rundum (Winkel um die Hochachse, 0 = Richtung +z). */
  chairs: number[];
}

/** Der Spieltisch steht wie bisher vor dem Betrachter; der eigene Platz liegt Richtung +z. */
export const GAME_TABLE: TableSpot = { id: 'spieltisch', center: [0, 0.74, -0.55], radius: 0.62, top: 0.05, game: true, chairs: [] };

/**
 * Weitere Tische in der Taverne (noch ohne Partie, zum Ansehen; Sitzen kommt in T3). Seit T1 (#908)
 * das Modell „tisch-rund“ (Platte 80 cm, 75 cm hoch); `stools` setzt Hocker statt Stühle.
 */
export const SIDE_TABLES: (TableSpot & { stools?: boolean })[] = [
  { id: 'kamintisch', center: [-2.7, 0.75, 0.75], radius: 0.4, top: 0.04, game: false, chairs: [0.9, 2.4, 4.0, 5.5] },
  { id: 'fenstertisch', center: [2.75, 0.75, -1.3], radius: 0.4, top: 0.04, game: false, chairs: [Math.PI, (3 * Math.PI) / 2, 0] },
  { id: 'ecktisch', center: [2.3, 0.75, 2.2], radius: 0.4, top: 0.04, game: false, chairs: [Math.PI / 4, (5 * Math.PI) / 4, (3 * Math.PI) / 4], stools: true },
];

export const TABLES: TableSpot[] = [GAME_TABLE, ...SIDE_TABLES];

/**
 * Der Kamin (T1): gemauerter Kaminblock bis zur Decke in der hinteren linken Ecke, schräg zum Raum.
 * `position` ist die Mitte der Rückseite am Boden, `yaw` die Blickrichtung (0 = +z).
 * Öffnung und Feuer liegen vorn in der Mitte.
 */
export const FIREPLACE = { position: [-3.1, 0, -2.9] as Vec3, yaw: Math.PI / 4, width: 1.9, height: ROOM.height, depth: 0.7, opening: { width: 1.0, height: 0.8, depth: 0.5 }, hearth: 0.3 };

/** Punkt vor dem Kamin, `ahead` Meter vor der Vorderseite und `side` Meter seitlich (rechts positiv). */
export function beforeFireplace(ahead: number, side = 0): Vec3 {
  const f = FIREPLACE;
  const fx = Math.sin(f.yaw);
  const fz = Math.cos(f.yaw);
  const d = f.depth + ahead;
  return [f.position[0] + fx * d + fz * side, 0, f.position[2] + fz * d - fx * side];
}

/** Mitte des Kaminblocks am Boden (für Körper und Kollision). */
export const FIREPLACE_CENTER: Vec3 = beforeFireplace(-FIREPLACE.depth / 2);

/** Mitte des Feuers (auf dem Boden der Feuerstelle). */
export const FIRE_POSITION: Vec3 = beforeFireplace(-FIREPLACE.opening.depth / 2);

/**
 * Osternest (Versteck): am Boden **hinter** dem Kaminblock, in der Ecke zur Rückwand. Man sieht es
 * nur, wenn man rechts neben dem Kamin durch den Spalt zur Wand späht. Wer es antippt, bekommt eine
 * Sprechblase (`scene/tavern/EasterNest.tsx`); `bubble` liegt vor dem Spalt, damit man sie lesen kann.
 */
export const EASTER_NEST = { position: [-2.74, 0, -3.66] as Vec3, radius: 0.13, bubble: [-2.28, 0.68, -3.68] as Vec3, text: 'A.B. ist der Beste!' } as const;

/** Fenster in den Wänden (Mitte, Breite, Höhe; `wall` = Wand, in der es sitzt). */
export interface WindowSpot {
  wall: 'rechts' | 'hinten' | 'links' | 'vorn';
  center: Vec3;
  width: number;
  height: number;
}
export const WINDOWS: WindowSpot[] = [
  { wall: 'rechts', center: [ROOM.halfX, 1.6, -1.3], width: 0.9, height: 1.2 },
  { wall: 'rechts', center: [ROOM.halfX, 1.6, 1.0], width: 0.9, height: 1.2 },
  { wall: 'vorn', center: [-1.2, 1.6, ROOM.halfZ], width: 0.9, height: 1.2 },
];

/** Wanduhr (T1): an der Rückwand zwischen Kamin und Bilderrahmen. */
export const WALL_CLOCK = { position: [-1.35, 2.05, -ROOM.halfZ + 0.04] as Vec3, radius: 0.22 };

/**
 * Ein Möbelstück: Name der Datei in `public/modelle` (ohne .glb) oder – mit Punkt im Namen – Schlüssel
 * im Figurenkatalog von `tisch3d` (eigene Modelle der Wirtsstube, #1498). Lage am Boden, Drehung.
 */
export interface Furnishing {
  model: string;
  position: Vec3;
  yaw: number;
  /** Halbe Grundfläche für die Kollisionswelt (Breite, Tiefe); fehlt bei Kleinem auf Tischen. */
  footprint?: [number, number];
  height?: number;
  /** Nur Katalogmodelle: Zielhöhe und größte Breite in Metern (das Modell wird gleichmäßig eingepasst). */
  size?: { height: number; width?: number };
  /** Nur Katalogmodelle: zusätzliche Drehung, wenn das Modell quer zu seiner Grundfläche steht. */
  turn?: number;
}

const onTable = (t: TableSpot, dx = 0, dz = 0): Vec3 => [t.center[0] + dx, t.center[1], t.center[2] + dz];
const [KAMINTISCH, FENSTERTISCH, ECKTISCH] = SIDE_TABLES as [TableSpot, TableSpot, TableSpot];

/** Modellhöhe des Tresens (mit Fässchen); die Tischfläche, auf der etwas steht, liegt bei 61 % davon. */
const COUNTER_MODEL = 1.4;
export const COUNTER_HEIGHT = COUNTER_MODEL * 0.61;

/** Alles, was außer Tischen, Stühlen und Hockern im Raum steht (T1, Poly-Haven-Modelle, CC0). */
export const FURNISHINGS: Furnishing[] = [
  // Zwei Sessel vor dem Kamin, dem Feuer zugewandt.
  { model: 'sessel', position: beforeFireplace(1.35, -0.55), yaw: FIREPLACE.yaw + Math.PI + 0.25, footprint: [0.42, 0.42], height: 1.06 },
  { model: 'sessel', position: beforeFireplace(1.35, 0.55), yaw: FIREPLACE.yaw + Math.PI - 0.25, footprint: [0.42, 0.42], height: 1.06 },
  // Regal mit Spielen an der Rückwand, Bänke an Rück- und linker Wand.
  { model: 'regal', position: [1.25, 0, -ROOM.halfZ + 0.3], yaw: 0, footprint: [0.69, 0.29], height: 2.06 },
  { model: 'wirtsstube.bank', position: [2.9, 0, -ROOM.halfZ + 0.28], yaw: 0, footprint: [0.6, 0.25], height: 0.72, size: { height: 0.89, width: 1.2 }, turn: Math.PI / 2 },
  { model: 'wirtsstube.bank', position: [-ROOM.halfX + 0.28, 0, 2.3], yaw: Math.PI / 2, footprint: [0.6, 0.25], height: 0.72, size: { height: 0.89, width: 1.2 }, turn: Math.PI / 2 },
  // Schanktresen an der linken Wand; vorn links zwei weitere, vorn rechts die Kisten.
  { model: 'wirtsstube.tresen', position: [-ROOM.halfX + 0.36, 0, -0.75], yaw: Math.PI / 2, footprint: [0.7, 0.34], height: COUNTER_HEIGHT, size: { height: COUNTER_MODEL } },
  { model: 'arena.fass', position: [-3.55, 0, 3.45], yaw: 1.7, footprint: [0.3, 0.3], height: 0.75, size: { height: 0.75, width: 0.6 } },
  { model: 'arena.fass', position: [-2.95, 0, 3.6], yaw: 0.6, footprint: [0.26, 0.26], height: 0.66, size: { height: 0.66, width: 0.52 } },
  { model: 'arena.kisten', position: [3.45, 0, 3.5], yaw: -0.3, footprint: [0.34, 0.34], height: 0.75, size: { height: 0.75, width: 0.68 } },
  { model: 'eimer', position: beforeFireplace(0.35, 1.25), yaw: 0.6, footprint: [0.18, 0.18], height: 0.55 },
  // Kupferkessel und schlafender Hund am Kamin, Truhe an der rechten Wand.
  { model: 'wirtsstube.kessel', position: beforeFireplace(0.25, -0.75), yaw: FIREPLACE.yaw, footprint: [0.2, 0.2], height: 0.42, size: { height: 0.42, width: 0.4 } },
  { model: 'wirtsstube.hund', position: beforeFireplace(0.7, 0), yaw: FIREPLACE.yaw + 0.5, footprint: [0.26, 0.22], height: 0.25, size: { height: 0.3, width: 0.55 } },
  { model: 'wirtsstube.truhe', position: [ROOM.halfX - 0.34, 0, -2.75], yaw: -Math.PI / 2, footprint: [0.34, 0.26], height: 0.55, size: { height: 0.55, width: 0.68 }, turn: Math.PI / 2 },
  // Kleines auf den Tischen.
  { model: 'laterne', position: onTable(KAMINTISCH), yaw: 0.3 },
  { model: 'laterne', position: onTable(FENSTERTISCH), yaw: 1.1 },
  { model: 'laterne', position: onTable(ECKTISCH), yaw: 2.0 },
  { model: 'wirtsstube.brotzeit', position: onTable(KAMINTISCH, 0.2, 0.1), yaw: 0.6, size: { height: 0.12, width: 0.24 } },
  { model: 'schale', position: onTable(FENSTERTISCH, -0.18, 0.12), yaw: 0 },
  { model: 'teller', position: onTable(ECKTISCH, 0.15, -0.15), yaw: 1 },
];

const counter = (z: number, x = 0): Vec3 => [-ROOM.halfX + 0.36 + x, COUNTER_HEIGHT, -0.75 + z];

/**
 * Was an Wand und Decke hängt oder auf dem Tresen steht (ohne Kollisionskörper). `position` ist wie
 * überall die Unterkante.
 */
export const INN_DECOR: Furnishing[] = [
  { model: 'wirtsstube.regal', position: [-ROOM.halfX + 0.16, 1.55, -0.75], yaw: Math.PI / 2, size: { height: 0.9, width: 1.3 } },
  { model: 'wirtsstube.krug', position: counter(-0.2), yaw: 0.6, size: { height: 0.22, width: 0.18 } },
  { model: 'wirtsstube.brezel', position: counter(0.08, 0.06), yaw: -0.3, size: { height: 0.1, width: 0.3 } },
  { model: 'wirtsstube.katze', position: counter(-0.56), yaw: Math.PI / 2 - 0.4, size: { height: 0.3, width: 0.24 } },
  { model: 'wirtsstube.kraeuter', position: [-ROOM.halfX + 0.3, 2.55, 0.2], yaw: 0, size: { height: 0.5 } },
  { model: 'wirtsstube.kraeuter', position: [-ROOM.halfX + 0.3, 2.55, -1.65], yaw: 1.3, size: { height: 0.5 } },
  // Wagenrad-Leuchter über dem Spieltisch, die Kette endet an der Decke.
  { model: 'wirtsstube.leuchter', position: [GAME_TABLE.center[0], ROOM.height - 0.9, GAME_TABLE.center[2]], yaw: 0.3, size: { height: 0.9, width: 0.95 } },
];

/** Der Kronleuchter hängt über dem Spieltisch von der Decke. */
export const CHANDELIER: Vec3 = [GAME_TABLE.center[0], ROOM.height - 0.02, GAME_TABLE.center[2]];
/** Bilderrahmen an der Rückwand. */
export const PICTURE: Vec3 = [-0.35, 1.7, -ROOM.halfZ + 0.01];
/** Bildfläche im Rahmen (Breite, Höhe) und Abstand vor dessen Glas: dort hängt Rübezahls Porträt. */
export const PORTRAIT = { size: [0.52, 0.76] as const, ahead: 0.0125 };

/** Abstand der Stühle von der Tischmitte. */
export const chairDistance = (table: TableSpot): number => table.radius + 0.38;

/** Mitte des Stuhls zu einem Winkel am Tisch (am Boden). */
export function chairPosition(table: TableSpot, angle: number): Vec3 {
  const r = chairDistance(table);
  return [table.center[0] + Math.sin(angle) * r, 0, table.center[2] + Math.cos(angle) * r];
}

/**
 * Feste Körper der Welt für die Physik: Boden, vier Wände, Decke, Kamin und je Tisch Platte und Fuß.
 * `onlyGameTable` (Mixed Reality): nur die Platte des Spieltischs, alles andere ist echte Umgebung.
 */
export function worldColliders({ onlyGameTable = false, tableScale = 1 }: { onlyGameTable?: boolean; tableScale?: number } = {}): ColliderSpec[] {
  const tableBodies = (t: TableSpot, scale: number): ColliderSpec[] => {
    const top: ColliderSpec = { kind: 'cylinder', id: `${t.id}-platte`, position: [t.center[0], t.center[1] - (t.top * scale) / 2, t.center[2]], halfHeight: (t.top * scale) / 2, radius: t.radius * scale };
    if (onlyGameTable) return [top];
    const foot: ColliderSpec = { kind: 'cylinder', id: `${t.id}-fuss`, position: [t.center[0], (t.center[1] - t.top) / 2, t.center[2]], halfHeight: (t.center[1] - t.top) / 2, radius: 0.1 };
    return [top, foot];
  };
  if (onlyGameTable) return tableBodies(GAME_TABLE, tableScale);
  const w = ROOM.wallThickness / 2;
  const h = ROOM.height / 2;
  const fp = FIREPLACE;
  return [
    { kind: 'cuboid', id: 'boden', position: [0, -w, 0], half: [ROOM.halfX + w * 2, w, ROOM.halfZ + w * 2] },
    { kind: 'cuboid', id: 'decke', position: [0, ROOM.height + w, 0], half: [ROOM.halfX + w * 2, w, ROOM.halfZ + w * 2] },
    { kind: 'cuboid', id: 'wand-hinten', position: [0, h, -ROOM.halfZ - w], half: [ROOM.halfX + w * 2, h, w] },
    { kind: 'cuboid', id: 'wand-vorn', position: [0, h, ROOM.halfZ + w], half: [ROOM.halfX + w * 2, h, w] },
    { kind: 'cuboid', id: 'wand-links', position: [-ROOM.halfX - w, h, 0], half: [w, h, ROOM.halfZ + w * 2] },
    { kind: 'cuboid', id: 'wand-rechts', position: [ROOM.halfX + w, h, 0], half: [w, h, ROOM.halfZ + w * 2] },
    { kind: 'cuboid', id: 'kamin', position: [FIREPLACE_CENTER[0], fp.height / 2, FIREPLACE_CENTER[2]], half: [fp.width / 2, fp.height / 2, fp.depth / 2], yaw: fp.yaw },
    ...FURNISHINGS.filter((f) => f.footprint).map((f, i): ColliderSpec => ({ kind: 'cuboid', id: `${f.model}-${i}`, position: [f.position[0], f.position[1] + (f.height ?? 0.5) / 2, f.position[2]], half: [f.footprint![0], (f.height ?? 0.5) / 2, f.footprint![1]], yaw: f.yaw })),
    ...TABLES.flatMap((t) => tableBodies(t, 1)),
  ];
}

/** Liegt ein Punkt im Schankraum? `margin` ist der Abstand zu den Wänden (waagerecht); Boden und Decke zählen ab 1 cm Toleranz. */
export function insideRoom(p: Vec3, margin = 0): boolean {
  return Math.abs(p[0]) <= ROOM.halfX - margin && Math.abs(p[2]) <= ROOM.halfZ - margin && p[1] >= -0.01 && p[1] <= ROOM.height + 0.01;
}

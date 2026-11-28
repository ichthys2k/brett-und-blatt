/**
 * Raumplan der Taverne (VR-Taverne T0, #907): Die Welt hat ein eigenes Koordinatensystem
 * (Meter, y nach oben, Ursprung in der Raummitte am Boden). Tische sind Objekte mit eigener Lage;
 * der Spieltisch ist einer davon. Reine Daten und Rechnung ohne three.js – dieselben Angaben bauen
 * die Szene, die Kollisionswelt der Physik und die Tests.
 */
export type Vec3 = [number, number, number];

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

/** Weitere Tische in der Taverne (noch ohne Partie, zum Ansehen; Sitzen kommt in T3). */
export const SIDE_TABLES: TableSpot[] = [
  { id: 'kamintisch', center: [-2.55, 0.74, -0.6], radius: 0.5, top: 0.05, game: false, chairs: [0.6, 2.2, 3.8, 5.4] },
  { id: 'fenstertisch', center: [2.4, 0.74, -1.6], radius: 0.5, top: 0.05, game: false, chairs: [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2] },
  { id: 'ecktisch', center: [2.3, 0.74, 2.0], radius: 0.45, top: 0.05, game: false, chairs: [Math.PI / 4, (5 * Math.PI) / 4] },
];

export const TABLES: TableSpot[] = [GAME_TABLE, ...SIDE_TABLES];

/** Wo der Kamin steht (Mitte der Rückwand des Kamins am Boden) und wohin er schaut. */
export const FIREPLACE = { position: [-2.6, 0, -2.2] as Vec3, yaw: Math.PI / 4, width: 1.6, height: 1.8, depth: 0.5 };

/** Abstand der Stühle von der Tischmitte. */
export const chairDistance = (table: TableSpot): number => table.radius + 0.38;

/** Mitte des Stuhls zu einem Winkel am Tisch (am Boden). */
export function chairPosition(table: TableSpot, angle: number): Vec3 {
  const r = chairDistance(table);
  return [table.center[0] + Math.sin(angle) * r, 0, table.center[2] + Math.cos(angle) * r];
}

export type ColliderSpec =
  | { kind: 'cuboid'; id: string; position: Vec3; half: Vec3; yaw?: number }
  | { kind: 'cylinder'; id: string; position: Vec3; halfHeight: number; radius: number };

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
    { kind: 'cuboid', id: 'kamin', position: [fp.position[0], fp.height / 2, fp.position[2]], half: [fp.width / 2, fp.height / 2, fp.depth / 2], yaw: fp.yaw },
    ...TABLES.flatMap((t) => tableBodies(t, 1)),
  ];
}

/** Liegt ein Punkt im Schankraum? `margin` ist der Abstand zu den Wänden (waagerecht); Boden und Decke zählen ab 1 cm Toleranz. */
export function insideRoom(p: Vec3, margin = 0): boolean {
  return Math.abs(p[0]) <= ROOM.halfX - margin && Math.abs(p[2]) <= ROOM.halfZ - margin && p[1] >= -0.01 && p[1] <= ROOM.height + 0.01;
}

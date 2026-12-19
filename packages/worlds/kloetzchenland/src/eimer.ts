import { BLOCK_AIR, BLOCK_WATER, raycastVoxel, type VoxelBlockQuery } from '@brett-und-blatt/welt3d/light';

/*
 * Wasser-Eimer von Klötzchenland (Welten-Ausbau 3.W2, Teil 1). Reine Rechnung ohne three, React und DOM; die Bühne setzt die
 * Zellen nur (wie bei `formen.ts`).
 *
 * Zwei Gegenstände: `eimer` (leer) und `eimer-wasser` (gefüllt). Wer einen leeren Eimer hält und auf eine Wasserquelle zielt,
 * nimmt sie auf (die Quelle wird Luft, der Eimer wird gefüllt); wer einen vollen Eimer hält und auf einen freien Platz zielt,
 * gießt sie dort wieder aus (der Block wird `BLOCK_WATER`, der Eimer wird leer). Das Wasser bleibt also erhalten – nichts geht
 * verloren und nichts entsteht aus dem Nichts. Aufgenommen werden nur Quellen (echte Blöcke, auch die Seen des Generators);
 * Fließwasser ist berechnet und kein Block (`welt3d/src/voxel/wasser.ts`), es verschwindet von selbst, wenn seine Quelle fort ist,
 * und eine neu gesetzte Quelle fließt nach denselben Regeln wie jede andere. Es gibt deshalb nichts zu verschicken: Aufnehmen und
 * Ausgießen sind gewöhnliche Block-Änderungen (Bau-Recht, Delta, Speicher wie bei jedem Block).
 *
 * Abnutzung: wie bei den Werkzeugen nur eine Anzeige (`werkzeug.ts`, Schlüssel `eimer`), jedes Aufnehmen und Ausgießen zählt
 * einmal; an der Werkbank wird der Eimer wieder wie neu. Er zerbricht nie, wird nie langsamer und geht nie verloren.
 */

export const ITEM_EIMER = 'eimer';
export const ITEM_EIMER_WASSER = 'eimer-wasser';

/** Wie weit der Eimer reicht (Blöcke), wie „Benutzen“. */
export const BUCKET_REACH = 4;

const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.65;

export const BUCKET_NOTICE_NO_WATER = 'Hier ist keine Wasserquelle. Ziele auf stehendes Wasser.';
export const BUCKET_NOTICE_NO_ROOM = 'Hier kannst du kein Wasser ausgießen.';
export const BUCKET_NOTICE_FILLED = 'Eimer gefüllt.';
export const BUCKET_NOTICE_POURED = 'Wasser ausgegossen.';

/** Was die Rechnung von der Welt braucht (erfüllt `VoxelWorldGrid`). */
export interface BucketWorld {
  getBlock(x: number, y: number, z: number): number;
  isInsideWorld(x: number, y: number, z: number): boolean;
}

export interface BucketCell {
  x: number;
  y: number;
  z: number;
  block: number;
  meta: number;
}

export type BucketPlan = { ok: true; cells: BucketCell[]; to: typeof ITEM_EIMER | typeof ITEM_EIMER_WASSER } | { ok: false; reason: string };

/** Ob ein Gegenstand der leere oder volle Eimer ist. */
export function isBucketItem(item: string): item is typeof ITEM_EIMER | typeof ITEM_EIMER_WASSER {
  return item === ITEM_EIMER || item === ITEM_EIMER_WASSER;
}

function lookDirection(yaw: number, pitch: number): [number, number, number] {
  const cosP = Math.cos(pitch);
  return [-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP];
}

/** Zielt auf die erste Wasserquelle in Reichweite (Feste Blöcke davor verdecken sie). */
export function aimWaterSource(
  query: VoxelBlockQuery,
  pos: readonly [number, number, number],
  yaw: number,
  pitch: number,
  reach = BUCKET_REACH,
): readonly [number, number, number] | null {
  const origin: [number, number, number] = [pos[0], pos[1] + 1.5, pos[2]];
  const hit = raycastVoxel(origin, lookDirection(yaw, pitch), reach, query, true);
  return hit && hit.blockId === BLOCK_WATER ? hit.blockPos : null;
}

/** Freie Zelle zum Ausgießen: die Zelle vor dem getroffenen festen Block (`placePos`), wie beim Setzen. */
export function aimPourCell(
  query: VoxelBlockQuery,
  pos: readonly [number, number, number],
  yaw: number,
  pitch: number,
  reach = BUCKET_REACH,
): readonly [number, number, number] | null {
  const origin: [number, number, number] = [pos[0], pos[1] + 1.5, pos[2]];
  return raycastVoxel(origin, lookDirection(yaw, pitch), reach, query, false)?.placePos ?? null;
}

/** Aufnehmen: aus der Quelle an `cell` wird Luft, der leere Eimer wird voll. */
export function planBucketFill(world: BucketWorld, cell: readonly [number, number, number] | null): BucketPlan {
  if (!cell || !world.isInsideWorld(cell[0], cell[1], cell[2]) || world.getBlock(cell[0], cell[1], cell[2]) !== BLOCK_WATER) {
    return { ok: false, reason: BUCKET_NOTICE_NO_WATER };
  }
  return { ok: true, cells: [{ x: cell[0], y: cell[1], z: cell[2], block: BLOCK_AIR, meta: 0 }], to: ITEM_EIMER_WASSER };
}

function bodyOverlapsCell(feet: readonly [number, number, number], x: number, y: number, z: number): boolean {
  const e = 1e-4;
  return (
    feet[0] + BODY_RADIUS - e > x &&
    feet[0] - BODY_RADIUS + e < x + 1 &&
    feet[1] + BODY_HEIGHT - e > y &&
    feet[1] + e < y + 1 &&
    feet[2] + BODY_RADIUS - e > z &&
    feet[2] - BODY_RADIUS + e < z + 1
  );
}

/**
 * Ausgießen: aus der freien Zelle `cell` wird eine Quelle. Nur in Luft und nur innerhalb der Welt; steht jemand genau dort,
 * wird nicht gegossen (niemand soll plötzlich im Wasser stehen, ohne es zu wollen).
 */
export function planBucketPour(
  world: BucketWorld,
  cell: readonly [number, number, number] | null,
  bodies: readonly (readonly [number, number, number])[] = [],
): BucketPlan {
  if (!cell || !world.isInsideWorld(cell[0], cell[1], cell[2]) || world.getBlock(cell[0], cell[1], cell[2]) !== BLOCK_AIR) {
    return { ok: false, reason: BUCKET_NOTICE_NO_ROOM };
  }
  if (bodies.some((feet) => bodyOverlapsCell(feet, cell[0], cell[1], cell[2]))) return { ok: false, reason: BUCKET_NOTICE_NO_ROOM };
  return { ok: true, cells: [{ x: cell[0], y: cell[1], z: cell[2], block: BLOCK_WATER, meta: 0 }], to: ITEM_EIMER };
}

/** Kurzer Text fürs Ereignisband beim Blick mit dem Eimer in der Hand. */
export function bucketLabel(item: string, world: BucketWorld, target: readonly [number, number, number] | null): string | null {
  if (item === ITEM_EIMER) return target && world.getBlock(target[0], target[1], target[2]) === BLOCK_WATER ? 'Eimer: Wasser aufnehmen' : null;
  if (item === ITEM_EIMER_WASSER) return 'Eimer: Wasser ausgießen';
  return null;
}

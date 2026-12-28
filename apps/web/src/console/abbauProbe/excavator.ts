/*
 * Bagger der Abbau-Probe: trägt ein gemaltes Gebiet bis auf dessen tiefste Stelle ab. Er rechnet wie das Gelände in ganzen
 * Zahlen und fester Reihenfolge (Ort in Hundertstel Feldern). Wege sucht er nicht, er fährt geradeaus.
 */
import { SIZE, dig, isEdge, topOf, type Terrain } from './terrain';

/** Hundertstel Felder je Takt: 0,2 Felder, also 8 m je Sekunde (Zeitraffer). */
const SPEED = 20;
/** So nah muss er heran, um zu graben (Hundertstel Felder). */
const REACH = 350;
/** Takte je Schaufel und ihre Kraft. */
export const SCOOP_TICKS = 10;
const SCOOP_POWER = 160;
/** So viele cm über der Sohle gelten als fertig. */
const DONE_CM = 5;

export interface Excavator {
  x: number;
  z: number;
  /** 1 = gehört zum gemalten Gebiet. */
  area: Uint8Array;
  /** Sohle des Gebiets in cm. */
  floor: number;
  target: number;
  /** Takte seit Beginn der Schaufel; 0 = fährt oder steht. */
  scoop: number;
}

export function createExcavator(x: number, z: number): Excavator {
  return { x: x * 100, z: z * 100, area: new Uint8Array(SIZE * SIZE), floor: 0, target: -1, scoop: 0 };
}

/** Malt mit rundem Pinsel; die Sohle ist die tiefste Stelle des Gebiets. */
export function paint(e: Excavator, t: Terrain, x: number, z: number, radius: number): void {
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dz * dz > radius * radius + 1 || isEdge(x + dx, z + dz)) continue;
      const cell = (z + dz) * SIZE + x + dx;
      if (e.area[cell]) continue;
      if (!e.area.includes(1)) e.floor = topOf(t, cell);
      e.area[cell] = 1;
      e.floor = Math.min(e.floor, topOf(t, cell));
      t.onChange?.(cell);
    }
  }
}

export function clearArea(e: Excavator, t: Terrain): void {
  e.area.forEach((on, cell) => {
    if (!on) return;
    e.area[cell] = 0;
    t.onChange?.(cell);
  });
  e.target = -1;
  e.scoop = 0;
}

/** Nächstes Feld über der Sohle; unter gleich nahen das mit der kleineren Nummer. */
function findTarget(e: Excavator, t: Terrain): number {
  let best = Infinity;
  let found = -1;
  for (let cell = 0; cell < e.area.length; cell++) {
    if (!e.area[cell] || topOf(t, cell) <= e.floor + DONE_CM) continue;
    const dx = (cell % SIZE) * 100 - e.x;
    const dz = ((cell / SIZE) | 0) * 100 - e.z;
    const far = dx * dx + dz * dz;
    if (far < best) {
      best = far;
      found = cell;
    }
  }
  return found;
}

/** Ein Takt. Gibt das Feld zurück, auf dem gerade eine Schaufel genommen wurde, sonst −1. */
export function stepExcavator(e: Excavator, t: Terrain): number {
  if (e.target < 0 || !e.area[e.target] || topOf(t, e.target) <= e.floor + DONE_CM) {
    e.target = findTarget(e, t);
    e.scoop = 0;
    if (e.target < 0) return -1;
  }
  const tx = e.target % SIZE;
  const tz = (e.target / SIZE) | 0;
  const dx = tx * 100 - e.x;
  const dz = tz * 100 - e.z;
  const far = Math.floor(Math.sqrt(dx * dx + dz * dz));
  if (far > REACH) {
    e.x += Math.trunc((dx * SPEED) / far);
    e.z += Math.trunc((dz * SPEED) / far);
    e.scoop = 0;
    return -1;
  }
  if (++e.scoop < SCOOP_TICKS) return -1;
  e.scoop = 0;
  dig(t, tx, tz, 1, SCOOP_POWER, e.floor);
  return e.target;
}

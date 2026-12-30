/*
 * Wasserwege (#2577, Verkehr T5): Echaz, Erms und Neckar als ein Netz. Ein Anleger steht am Ufer, ein Kahn fährt dem Flusslauf
 * nach: flussab treibt er mit der Strömung, flussauf wird er vom Ufer aus gezogen (getreidelt). Rein, ohne three und DOM.
 */
import { ECHAZ, ERMS, NECKAR, NEUE_LANDSCHAFT } from '@brett-und-blatt/world-mutschelbach/geo';

export interface Point {
  x: number;
  z: number;
}

/** So weit darf die Mitte eines Anlegers von der Flussmitte entfernt sein (Meter). */
export const RIVER_REACH = 22;
/** Zentimeter je Sekunde: Flussab so schnell wie die Kutsche auf der Straße, flussauf im Schritt. */
export const DOWNSTREAM = 833;
export const UPSTREAM = 278;

/** Alle Linien laufen flussab. Der erste Fluss nimmt die anderen auf. */
const RIVERS: readonly (readonly (readonly [number, number])[])[] = [NECKAR, ECHAZ, ...(NEUE_LANDSCHAFT ? [ERMS] : [])];

const lengths = RIVERS.map((line) => {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  return at;
});

export interface Spot extends Point {
  river: number;
  /** Meter von der Quelle. */
  s: number;
  /** Abstand zur Flussmitte. */
  away: number;
}

function onRiver(river: number, x: number, z: number): Spot {
  const line = RIVERS[river]!;
  let best: Spot = { river, s: 0, x: line[0]![0], z: line[0]![1], away: Infinity };
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1]!;
    const [dx, dz] = [line[i]![0] - ax, line[i]![1] - az];
    const part = dx * dx + dz * dz;
    const t = part === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / part));
    const [px, pz] = [ax + dx * t, az + dz * t];
    const away = Math.hypot(x - px, z - pz);
    if (away < best.away) best = { river, s: lengths[river]![i - 1]! + Math.sqrt(part) * t, x: px, z: pz, away };
  }
  return best;
}

/** Die nächste Stelle auf einem Fluss, der Boote trägt; `null`, wenn keiner nah genug ist. */
export function riverSpot(x: number, z: number): Spot | null {
  const best = RIVERS.map((_, river) => onRiver(river, x, z)).reduce((a, b) => (b.away < a.away ? b : a));
  return best.away <= RIVER_REACH ? best : null;
}

/** Wo ein Nebenfluss in den ersten mündet. */
const mouths = RIVERS.map((line, river) => (river === 0 ? null : onRiver(0, ...(line[line.length - 1]! as [number, number]))));

function pointAt(river: number, s: number): Point {
  const [line, at] = [RIVERS[river]!, lengths[river]!];
  let i = 1;
  while (i < line.length - 1 && at[i]! < s) i++;
  const t = Math.max(0, Math.min(1, (s - at[i - 1]!) / (at[i]! - at[i - 1]! || 1)));
  return { x: line[i - 1]![0] + (line[i]![0] - line[i - 1]![0]) * t, z: line[i - 1]![1] + (line[i]![1] - line[i - 1]![1]) * t };
}

/** Ein Stück auf einem Fluss; flussab, wenn `to` größer ist als `from`. */
interface Leg {
  river: number;
  from: number;
  to: number;
}

function legs(a: Spot, b: Spot): readonly Leg[] {
  if (a.river === b.river) return [{ river: a.river, from: a.s, to: b.s }];
  const out: Leg[] = [];
  const end = (river: number): number => lengths[river]![lengths[river]!.length - 1]!;
  if (a.river !== 0) out.push({ river: a.river, from: a.s, to: end(a.river) });
  out.push({ river: 0, from: a.river === 0 ? a.s : mouths[a.river]!.s, to: b.river === 0 ? b.s : mouths[b.river]!.s });
  if (b.river !== 0) out.push({ river: b.river, from: end(b.river), to: b.s });
  return out;
}

export interface Voyage {
  /** Der Weg übers Wasser von `a` nach `b`, samt beiden Anlegern. */
  points: readonly Point[];
  /** Fahrzeit hin und zurück in Takten (20 je Sekunde). */
  there: number;
  back: number;
}

/** Die Fahrt zwischen zwei Anlegern; `null`, wenn einer nicht am Fluss steht. */
export function voyage(a: Point, b: Point): Voyage | null {
  const [from, to] = [riverSpot(a.x, a.z), riverSpot(b.x, b.z)];
  if (!from || !to) return null;
  const points: Point[] = [a];
  let [down, up] = [0, 0];
  for (const leg of legs(from, to)) {
    const [low, high] = [Math.min(leg.from, leg.to), Math.max(leg.from, leg.to)];
    const bends = lengths[leg.river]!.filter((s) => s > low && s < high);
    if (leg.to < leg.from) bends.reverse();
    for (const s of [leg.from, ...bends, leg.to]) points.push(pointAt(leg.river, s));
    if (leg.to >= leg.from) down += high - low;
    else up += high - low;
  }
  points.push(b);
  // Vom Anleger zum Fluss und zurück wird gestakt, so schnell wie beim Treideln.
  const poled = from.away + to.away;
  const ticks = (fast: number, slow: number): number => Math.max(1, Math.ceil(((fast * 100) / DOWNSTREAM + ((slow + poled) * 100) / UPSTREAM) * 20));
  return { points, there: ticks(down, up), back: ticks(up, down) };
}

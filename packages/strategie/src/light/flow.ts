import { axisWorld, cellAxis, cellIndex, insideCell, type StratMap } from './map';

/*
 * Flussfelder: Eine Breitensuche mit Kosten vom Ziel aus genügt für beliebig viele Figuren mit demselben Ziel. Jede Figur
 * liest nur das günstigste Nachbarfeld. Ganze Zahlen (10 gerade, 14 schräg), damit jedes Gerät dasselbe Feld rechnet.
 */

export const FLOW_UNREACHED = 0xffff;

export interface FlowField {
  target: number;
  version: number;
  dist: Uint16Array;
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];

/** Rechnet das Feld zum Zielfeld. Ist es belegt, wird von seinem Rand aus gerechnet (Gebäude und Rohstoffe als Ziel). */
export function buildFlow(m: StratMap, target: number): FlowField {
  const n = m.size;
  const dist = new Uint16Array(n * n).fill(FLOW_UNREACHED);
  // Eimer-Warteschlange (Dial): Kosten je Schritt höchstens 14, also genügen 15 Eimer reihum.
  const buckets: number[][] = Array.from({ length: 15 }, () => []);
  dist[target] = 0;
  buckets[0]!.push(target);
  let pending = 1;
  // Belegtes Ziel: die zusammenhängende Fläche (Gebäude, Baum) gilt als Start, damit alle an ihren Rand laufen.
  if (m.blocked[target]) {
    const stack = [target];
    let guard = 0;
    while (stack.length > 0 && guard < 64) {
      guard += 1;
      const i = stack.pop()!;
      const cx = i % n;
      const cz = (i - cx) / n;
      for (let d = 0; d < 4; d += 1) {
        const nx = cx + DX[d]!;
        const nz = cz + DZ[d]!;
        if (!insideCell(m, nx, nz)) continue;
        const j = nz * n + nx;
        if (!m.blocked[j] || dist[j] === 0) continue;
        dist[j] = 0;
        buckets[0]!.push(j);
        pending += 1;
        stack.push(j);
      }
    }
  }
  let cost = 0;
  while (pending > 0) {
    const bucket = buckets[cost % 15]!;
    while (bucket.length > 0) {
      const i = bucket.pop()!;
      pending -= 1;
      if (dist[i] !== cost) continue;
      const cx = i % n;
      const cz = (i - cx) / n;
      for (let d = 0; d < 8; d += 1) {
        const nx = cx + DX[d]!;
        const nz = cz + DZ[d]!;
        if (!insideCell(m, nx, nz)) continue;
        const j = nz * n + nx;
        if (m.blocked[j]) continue;
        // Nicht über Ecken schneiden.
        if (d >= 4 && (m.blocked[cz * n + nx] || m.blocked[nz * n + cx])) continue;
        const next = cost + (d < 4 ? 10 : 14);
        if (next < dist[j]!) {
          dist[j] = next;
          buckets[next % 15]!.push(j);
          pending += 1;
        }
      }
    }
    cost += 1;
    if (cost >= FLOW_UNREACHED - 14) break;
  }
  return { target, version: m.version, dist };
}

/** Speicher der zuletzt benutzten Felder; veraltete (Karte geändert) werden beim nächsten Zugriff neu gerechnet. */
export class FlowCache {
  private readonly fields = new Map<number, FlowField>();
  constructor(
    private readonly map: StratMap,
    private readonly limit = 64,
  ) {}

  get(x: number, z: number): FlowField {
    const key = cellIndex(this.map, x, z);
    const have = this.fields.get(key);
    if (have && have.version === this.map.version) {
      this.fields.delete(key);
      this.fields.set(key, have);
      return have;
    }
    const made = buildFlow(this.map, key);
    this.fields.delete(key);
    this.fields.set(key, made);
    if (this.fields.size > this.limit) this.fields.delete(this.fields.keys().next().value!);
    return made;
  }
}

/** Richtung (Einheitsvektor) vom Punkt entlang des Felds; `null` am Ziel oder ohne Weg. */
export function flowDirection(m: StratMap, f: FlowField, x: number, z: number): [number, number] | null {
  const n = m.size;
  const cx = cellAxis(m, x);
  const cz = cellAxis(m, z);
  const here = f.dist[cz * n + cx]!;
  let best = m.blocked[cz * n + cx] ? FLOW_UNREACHED : here;
  let bx = -1;
  let bz = -1;
  for (let d = 0; d < 8; d += 1) {
    const nx = cx + DX[d]!;
    const nz = cz + DZ[d]!;
    if (!insideCell(m, nx, nz)) continue;
    const j = nz * n + nx;
    if (m.blocked[j] && f.dist[j] !== 0) continue;
    if (d >= 4 && (m.blocked[cz * n + nx] || m.blocked[nz * n + cx])) continue;
    const v = f.dist[j]!;
    if (v < best) {
      best = v;
      bx = nx;
      bz = nz;
    }
  }
  if (bx < 0) return null;
  const dx = axisWorld(m, bx) - x;
  const dz = axisWorld(m, bz) - z;
  const len = Math.hypot(dx, dz);
  return len < 1e-6 ? null : [dx / len, dz / len];
}

/** Weglänge in Metern bis zum Ziel des Felds; `Infinity` ohne Weg. */
export function flowDistance(m: StratMap, f: FlowField, x: number, z: number): number {
  const v = f.dist[cellIndex(m, x, z)]!;
  return v === FLOW_UNREACHED ? Infinity : (v / 10) * m.cell;
}

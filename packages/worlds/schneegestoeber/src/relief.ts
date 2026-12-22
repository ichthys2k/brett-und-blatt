import type { MapSpec } from './map';
import { HEIGHT_SCALE } from './tuning';

/*
 * Höhenfelder der Karten. Die Zahlen liegen nicht im Spielstand (der bleibt kleines JSON), sondern in einem Verzeichnis nach
 * Kennung: `MapSpec.relief` nennt die Kennung, `installRelief` legt das Feld nach dem Laden ab. Rein, ohne DOM und three.
 */

export interface HeightField {
  w: number;
  h: number;
  /** Abstand zweier Werte (m). */
  step: number;
  /** Lage des ersten Werts (Nordwesten) auf der Karte. */
  x0: number;
  z0: number;
  /** Höhe im Spiel (m, gestaucht, tiefster Punkt = 0), zeilenweise von Nord nach Süd. */
  data: Float32Array;
  max: number;
}

const fields = new Map<string, HeightField>();
let lastId = '';
let last: HeightField | null = null;

export function setRelief(id: string, field: HeightField): void {
  fields.set(id, field);
  lastId = '';
}

export const hasRelief = (id: string): boolean => fields.has(id);

export function reliefOf(id: string): HeightField {
  if (id === lastId && last) return last;
  const f = fields.get(id);
  if (!f) throw new Error(`Höhenfeld „${id}“ ist noch nicht geladen`);
  lastId = id;
  last = f;
  return f;
}

/** Höhe aus dem Feld, bilinear; außerhalb gilt der Rand weiter. */
export function sampleField(f: HeightField, x: number, z: number): number {
  const u = Math.max(0, Math.min(f.w - 1.001, (x - f.x0) / f.step));
  const v = Math.max(0, Math.min(f.h - 1.001, (z - f.z0) / f.step));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const k = j * f.w + i;
  const d = f.data;
  return (d[k]! * (1 - a) + d[k + 1]! * a) * (1 - b) + (d[k + f.w]! * (1 - a) + d[k + f.w + 1]! * a) * b;
}

/** Liest die entpackte Kartendatei (Aufbau: `scripts/schneegestoeber-gelaende.mjs`), Mitte der Karte im Ursprung. */
export function readRelief(bytes: Uint8Array, step = 10): HeightField {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint16(0, true);
  const h = view.getUint16(2, true);
  const min = view.getUint16(4, true);
  const n = w * h;
  if (bytes.length !== 6 + n * 2) throw new Error('Kartendatei beschädigt');
  const raw = new Uint16Array(n);
  const data = new Float32Array(n);
  let max = 0;
  for (let i = 0; i < n; i += 1) {
    const before = i % w > 0 ? raw[i - 1]! : i >= w ? raw[i - w]! : min;
    raw[i] = before + (bytes[6 + i]! | (bytes[6 + n + i]! << 8));
    data[i] = ((raw[i]! - min) / 10) * HEIGHT_SCALE;
    max = Math.max(max, data[i]!);
  }
  return { w, h, step, x0: (-(w - 1) * step) / 2, z0: (-(h - 1) * step) / 2, data, max };
}

/** Entpackt (gzip) und legt das Feld ab. Läuft im Browser und in Node. */
export async function installRelief(id: string, packed: Uint8Array): Promise<void> {
  const stream = new Response(packed as Uint8Array<ArrayBuffer>).body!.pipeThrough(new DecompressionStream('gzip'));
  setRelief(id, readRelief(new Uint8Array(await new Response(stream).arrayBuffer())));
}

/* ---------- Wege ---------- */

const CELL = 40;
const REACH = 16;
type Segment = readonly [number, number, number, number];
const pathGrids = new WeakMap<object, Map<number, Segment[]>>();
const key = (cx: number, cz: number): number => (cx + 4096) * 8192 + cz + 4096;

function pathGrid(paths: NonNullable<MapSpec['paths']>): Map<number, Segment[]> {
  let grid = pathGrids.get(paths);
  if (!grid) {
    grid = new Map();
    for (const p of paths) {
      for (let i = 0; i + 3 < p.length; i += 2) {
        const s: Segment = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!];
        for (let cx = Math.floor((Math.min(s[0], s[2]) - REACH) / CELL); cx <= Math.floor((Math.max(s[0], s[2]) + REACH) / CELL); cx += 1) {
          for (let cz = Math.floor((Math.min(s[1], s[3]) - REACH) / CELL); cz <= Math.floor((Math.max(s[1], s[3]) + REACH) / CELL); cz += 1) {
            const list = grid.get(key(cx, cz));
            if (list) list.push(s);
            else grid.set(key(cx, cz), [s]);
          }
        }
      }
    }
    pathGrids.set(paths, grid);
  }
  return grid;
}

/** Nächster Punkt auf einem Weg, höchstens etwa 16 m entfernt; `null`, wenn keiner nah ist. */
export function nearPath(map: MapSpec, x: number, z: number): { x: number; z: number; d: number } | null {
  if (!map.paths) return null;
  const list = pathGrid(map.paths).get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!list) return null;
  let best: { x: number; z: number; d: number } | null = null;
  for (const [ax, az, bx, bz] of list) {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const k = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const px = ax + dx * k;
    const pz = az + dz * k;
    const d = Math.hypot(x - px, z - pz);
    if (d <= REACH && (!best || d < best.d)) best = { x: px, z: pz, d };
  }
  return best;
}
